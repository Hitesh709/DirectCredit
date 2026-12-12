import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '.');
const parts = JSON.parse(fs.readFileSync(path.join(dir, 'tools', 'theme-parts.json'), 'utf8'));
const runtime = JSON.parse(fs.readFileSync(path.join(dir, 'tools', 'runtime-parts.json'), 'utf8'));

const skipSurface = new Set(['html', 'body', '.main', '#dashboard', '.page', '.page.activePage', 'section.page', 'body:has(.application-workspace)', 'body:has(.funnel-workspace)']);
const skipPattern = /\.(danger|due|overdue|warn|warning|error|good|ok)\b|::?(before|after)/i;

// Runtime (JS-injected) rules are scoped to #dashboard / #reports, so they win on
// specificity and on source order. Prefix with html body (+ the page id) to win.
const boost = (list) => {
  const out = [];
  for (const s of list) {
    out.push(s);
    if (/^body|^html/.test(s)) continue;
    if (/^#dashboard|^#reports/.test(s)) { out.push(`html body ${s}`); continue; }
    out.push(`#dashboard ${s}, #reports ${s}`);
    out.push(`html body #dashboard ${s}, html body #reports ${s}`);
  }
  return out;
};

const surface = [...new Set([...parts.surface, ...boost(runtime.surface)])]
  .filter(s => !skipSurface.has(s) && !s.startsWith('@') && !skipPattern.test(s));
const text = [...new Set([...parts.text, ...boost(runtime.text)])].filter(s => !s.startsWith('@'));
const border = [...new Set(parts.border)].filter(s => !s.startsWith('@'));

const chunk = (arr, n = 6) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n).join(',\n'));
  return out.join(',\n');
};

// Pages inject their own <style> blocks after this file, and a few legacy rules
// are over-qualified. Prefixing every generated selector with the root chain adds
// specificity without changing which elements match.
const qualify = (s) => {
  if (/^html\b/.test(s)) return s;
  return 'html:root ' + s;
};
const chunkQ = (arr, n = 6) => chunk(arr.map(qualify), n);

// Big selector lists can exceed the browser's per-rule limit, and one bad
// selector would drop the whole rule. Emit many small rules instead.
const ruleBlock = (arr, decls, per = 30) => {
  const out = [];
  for (let i = 0; i < arr.length; i += per) {
    out.push(arr.slice(i, i + per).map(qualify).join(',\n') + '{' + decls + '}');
  }
  return out.join('\n');
};

