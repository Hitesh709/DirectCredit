"""Application authentication routes."""
import os
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
from .database import get_db
from .db_models import CustomerRecord
from .auth import hash_password, verify_password, issue_token, decode_token, get_current_customer
from .schemas import RegisterRequest, CustomerRegistrationRequest, LoginRequest, RefreshRequest, PasswordRequest, EmailTokenRequest
from .phase2c_provider_gateway import request_provider
from .audit_service import record_event

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def _customer_payload(c: CustomerRecord) -> dict:
    return {"id": c.id, "customer_code": c.customer_code, "login_id": c.login_id, "name": c.name, "email": c.email, "mobile": c.mobile}


def _tokens(c: CustomerRecord) -> dict:
    return {"access_token": issue_token(c.id, "customer", "access", 1, c.session_version or 1), "refresh_token": issue_token(c.id, "customer", "refresh", 30, c.session_version or 1), "token_type": "bearer", "expires_in": 3600, "customer": _customer_payload(c)}


def _normalize_mobile(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if digits.startswith("91") and len(digits) == 12: digits = digits[2:]
    return digits


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    login_id = payload.login_id.strip()
    if db.query(CustomerRecord).filter(CustomerRecord.login_id == login_id).first(): raise HTTPException(409, "Login ID already exists")
    if payload.email and db.query(CustomerRecord).filter(CustomerRecord.email == payload.email).first(): raise HTTPException(409, "Email already exists")
    c = CustomerRecord(login_id=login_id, password_hash=hash_password(payload.password), name=payload.name.strip(), email=payload.email, mobile=payload.mobile, customer_type=payload.customer_type, occupation=payload.occupation, kyc_status="pending", email_verified="pending", selfie_status="pending", session_version=1)
    db.add(c); db.commit(); db.refresh(c); c.customer_code=f"CUST{c.id:08d}"; db.commit(); db.refresh(c)
    record_event(db, actor_type="system", action="CUSTOMER_CREATED", entity_type="customer", entity_id=c.id, customer_id=c.id, source="customer_registration", details={"auth_method":"login_id_password"})
    db.commit()
    verification_token=issue_token(c.id,"customer","email_verify",24,c.session_version)
    result=_tokens(c); result["email_verification_token"]=verification_token; return result


@router.post("/customer-register")
def customer_register(payload: CustomerRegistrationRequest, db: Session = Depends(get_db)):
    """Create one canonical customer identity for the mobile-only portal."""
    mobile = _normalize_mobile(payload.mobile)
    if len(mobile) != 10: raise HTTPException(422, "Enter a valid 10-digit mobile number")
    existing = db.query(CustomerRecord).filter(CustomerRecord.mobile.in_([mobile, f"+91{mobile}", f"91{mobile}"])).first()
    if existing: raise HTTPException(409, "A customer is already registered for this mobile number")
    if payload.email and db.query(CustomerRecord).filter(CustomerRecord.email == payload.email.strip()).first():
        raise HTTPException(409, "Email is already registered")
    c = CustomerRecord(name=payload.name.strip(), mobile=mobile, password_hash=hash_password(payload.password), email=payload.email.strip() if payload.email else None, customer_type=payload.customer_type.strip(), occupation=payload.occupation.strip(), business_name=payload.business_name.strip() if payload.business_name else None, business_type=payload.business_type.strip() if payload.business_type else None, current_city=payload.current_city.strip() if payload.current_city else None, kyc_status="pending", email_verified="pending", selfie_status="pending", session_version=1)
    db.add(c); db.commit(); db.refresh(c)
    c.customer_code=f"CUST{c.id:08d}"; c.login_id=f"MOB{mobile}"
    db.commit(); db.refresh(c)
    record_event(db, actor_type="system", action="CUSTOMER_CREATED", entity_type="customer", entity_id=c.id, customer_id=c.id, source="customer_registration", details={"auth_method":"mobile_password"})
    db.commit()
    return {"registered": True, "auth_method": "mobile_direct", **_tokens(c)}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    c=db.query(CustomerRecord).filter(CustomerRecord.login_id==payload.login_id.strip()).first()
    if not c or not c.password_hash or not verify_password(payload.password,c.password_hash): raise HTTPException(401,"Invalid customer ID or password")
    return _tokens(c)


@router.post("/customer-mobile-password-login")
def customer_mobile_password_login(payload: dict, db: Session = Depends(get_db)):
    """Authenticate a customer using a registered mobile number and password."""
    mobile = _normalize_mobile(payload.get("mobile"))
    password = str(payload.get("password") or "")
    if len(mobile) != 10 or not password:
        raise HTTPException(422, "Enter a valid 10-digit mobile number and password")
    c = db.query(CustomerRecord).filter(CustomerRecord.mobile.in_([mobile, f"+91{mobile}", f"91{mobile}"])).first()
    # Keep the failure response identical for unknown mobile numbers and incorrect passwords.
    if not c or not c.password_hash or not verify_password(password, c.password_hash):
        raise HTTPException(401, "Invalid mobile number or password")
    return _tokens(c)


@router.post("/customer-mobile-otp/request")
def customer_mobile_otp_request(payload: dict, db: Session = Depends(get_db)):
    """Request an OTP through the configured OTP provider. No OTP is generated by DirectCredit."""
    mobile = _normalize_mobile(payload.get("mobile"))
    if len(mobile) != 10:
        raise HTTPException(422, "Enter a valid 10-digit mobile number")
    c = db.query(CustomerRecord).filter(CustomerRecord.mobile.in_([mobile, f"+91{mobile}", f"91{mobile}"])).first()
    if not c:
        raise HTTPException(404, "No customer record is registered for this mobile number")
    if os.getenv("APP_ENV", "development").lower() != "production" and os.getenv("ALLOW_TEST_OTP_BYPASS", "false").lower() in {"1", "true", "yes"}:
        return {"status": "SUCCESS", "request_id": "TEST-OTP-" + mobile, "provider_kind": "otp", "provenance": "development_test_bypass", "data": {"test_mode": True, "message": "Development only: any non-empty OTP will be accepted."}}
    result = request_provider("otp", {"action": "send", "mobile": mobile})
    if result.get("status") != "SUCCESS" or not result.get("request_id"):
        status = result.get("status")
        if status == "NOT_CONFIGURED":
            raise HTTPException(503, "OTP service is not configured. Set DC_OTP_URL and DC_OTP_TOKEN in the API environment.")
        if status == "PROVIDER_UNAVAILABLE":
            raise HTTPException(503, "OTP provider is unavailable. Check the provider URL and service status.")
        if status == "PROVIDER_ERROR":
            raise HTTPException(502, "OTP provider rejected the send request. Check provider credentials and request format.")
        raise HTTPException(502, "OTP provider returned an invalid response. Check provider integration settings.")
    return {"status": "SUCCESS", "request_id": result["request_id"], "provider_kind": "otp", "provenance": result.get("provenance"), "data": result.get("data") or {}}

@router.post("/customer-mobile-otp/verify")
def customer_mobile_otp_verify(payload: dict, db: Session = Depends(get_db)):
    """Verify an OTP through the configured provider and issue the customer session."""
    mobile = _normalize_mobile(payload.get("mobile"))
    otp = str(payload.get("otp") or "").strip()
    request_id = str(payload.get("request_id") or "").strip()
    if len(mobile) != 10 or not otp or not request_id:
        raise HTTPException(422, "Mobile, OTP and OTP request reference are required")
    test_bypass = os.getenv("APP_ENV", "development").lower() != "production" and os.getenv("ALLOW_TEST_OTP_BYPASS", "false").lower() in {"1", "true", "yes"}
    if test_bypass:
        if request_id != "TEST-OTP-" + mobile:
            raise HTTPException(401, "Invalid or expired OTP request reference")
    else:
        result = request_provider("otp", {"action": "verify", "mobile": mobile, "otp": otp, "request_id": request_id}, request_id)
        approved = result.get("status") == "SUCCESS" and ((result.get("data") or {}).get("approved") is True or str((result.get("data") or {}).get("status") or "").upper() == "APPROVED")
        if not approved:
            raise HTTPException(401, "OTP verification was not approved by the configured provider")
    c = db.query(CustomerRecord).filter(CustomerRecord.mobile.in_([mobile, f"+91{mobile}", f"91{mobile}"])).first()
    if not c:
        raise HTTPException(404, "Customer not found")
    return _tokens(c)

@router.post("/customer-mobile-login", include_in_schema=False)
def customer_mobile_login_disabled():
    """Reject legacy mobile-only login; it must never issue an authenticated session."""
    raise HTTPException(410, "Mobile-only login has been retired. Use mobile number and password.")


@router.post("/refresh")
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    claims=decode_token(payload.refresh_token,expected_type="refresh")
    if not claims or claims.get("role") != "customer" or "session_version" not in claims: raise HTTPException(401,"Invalid or expired refresh token")
    c=db.get(CustomerRecord,int(claims["user_id"]))
    if not c or int(claims["session_version"]) != int(c.session_version or 1): raise HTTPException(401,"Customer session has been revoked")
    return {"access_token":issue_token(c.id,"customer","access",1,c.session_version or 1),"token_type":"bearer","expires_in":3600}


@router.post("/logout")
def logout(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    if not authorization or not authorization.lower().startswith("bearer "): raise HTTPException(401,"Authentication required")
    token=authorization.split(" ",1)[1].strip(); claims=decode_token(token,expected_type="access")
    if not claims or claims.get("role") != "customer": raise HTTPException(401,"Invalid or expired customer session")
    c=db.get(CustomerRecord,int(claims["user_id"]))
    if not c or "session_version" not in claims or int(claims["session_version"]) != int(c.session_version or 1): raise HTTPException(401,"Customer session has already been revoked")
    c.session_version=int(c.session_version or 1)+1; db.commit()
    return {"status":"logged_out","customer_id":c.id}


@router.get("/customer-session")
def customer_session(claims: dict = Depends(get_current_customer)):
    return {"authenticated": True, "customer_id": int(claims["user_id"]), "session_version": int(claims["session_version"])}


@router.post("/verify-email")
def verify_email(payload: EmailTokenRequest, db: Session = Depends(get_db)):
    claims=decode_token(payload.token,expected_type="email_verify")
    if not claims: raise HTTPException(400,"Invalid or expired verification token")
    c=db.get(CustomerRecord,claims["user_id"])
    if not c: raise HTTPException(404,"Customer not found")
    c.email_verified="verified"; db.commit(); return {"status":"verified","customer_id":c.id}


@router.post("/forgot-password")
def forgot_password(payload: EmailTokenRequest, db: Session = Depends(get_db)):
    c=db.query(CustomerRecord).filter(CustomerRecord.email==payload.token.strip()).first()
    if not c: return {"status":"accepted"}
    return {"status":"accepted","reset_token":issue_token(c.id,"customer","password_reset",1,c.session_version or 1)}


@router.post("/reset-password")
def reset_password(payload: PasswordRequest, db: Session = Depends(get_db)):
    claims=decode_token(payload.token,expected_type="password_reset")
    if not claims: raise HTTPException(400,"Invalid or expired reset token")
    c=db.get(CustomerRecord,claims["user_id"])
    if not c: raise HTTPException(404,"Customer not found")
    c.password_hash=hash_password(payload.new_password); c.session_version=int(c.session_version or 1)+1; db.commit(); return {"status":"password_reset"}
