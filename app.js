(function(){
  const SIDEBAR_KEY='directcredit_sidebar_collapsed';
  const sidebar=document.getElementById('adminSidebar');
  const toggle=document.getElementById('sidebarToggle');
  const iconMap={dashboard:'⌂',reports:'▤',loanRequest:'▣',funnelMatrix:'▦',accounting:'$',collection:'⌖',settlement:'↔',documents:'▤',alerts:'!',settings:'⚙',support:'☎'};
  const setCollapsed=(collapsed,persist=true)=>{if(!sidebar||!toggle)return;document.body.classList.toggle('sidebar-collapsed',collapsed);toggle.setAttribute('aria-expanded',String(!collapsed));toggle.setAttribute('aria-label',collapsed?'Expand navigation':'Minimize navigation');toggle.title=collapsed?'Expand navigation':'Minimize navigation';const s=toggle.querySelector('span');if(s)s.textContent=collapsed?'›':'‹';if(persist)localStorage.setItem(SIDEBAR_KEY,collapsed?'1':'0')};
  document.querySelectorAll('.nav[data-page]').forEach(n=>{n.dataset.icon=iconMap[n.dataset.page]||'•'});
  setCollapsed(localStorage.getItem(SIDEBAR_KEY)==='1',false);
  toggle?.addEventListener('click',()=>setCollapsed(!document.body.classList.contains('sidebar-collapsed')));
  window.DCAdminSidebar={setCollapsed,isCollapsed:()=>document.body.classList.contains('sidebar-collapsed')};

  // Keep every embedded workspace content-sized. Fixed-height, overflow-hidden
  // iframe mode clipped tabs, tables, and application detail panels on smaller screens.
  // The parent page is the single vertical scroller for every embedded workspace.
  function isFixedWorkspace(frame){ return false; }

  function injectReadableFrameStyle(doc,frame){
    if(!doc)return;
    let style=doc.getElementById('dc-frame-readable');
    if(!style){style=doc.createElement('style');style.id='dc-frame-readable';(doc.head||doc.documentElement).appendChild(style)}
    const fixed=isFixedWorkspace(frame);
    style.textContent=fixed
      ? 'html{width:100%!important;height:100%!important;min-height:0!important;overflow:hidden!important}body{width:100%!important;height:100%!important;min-height:0!important;overflow:hidden!important;-webkit-font-smoothing:antialiased!important}h1{font-size:26px!important;line-height:1.2!important}h2{font-size:20px!important;line-height:1.25!important}h3{font-size:16px!important;line-height:1.3!important}h4{font-size:14px!important}p{font-size:13px!important;line-height:1.5!important}label{font-size:12px!important}small{font-size:11px!important}th{font-size:11px!important}td{font-size:12px!important;line-height:1.4!important}button,input,select,textarea{font-size:12px!important}.page-head,.page-header,.header,.content-head{margin-top:0!important}.content,.application-workspace,.funnel-workspace,.settlement-page,.collection-page,#accounting,#settlement,#collection,main{box-sizing:border-box!important;width:100%!important;max-width:100%!important;height:100vh!important;min-height:0!important;max-height:100vh!important;padding-top:0!important;overflow:hidden!important}.application-view{min-height:0!important;height:auto!important}.table-wrap,.table-container,.content-table{max-height:100%!important;overflow:hidden!important}'
      : 'html{font-size:16px!important;height:auto!important;min-height:0!important;overflow:visible!important}body{font-size:13px!important;line-height:1.5!important;height:auto!important;min-height:0!important;overflow:visible!important;-webkit-font-smoothing:antialiased!important}h1{font-size:26px!important;line-height:1.2!important}h2{font-size:20px!important;line-height:1.25!important}h3{font-size:16px!important;line-height:1.3!important}h4{font-size:14px!important}p{font-size:13px!important;line-height:1.5!important}label{font-size:12px!important}small{font-size:11px!important}th{font-size:11px!important}td{font-size:12px!important;line-height:1.4!important}button,input,select,textarea{font-size:12px!important}.page-head,.page-header,.header,.content-head{margin-top:0!important}.content,.application-workspace,.funnel-workspace,.settlement-page,.collection-page,#accounting,#settlement,#collection,main{padding-top:0!important;min-height:0!important;height:auto!important;max-height:none!important}.application-view{min-height:0!important;height:auto!important}.table-wrap,.table-container,.content-table{max-height:none!important;overflow:visible!important}';
  }

  function fitAdminFrame(frame){
    if(!frame||!frame.contentDocument)return;
    const doc=frame.contentDocument,html=doc.documentElement,body=doc.body;if(!html||!body)return;
    const fixed=isFixedWorkspace(frame);
    injectReadableFrameStyle(doc,frame);
    if(fixed){
      const h=Math.max(320,window.innerHeight-2);
      frame.style.setProperty('height',h+'px','important');
      frame.style.setProperty('max-height',h+'px','important');
      frame.style.setProperty('overflow','hidden','important');
      html.style.setProperty('height','100%','important');
      body.style.setProperty('height','100%','important');
      html.style.setProperty('overflow','hidden','important');
      body.style.setProperty('overflow','hidden','important');
      return;
    }

    // Content-sized mode: the parent page is the only vertical scroller.
    html.style.setProperty('height','auto','important');
    html.style.setProperty('min-height','0','important');
    html.style.setProperty('overflow','visible','important');
    body.style.setProperty('height','auto','important');
    body.style.setProperty('min-height','0','important');
    body.style.setProperty('overflow','visible','important');
    frame.style.setProperty('max-height','none','important');
    frame.style.setProperty('overflow','hidden','important');

    // Measure the active document content, not the iframe viewport.
    // Including html/body offsetHeight can feed the current iframe height back
    // into the next measurement and create an ever-growing blank scroll area.
    const contentRoot=doc.querySelector('.funnel-workspace')||body;
    const measure=()=>{
      const contentRect=contentRoot.getBoundingClientRect();
      const nextHeight=Math.max(1,Math.ceil(Math.max(contentRoot.scrollHeight,contentRect.height)));
      const currentHeight=Math.round(frame.getBoundingClientRect().height);
      if(Math.abs(nextHeight-currentHeight)>1){
        frame.style.setProperty('height',nextHeight+'px','important');
      }
    };
    const scheduleMeasure=()=>{requestAnimationFrame(measure);setTimeout(measure,40);setTimeout(measure,180);};
    scheduleMeasure();

    if(window.ResizeObserver){
      try{
        if(frame.__dcResizeObserver)frame.__dcResizeObserver.disconnect();
        frame.__dcResizeObserver=new ResizeObserver(scheduleMeasure);
        frame.__dcResizeObserver.observe(body);
        frame.__dcResizeObserver.observe(html);
      }catch(e){}
    }
    if(window.MutationObserver){
      try{
        if(frame.__dcMutationObserver)frame.__dcMutationObserver.disconnect();
        frame.__dcMutationObserver=new MutationObserver(scheduleMeasure);
        frame.__dcMutationObserver.observe(contentRoot,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden']});
      }catch(e){}
    }
    try{
      if(frame.__dcTabResizeHandler)doc.removeEventListener('click',frame.__dcTabResizeHandler,true);
      frame.__dcTabResizeHandler=function(e){
        if(e.target.closest&&e.target.closest('.fm-tab,[data-view]'))scheduleMeasure();
      };
      doc.addEventListener('click',frame.__dcTabResizeHandler,true);
    }catch(e){}
  }

  function prepareAdminFrame(frame){
    if(!frame)return;
    frame.style.width='100%';frame.style.display='block';frame.style.border='0';frame.style.margin='0';frame.style.padding='0';frame.style.overflow='hidden';
    frame.addEventListener('load',()=>fitAdminFrame(frame),{once:false});
    if(frame.contentDocument)fitAdminFrame(frame);
  }
  function fitAll(){document.querySelectorAll('.page iframe[data-src]').forEach(f=>{prepareAdminFrame(f);if(f.contentDocument?.readyState==='complete')fitAdminFrame(f)})}
  window.DCResizeAdminFrames=fitAll;

  function syncExportToolbar(){
    const active=document.querySelector('.page.activePage');
    const hasEmbedded=!!active?.querySelector('iframe[data-src]');
    document.querySelectorAll('.main > .dc-export-bar').forEach(bar=>{bar.style.setProperty('display',hasEmbedded?'none':'flex','important')});
  }
  window.DCSyncExportToolbar=syncExportToolbar;
  const exportObserver=new MutationObserver(syncExportToolbar);
  const mainForObserver=document.querySelector('.main');
  if(mainForObserver)exportObserver.observe(mainForObserver,{childList:true,subtree:true});

  const pages=[...document.querySelectorAll('.page')],navs=[...document.querySelectorAll('.nav')];
  const titles={dashboard:'Dashboard',reports:'Analytics',loanRequest:'Applications',funnelMatrix:'Funnel & Matrix',accounting:'Accounting',settlement:'Settlement',collection:'Collections',alerts:'Alerts',documents:'Documents',settings:'Settings',support:'Support'};
  function showPage(id,label){
    pages.forEach(p=>p.classList.toggle('activePage',p.id===id));
    navs.forEach(n=>n.classList.toggle('active',n.dataset.page===id));
    document.body.classList.toggle('dc-iframe-page-active',['loanRequest','funnelMatrix','accounting','settlement','collection'].includes(id));
    const activePage=document.getElementById(id),frame=activePage?.querySelector('iframe[data-src]');
    if(frame){prepareAdminFrame(frame);if(!frame.getAttribute('src'))frame.src=frame.dataset.src;else fitAdminFrame(frame)}
    const title=document.getElementById('pageTitle');if(title)title.textContent=label||titles[id]||id;
    const main=document.querySelector('.main');if(main)main.scrollTop=0;
    history.replaceState(null,'','#'+id);
    syncExportToolbar();requestAnimationFrame(syncExportToolbar);setTimeout(syncExportToolbar,100);
  }
  navs.forEach(n=>n.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();showPage(n.dataset.page,n.textContent.trim())}));
  const initial=(location.hash||'#dashboard').slice(1);showPage(titles[initial]?initial:'dashboard');
  window.addEventListener('resize',fitAll);
})();