const css = `/* DirectCredit Premium Dark theme
   Refined premium-dark palette layered on top of the legacy stylesheets.
   Visual only: no layout, script or API behaviour is changed. */

:root{
  color-scheme: dark;

  /* canvas + surfaces */
  --dc-bg:#060d1a;
  --dc-bg-glow:#0a1628;
  --dc-panel:#0a1526;
  --dc-panel-2:#0d1c31;
  --dc-raised:#11233c;
  --dc-line:rgba(122,164,224,.16);
  --dc-line-strong:rgba(130,172,232,.30);

  /* type */
  --dc-text:#e9f0fb;
  --dc-heading:#f5f9ff;
  --dc-muted:#93a7c4;

  /* accents */
  --dc-accent:#4f8cff;
  --dc-accent-2:#22d3ee;
  --dc-emerald:#2dd4a7;
  --dc-amber:#f5b83d;
  --dc-red:#ff6b81;
  --dc-violet:#9a8bff;

  /* legacy variable remaps so older pages inherit the dark palette */
  --dc-canvas:#060d1a;
  --dc-surface:#0a1526;
  --dc-navy:#e9f0fb;
  --dc-navy-deep:#060d1a;
  --dc-border:rgba(122,164,224,.16);
  --fp-bg:#060d1a;
  --fp-surface:#0a1526;
  --fp-ink:#e9f0fb;
  --fp-muted:#93a7c4;
  --fp-line:rgba(122,164,224,.16);
  --fp-navy:#e9f0fb;
  --fp-navy-2:#c9d8ee;
  --ink:#e9f0fb;
  --bg:#060d1a;
  --muted:#93a7c4;
  --line:rgba(122,164,224,.16);
  --navy:#e9f0fb;
  --ui-text:#e9f0fb;
  --ui-muted:#93a7c4;
  --ui-line:rgba(122,164,224,.16);
  --ui-bg:#060d1a;
  --ui-card:#0a1526;
}

/* ---------- base ---------- */
html,body{
  background:var(--dc-bg)!important;
  color:var(--dc-text)!important;
}
/* A few legacy rules use :has() scoped body backgrounds (specificity 0,1,1) to
   force a light page. body:has(*) keeps the dark canvas on every page. */
body:has(*),html:root body:has(*):not(#dc-disable-dark){
  background-color:var(--dc-bg)!important;
  background-image:
    radial-gradient(1100px 520px at 82% -12%, rgba(46,101,196,.16), transparent 62%),
    radial-gradient(900px 480px at 8% 108%, rgba(34,211,238,.07), transparent 60%)!important;
  background-attachment:fixed!important;
  color:var(--dc-text)!important;
}
body{
  background-image:
    radial-gradient(1100px 520px at 82% -12%, rgba(46,101,196,.16), transparent 62%),
    radial-gradient(900px 480px at 8% 108%, rgba(34,211,238,.07), transparent 60%)!important;
  background-attachment:fixed!important;
}
h1,h2,h3,h4,h5,h6,strong,b{color:var(--dc-heading)!important}
p,small,label,span,li,td,th,div{color:inherit}
a{color:#8dc0ff}
a:hover{color:#b6d6ff}
::selection{background:rgba(79,140,255,.35);color:#fff}

/* ---------- content canvases stay transparent over the app background ---------- */
.main,.page,#dashboard,#reports,.application-workspace,.funnel-workspace{
  background:transparent!important;
  color:var(--dc-text)!important;
}

/* ---------- legacy light surfaces -> dark panels ---------- */
${ruleBlock(surface, 'background:var(--dc-panel)!important;border-color:var(--dc-line)!important;color:var(--dc-text);', 30)}

/* ---------- legacy dark text -> light text ---------- */
${ruleBlock(text, 'color:var(--dc-text)!important;', 30)}

/* ---------- legacy light borders -> dark borders ---------- */
${ruleBlock(border, 'border-color:var(--dc-line)!important;', 30)}

/* ---------- shell ---------- */
.sidebar{
  background:linear-gradient(180deg,#081221 0%,#050b14 100%)!important;
  border-right:1px solid var(--dc-line)!important;
  box-shadow:10px 0 34px rgba(0,0,0,.30)!important;
}
.brand{
  background:linear-gradient(145deg,#4f8cff,#22d3ee)!important;
  color:#04101f!important;
  border:1px solid rgba(150,205,255,.45)!important;
  box-shadow:0 8px 22px rgba(52,130,255,.32), inset 0 1px rgba(255,255,255,.35)!important;
  font-weight:900!important;
}
.product,.nav-label,.eyebrow{color:#8ea6c8!important}
.nav-label{letter-spacing:1.4px!important;text-transform:uppercase;font-size:9.5px!important}
.nav{color:#a9bbd6!important}
.nav:hover{background:rgba(79,140,255,.10)!important;color:#eaf2ff!important}
.nav.active{
  color:#f6faff!important;
  background:linear-gradient(100deg,rgba(79,140,255,.30),rgba(34,211,238,.10))!important;
  box-shadow:inset 3px 0 0 #4f8cff, 0 6px 18px rgba(35,90,190,.22)!important;
}
.topbar h1{color:var(--dc-heading)!important}

/* ---------- forms ---------- */
input,select,textarea{
  background:#0b1728!important;
  color:var(--dc-text)!important;
  border:1px solid var(--dc-line-strong)!important;
  border-radius:9px!important;
}
input::placeholder,textarea::placeholder{color:#7288a8!important}
input:focus,select:focus,textarea:focus{
  outline:none!important;
  border-color:var(--dc-accent)!important;
  box-shadow:0 0 0 3px rgba(79,140,255,.22)!important;
}

/* ---------- buttons ---------- */
.btn,button.btn{
  background:#0f2137!important;
  border:1px solid var(--dc-line-strong)!important;
  color:var(--dc-text)!important;
  border-radius:9px!important;
}
.btn:hover{background:#14294266!important;border-color:rgba(34,211,238,.5)!important;color:#fff!important}
.btn.primary,.primary,.btn-primary{
  background:linear-gradient(135deg,#4f8cff,#2f6ff0)!important;
  border-color:transparent!important;
  color:#fff!important;
  box-shadow:0 8px 20px rgba(47,111,240,.30)!important;
}
.btn.primary:hover,.btn-primary:hover{background:linear-gradient(135deg,#5f99ff,#3a79ff)!important}
.btn-secondary,.outline,.secondary,button.secondary{
  background:transparent!important;
  color:var(--dc-text)!important;
  border:1px solid var(--dc-line-strong)!important;
}
button:not(:disabled){transition:background-color .15s ease,border-color .15s ease,box-shadow .15s ease,transform .15s ease}

/* ---------- tables ---------- */
th{
  color:#a9bedc!important;
  background:rgba(255,255,255,.025)!important;
  border-bottom:1px solid var(--dc-line-strong)!important;
}
td{border-bottom-color:var(--dc-line)!important;color:var(--dc-text)!important}
tbody tr:hover td{background:rgba(79,140,255,.07)!important}

/* ---------- status accents (re-applied after the surface flattening) ---------- */
.badge,.pill,.status,.status-pill,.chip,.tag{
  background:rgba(79,140,255,.14)!important;
  color:#a9c8ff!important;
  border:1px solid rgba(79,140,255,.32)!important;
}
.badge.green,.pill.green,.chip.green,.tag.green,
.status.ok,.status-pill.ok,.status-pill.good,.status-pill.approved,
.badge.success,.status.success{
  background:rgba(45,212,167,.14)!important;
  color:#6ff0cd!important;
  border-color:rgba(45,212,167,.34)!important;
}
.badge.red,.pill.red,.chip.red,.tag.red,
.status.bad,.status.danger,.status-pill.bad,.status-pill.rejected,
.badge.danger,.status.error{
  background:rgba(255,107,129,.14)!important;
  color:#ff9fae!important;
  border-color:rgba(255,107,129,.34)!important;
}
.badge.amber,.pill.amber,.chip.amber,.tag.amber,
.status.warn,.status.warning,.status-pill.pending,.status-pill.review,
.badge.warn{
  background:rgba(245,184,61,.14)!important;
  color:#ffd489!important;
  border-color:rgba(245,184,61,.34)!important;
}
.badge.purple,.pill.purple,.chip.purple,.tag.purple,
.status-pill.info{
  background:rgba(154,139,255,.16)!important;
  color:#c4b8ff!important;
  border-color:rgba(154,139,255,.36)!important;
}

/* KPI tiles keep a soft colour identity */
#dashboard .dc-exec-kpi.blue,.dc-exec-kpi.blue{background:linear-gradient(160deg,rgba(79,140,255,.20),rgba(10,21,38,.9))!important}
#dashboard .dc-exec-kpi.green,.dc-exec-kpi.green{background:linear-gradient(160deg,rgba(45,212,167,.18),rgba(10,21,38,.9))!important}
#dashboard .dc-exec-kpi.purple,.dc-exec-kpi.purple{background:linear-gradient(160deg,rgba(154,139,255,.18),rgba(10,21,38,.9))!important}
#dashboard .dc-exec-kpi.red,.dc-exec-kpi.red{background:linear-gradient(160deg,rgba(255,107,129,.16),rgba(10,21,38,.9))!important}
.dc-exec-kpi{background:linear-gradient(160deg,rgba(255,255,255,.035),rgba(10,21,38,.92))!important}

/* module KPI tiles (slab / disbursement / repayment / collection / bank) */
html:root body .slab-kpi,html:root body .dm-kpi,html:root body .rm-kpi,html:root body .cp-kpi,html:root body .bk-kpi,html:root body .fm-user-kpi,html:root body .cp-active{
  background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(10,21,38,.95))!important;
  border:1px solid var(--dc-line)!important;
  color:var(--dc-text)!important;
}
html:root body .slab-kpi.blue,html:root body .dm-kpi.blue,html:root body .rm-kpi.blue,html:root body .cp-kpi.blue,html:root body .bk-kpi.blue,html:root body .fm-user-kpi.blue{
  background:linear-gradient(160deg,rgba(79,140,255,.30),rgba(10,21,38,.95))!important;
  color:var(--dc-text)!important;
}
html:root body .slab-kpi.green,html:root body .dm-kpi.green,html:root body .rm-kpi.green,html:root body .cp-kpi.green,html:root body .bk-kpi.green,html:root body .fm-user-kpi.green,html:root body .cp-active.good{
  background:linear-gradient(160deg,rgba(45,212,167,.28),rgba(10,21,38,.95))!important;
  color:var(--dc-text)!important;
}
html:root body .slab-kpi.red,html:root body .dm-kpi.red,html:root body .rm-kpi.red,html:root body .cp-kpi.red,html:root body .bk-kpi.red,html:root body .fm-user-kpi.red{
  background:linear-gradient(160deg,rgba(255,107,129,.26),rgba(10,21,38,.95))!important;
  color:var(--dc-text)!important;
}
html:root body .slab-kpi.purple,html:root body .dm-kpi.purple,html:root body .rm-kpi.purple,html:root body .cp-kpi.purple,html:root body .fm-user-kpi.purple{
  background:linear-gradient(160deg,rgba(154,139,255,.28),rgba(10,21,38,.95))!important;
  color:var(--dc-text)!important;
}
html:root body .slab-kpi.dark,html:root body .dm-kpi.dark,html:root body .rm-kpi.dark,html:root body .cp-kpi.dark{
  background:linear-gradient(160deg,rgba(255,255,255,.055),rgba(10,21,38,.95))!important;
  color:var(--dc-text)!important;
}

/* ---------- cards get a premium edge ---------- */
.panel,.card,.dc-exec-card,.dc-panel,.lp-panel,.rm-panel,.bk-panel,.el-panel,.settlement-panel,.live-card{
  border:1px solid var(--dc-line)!important;
  border-radius:14px!important;
  box-shadow:0 10px 28px rgba(0,0,0,.28), inset 0 1px rgba(255,255,255,.04)!important;
}

/* ---------- modals & overlays (some are appended to <html>, not <body>) ---------- */
html:root .dcdeep,html:root .dc-deep,html:root #dcDeepModal,html:root #dcDrillModal,html:root .dc-drill-overlay{
  background:rgba(4,9,18,.72)!important;
  backdrop-filter:blur(4px);
}
html:root .dcdeep-dialog,html:root .dc-drill-card,html:root .new-application-dialog{
  background:var(--dc-panel)!important;
  border:1px solid var(--dc-line-strong)!important;
  border-radius:16px!important;
  box-shadow:0 30px 80px rgba(0,0,0,.55)!important;
  color:var(--dc-text)!important;
}
html:root .dcdeep-head,html:root .dc-drill-head,html:root .new-application-header{
  background:var(--dc-panel-2)!important;
  border-bottom:1px solid var(--dc-line)!important;
}
html:root .dcdeep-body,html:root .dc-drill-body{
  max-height:calc(100vh - 150px)!important;
  overflow:auto!important;
  background:transparent!important;
}
/* new-application journey: keep header fixed and let the long form scroll */
html:root .new-application-dialog{
  max-height:calc(100vh - 36px)!important;
  display:flex!important;
  flex-direction:column!important;
  overflow:hidden!important;
}
html:root .new-application-dialog>.new-application-header{flex:0 0 auto!important}
html:root .new-application-dialog>form{
  flex:1 1 auto!important;
  min-height:0!important;
  overflow-y:auto!important;
  -webkit-overflow-scrolling:touch;
}
html:root .dcdeep-dialog,html:root .dc-drill-card{
  max-height:calc(100vh - 48px)!important;
  display:flex!important;
  flex-direction:column!important;
}
html:root .dcdeep-tabs,html:root .dcdeep-card,html:root .dcdeep-highlight{
  background:var(--dc-panel-2)!important;
  border-color:var(--dc-line)!important;
}
html:root .dcdeep-btn,html:root .dc-deep-btn,html:root .new-application-cancel,html:root .new-application-submit{
  background:#0f2137!important;
  color:var(--dc-text)!important;
  border:1px solid var(--dc-line-strong)!important;
  border-radius:9px!important;
}
html:root .dcdeep-table,html:root .dc-drill-table,html:root .new-application-fields input,html:root .new-application-fields select{
  background:transparent!important;
  color:var(--dc-text)!important;
  border-color:var(--dc-line)!important;
}
html:root .dcdeep-table th,html:root .dc-drill-table th,html:root .new-application-fields label{
  background:rgba(255,255,255,.03)!important;
  color:#a9bedc!important;
  border-color:var(--dc-line)!important;
}
html:root .dcdeep-table td,html:root .dc-drill-table td{color:var(--dc-text)!important;border-color:var(--dc-line)!important}
html:root .dc-drill-close,html:root .new-application-close{
  background:#0f2137!important;color:var(--dc-text)!important;border:1px solid var(--dc-line-strong)!important;
}

/* ---------- misc ---------- */
hr{border-color:var(--dc-line)!important}
code,pre{background:#0b1728!important;color:#cfe3ff!important;border:1px solid var(--dc-line)!important}
h1,h2,h3,h4,h5,h6,.dc-exec-title{-webkit-text-fill-color:currentColor!important;background-clip:border-box!important}
html body #dashboard h1,html body #dashboard h2,html body #dashboard h3,html body #dashboard h4,
html body #reports h1,html body #reports h2,html body #reports h3,html body #reports h4{
  color:var(--dc-heading)!important;
  -webkit-text-fill-color:var(--dc-heading)!important;
}
.dc-day.due,.dc-pill.overdue,.dc-collection-metrics .danger,.dc-alert-row i.danger,
.dc-alert-row .danger,.dc-funnel-row .danger{
  background:rgba(255,107,129,.16)!important;
  border-color:rgba(255,107,129,.34)!important;
  color:#ff9fae!important;
}
.dc-donut::before{background:var(--dc-panel)!important}

/* primary call-to-action buttons share the brand gradient */
html:root body .dc-exec-new,html:root body .new-application-open,html:root body .new-application-btn,
html:root body #dashboard .dc-exec-new,html:root body #reports .dc-exec-new{
  background:linear-gradient(135deg,#4f8cff,#2f6ff0)!important;
  color:#fff!important;
  border:1px solid transparent!important;
  box-shadow:0 8px 20px rgba(47,111,240,.30)!important;
}

/* empty / placeholder states */
html:root body .state,html:root body .empty-state,html:root body .placeholder{
  background:var(--dc-panel)!important;
  border-color:var(--dc-line)!important;
  color:var(--dc-text)!important;
}

/* avatars / initials chips keep a tinted dark fill */
.context-avatar,.avatar,.dc-avatar,.user-avatar,.initials{
  background:linear-gradient(145deg,rgba(79,140,255,.30),rgba(34,211,238,.18))!important;
  color:#dceaff!important;
  border:1px solid rgba(120,180,255,.35)!important;
}
::-webkit-scrollbar{width:8px;height:8px}
::-webkit-scrollbar-track{background:#050c17}
::-webkit-scrollbar-thumb{background:rgba(126,160,206,.30);border-radius:8px}
::-webkit-scrollbar-thumb:hover{background:rgba(79,140,255,.55)}
`;

fs.writeFileSync(path.join(dir, 'theme-premium.css'), css);
console.log('wrote theme-premium.css', css.length, 'bytes');
