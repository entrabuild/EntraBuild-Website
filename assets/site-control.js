/* EntraBuild site control + motion.
   One file, loaded on every public page. It reads content/site.json -> "control",
   which the Super Admin page (/superadmin/) edits, and applies:
     - offer popup (any festival or promotion, with start and end dates)
     - announcement bar at the top
     - maintenance screen
     - hide / show home page sections
     - motion level: full, soft or off
   With no "control" block, the site simply runs with full motion and nothing else. */
(function(){
  'use strict';
  var me=document.currentScript;
  var BASE=me&&me.src?me.src.replace(/assets\/site-control\.js.*$/,''):'/';
  var reduce=false;try{reduce=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  function ss(k,v){try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v)}catch(e){return null}}
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function css(id,text){if(document.getElementById(id))return;var s=document.createElement('style');s.id=id;s.textContent=text;document.head.appendChild(s)}
  function ready(fn){if(document.readyState!=='loading')fn();else document.addEventListener('DOMContentLoaded',fn)}
  function url(u){if(!u)return'';if(/^(https?:|mailto:|tel:|#|\/)/i.test(u))return u;return BASE+u}
  function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function inWindow(o){var t=today();if(o.start&&t<o.start)return false;if(o.end&&t>o.end)return false;return true}
  function waLink(num,text){return 'https://wa.me/'+String(num||'919944442061').replace(/\D/g,'')+(text?'?text='+encodeURIComponent(text):'')}

  /* ---------------- shared look ---------------- */
  var GOLD='#F5B03C';
  css('ebc-base',
    '.ebc-ov{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,8,16,.64);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transition:opacity .3s}'+
    '.ebc-ov.on{opacity:1}'+
    '.ebc-box{position:relative;width:min(520px,100%);max-height:92vh;overflow:auto;border-radius:24px;background:#0F1424;color:#E9ECF5;border:1px solid rgba(233,236,245,.12);box-shadow:0 40px 100px -20px rgba(0,0,0,.6);transform:translateY(18px) scale(.97);transition:transform .45s cubic-bezier(.2,.9,.2,1);font-family:Geist,system-ui,-apple-system,"Segoe UI",sans-serif}'+
    '.ebc-ov.on .ebc-box{transform:none}'+
    '.ebc-box img{display:block;width:100%;height:auto}'+
    '.ebc-body{padding:26px 26px 24px;display:grid;gap:12px}'+
    '.ebc-badge{justify-self:start;font:600 11px/1 "Geist Mono",ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#0A0E1A;background:'+GOLD+';border-radius:999px;padding:7px 11px}'+
    '.ebc-title{font-size:clamp(26px,5vw,34px);line-height:1.08;letter-spacing:-.03em;font-weight:700;margin:0}'+
    '.ebc-title em{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-style:italic;color:'+GOLD+'}'+
    '.ebc-text{margin:0;color:#A9B1C7;font-size:15.5px;line-height:1.55}'+
    '.ebc-end{font:500 12.5px "Geist Mono",ui-monospace,monospace;color:#45C4B3}'+
    '.ebc-go{display:inline-flex;justify-content:center;align-items:center;gap:10px;margin-top:6px;padding:14px 20px;border-radius:14px;background:'+GOLD+';color:#0A0E1A;font-weight:700;text-decoration:none;transition:transform .2s,box-shadow .2s}'+
    '.ebc-go:hover{transform:translateY(-2px);box-shadow:0 14px 30px -12px rgba(245,176,60,.7)}'+
    '.ebc-x{position:absolute;top:12px;right:12px;width:38px;height:38px;border-radius:50%;border:0;background:rgba(10,14,26,.7);color:#fff;font-size:20px;line-height:1;cursor:pointer;display:grid;place-items:center;z-index:2}'+
    '.ebc-x:hover{background:#0A0E1A}'+
    '.ebc-x:focus-visible,.ebc-go:focus-visible{outline:3px solid '+GOLD+';outline-offset:2px}'+
    '.ebc-bar{position:relative;z-index:60;display:flex;align-items:center;justify-content:center;gap:12px;padding:9px 48px 9px 16px;font:500 14px/1.4 Geist,system-ui,sans-serif;text-align:center;color:#0A0E1A;background:'+GOLD+'}'+
    '.ebc-bar.teal{background:#45C4B3}.ebc-bar.dark{background:#121829;color:#E9ECF5;border-bottom:1px solid rgba(233,236,245,.12)}'+
    '.ebc-bar a{color:inherit;font-weight:700}'+
    '.ebc-bar button{position:absolute;right:10px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:inherit;font-size:18px;cursor:pointer;width:32px;height:32px;border-radius:50%}'+
    '.ebc-mt{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:24px;background:#0A0E1A;color:#E9ECF5;font-family:Geist,system-ui,sans-serif;text-align:center}'+
    '.ebc-mt div{max-width:520px;display:grid;gap:14px;justify-items:center}'+
    '.ebc-mt b{width:64px;height:64px;background:url('+BASE+'images/logo-mark.svg) center/contain no-repeat}'+
    '.ebc-mt h1{margin:0;font-size:clamp(28px,6vw,40px);letter-spacing:-.03em}'+
    '.ebc-mt p{margin:0;color:#A9B1C7}'+
    '.ebc-mt a{color:#0A0E1A;background:'+GOLD+';padding:12px 18px;border-radius:12px;font-weight:700;text-decoration:none}'+
    '@media (prefers-reduced-motion:reduce){.ebc-ov,.ebc-box,.ebc-go{transition:none}}');

  /* ---------------- offer popup ---------------- */
  function offerNode(o,settings,isPreview){
    var link=o.link?url(o.link):waLink(settings&&settings.whatsapp,o.waText||('Hi EntraBuild, I saw your offer: '+(o.title||'')+'. I would like to know more.'));
    var ov=document.createElement('div');ov.className='ebc-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label',o.title||'Offer');
    var pic='';
    if(o.image){pic='<picture>'+(o.imageMobile?'<source media="(max-width:700px)" srcset="'+esc(url(o.imageMobile))+'">':'')+'<img src="'+esc(url(o.image))+'" alt="'+esc(o.title||'Offer')+'" decoding="async"></picture>'}
    var showText=!o.image||o.imageOnly===false||o.title||o.text;
    if(o.image&&o.imageOnly)showText=false;
    ov.innerHTML='<div class="ebc-box"><button class="ebc-x" type="button" aria-label="Close">×</button>'+
      (pic?(o.imageOnly?'<a href="'+esc(link)+'" target="_blank" rel="noopener">'+pic+'</a>':pic):'')+
      (showText?'<div class="ebc-body">'+(o.badge?'<span class="ebc-badge">'+esc(o.badge)+'</span>':'')+
        (o.title?'<h2 class="ebc-title">'+esc(o.title).replace(/\*(.+?)\*/g,'<em>$1</em>')+'</h2>':'')+
        (o.text?'<p class="ebc-text">'+esc(o.text)+'</p>':'')+
        (o.end&&o.showEnd!==false?'<span class="ebc-end">Ends '+esc(new Date(o.end+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'}))+'</span>':'')+
        '<a class="ebc-go" href="'+esc(link)+'" target="_blank" rel="noopener">'+esc(o.cta||'Grab this offer')+' →</a></div>':'')+
      '</div>';
    var prevFocus=document.activeElement;
    function close(){ov.classList.remove('on');document.removeEventListener('keydown',key);setTimeout(function(){ov.remove()},300);if(prevFocus&&prevFocus.focus)try{prevFocus.focus()}catch(e){}}
    function key(e){if(e.key==='Escape')close()}
    ov.addEventListener('click',function(e){if(e.target===ov||e.target.closest('.ebc-x'))close();else if(e.target.closest('a')&&!isPreview)setTimeout(close,200)});
    document.addEventListener('keydown',key);
    document.body.appendChild(ov);
    requestAnimationFrame(function(){requestAnimationFrame(function(){ov.classList.add('on');var x=ov.querySelector('.ebc-x');if(x)x.focus()})});
    return ov;
  }
  function maybeOffer(o,settings){
    if(!o||!o.enabled||!inWindow(o))return;
    if(o.pages==='home'&&!document.querySelector('.hero'))return;
    var key='ebc-offer-'+(o.id||o.title||'x');
    var freq=o.frequency||'session';
    if(freq==='session'&&ss(key))return;
    if(freq==='day'&&ls(key)===today())return;
    if(freq==='once'&&ls(key))return;
    var delay=Math.max(0,Number(o.delay==null?2:o.delay))*1000;
    setTimeout(function(){
      if(document.querySelector('.ebc-ov'))return;
      offerNode(o,settings,false);
      ss(key,'1');if(freq==='day')ls(key,today());if(freq==='once')ls(key,'1');
    },delay);
  }

  /* ---------------- announcement bar ---------------- */
  function barNode(b){
    var el=document.createElement('div');el.className='ebc-bar '+(b.tone||'gold');el.setAttribute('role','region');el.setAttribute('aria-label','Announcement');
    el.innerHTML='<span>'+esc(b.text)+(b.link?' <a href="'+esc(url(b.link))+'"'+(/^https?:/.test(b.link)?' target="_blank" rel="noopener"':'')+'>'+esc(b.linkText||'Know more')+' →</a>':'')+'</span><button type="button" aria-label="Close announcement">×</button>';
    el.querySelector('button').onclick=function(){el.remove();ss('ebc-bar-'+(b.text||'').length,'1')};
    return el;
  }
  function maybeBar(b){
    if(!b||!b.enabled||!b.text||!inWindow(b))return;
    if(ss('ebc-bar-'+(b.text||'').length))return;
    document.body.insertBefore(barNode(b),document.body.firstChild);
  }

  /* ---------------- maintenance ---------------- */
  function maybeMaintenance(m,settings){
    if(!m||!m.enabled)return false;
    var q=location.search;
    if(/[?&]preview=1/.test(q))ss('ebc-preview','1');
    if(ss('ebc-preview')||ls('eb-gh-token')||ss('eb-gh-token'))return false; // admins still see the site
    var el=document.createElement('div');el.className='ebc-mt';el.setAttribute('role','alert');
    el.innerHTML='<div><b aria-hidden="true"></b><h1>'+esc(m.title||'We are upgrading the website')+'</h1><p>'+esc(m.text||'We will be back very soon. For anything urgent, message us on WhatsApp.')+'</p><a href="'+esc(waLink(settings&&settings.whatsapp,'Hi EntraBuild'))+'" target="_blank" rel="noopener">WhatsApp us</a></div>';
    document.body.appendChild(el);document.documentElement.style.overflow='hidden';
    return true;
  }

  /* ---------------- sections ---------------- */
  function hideSections(map){
    if(!map)return;
    Object.keys(map).forEach(function(id){
      if(map[id]!==false)return;
      var s=document.getElementById(id);if(s&&s.tagName==='SECTION')s.style.display='none';
      document.querySelectorAll('a[href="#'+id+'"],a[href$="index.html#'+id+'"]').forEach(function(a){if(!a.closest('section'))a.style.display='none'});
    });
  }

  /* ---------------- motion ---------------- */
  var ITEMS='.sec-head,.step,.person,.quote,.rung,.role,.office,.pcard,.note,.case,.formcard,.price,details,.ind-line,.thumb,article,.card,.post,.story,.item';
  var SKIP='.track,.ctrack,.ebc-ov,.ebc-bar,.ebc-mt,header,footer .fnav,.hero,[data-no-motion]';
  function motion(level){
    if(level==='off'||reduce||!('IntersectionObserver' in window)||!Element.prototype.animate)return;
    var soft=level==='soft';
    document.documentElement.classList.add('ebm');
    css('ebc-motion',
      '.ebm .mo-wait{opacity:0}'+
      '.ebm .btn,.ebm .cta,.ebm .cbtn{transition:transform .25s cubic-bezier(.2,.9,.2,1),box-shadow .25s,background-color .2s,border-color .2s,color .2s}'+
      '.ebm .btn:hover,.ebm .cta:hover,.ebm .cbtn:hover{transform:translateY(-2px)}'+
      '.ebm .btn.solid:hover,.ebm .cta:hover{box-shadow:0 14px 30px -14px rgba(245,176,60,.75)}'+
      '.ebm header{transition:box-shadow .3s,background-color .3s}'+
      '.ebm header.mo-scrolled{box-shadow:0 10px 30px -18px rgba(0,0,0,.55)}'+
      (soft?'':
      '.mo-prog{position:fixed;left:0;top:0;height:3px;width:100%;z-index:150;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,#F5B03C,#45C4B3);pointer-events:none}'+
      '.ebm .pcard,.ebm .person,.ebm .note,.ebm .quote,.ebm .step,.ebm .rung,.ebm .office,.ebm .thumb{transition:transform .35s cubic-bezier(.2,.9,.2,1),box-shadow .35s,border-color .3s}'+
      '.ebm .pcard:hover,.ebm .note:hover,.ebm .quote:hover,.ebm .step:hover,.ebm .rung:hover,.ebm .office:hover,.ebm .thumb:hover{transform:translateY(-4px);box-shadow:0 24px 50px -28px rgba(0,0,0,.6)}'+
      '.ebm .mo-line{position:relative}'+
      '.ebm .mo-line::after{content:"";position:absolute;left:0;bottom:-10px;height:2px;width:56px;background:linear-gradient(90deg,#F5B03C,#45C4B3);transform:scaleX(0);transform-origin:0 50%;transition:transform .9s cubic-bezier(.2,.9,.2,1) .2s;border-radius:2px}'+
      '.ebm .mo-line.mo-done::after{transform:scaleX(1)}'));

    var seen=new WeakSet(),vh=innerHeight;
    var io=new IntersectionObserver(function(es){
      var batch=es.filter(function(e){return e.isIntersecting}).map(function(e){return e.target});
      batch.sort(function(a,b){var ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return (ra.top-rb.top)||(ra.left-rb.left)});
      batch.forEach(function(el,i){
        io.unobserve(el);
        var d=Math.min(i,8)*(soft?50:85);
        el.classList.remove('mo-wait');
        var from=soft?{opacity:0}:{opacity:0,translate:'0 34px',filter:'blur(6px)'};
        var to=soft?{opacity:1}:{opacity:1,translate:'0 0',filter:'blur(0px)'};
        try{el.animate([from,to],{duration:soft?500:850,delay:d,easing:'cubic-bezier(.2,.9,.2,1)',fill:'backwards'})}catch(e){}
      });
    },{rootMargin:'0px 0px -8% 0px',threshold:0.08});

    var lineIO=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('mo-done');lineIO.unobserve(e.target)}})},{threshold:0.5});
    function tag(root){
      var list=[];
      (root.querySelectorAll?root:document).querySelectorAll('main section:not(.hero) .wrap > *, '+ITEMS).forEach(function(el){list.push(el)});
      list.forEach(function(el){
        if(seen.has(el)||el.closest(SKIP))return;
        if(el.matches('script,style,template,input,select,[hidden]'))return;
        var cs=getComputedStyle(el);if(cs.position==='fixed'||cs.display==='none')return;
        seen.add(el);
        var r=el.getBoundingClientRect();
        if(r.top<vh*0.92&&r.bottom>0)return; // already on screen: leave it
        el.classList.add('mo-wait');io.observe(el);
      });
      if(!soft)document.querySelectorAll('.sec-head h2:not(.mo-line)').forEach(function(h){h.classList.add('mo-line');lineIO.observe(h)});
    }
    function start(){
      tag(document);
      var t;new MutationObserver(function(){clearTimeout(t);t=setTimeout(function(){tag(document)},120)}).observe(document.querySelector('main')||document.body,{childList:true,subtree:true});
      // safety net: never leave anything hidden
      setTimeout(function(){document.querySelectorAll('.mo-wait').forEach(function(el){var r=el.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0){el.classList.remove('mo-wait')}})},2500);
      addEventListener('resize',function(){vh=innerHeight},{passive:true});
    }
    // progress bar + header shadow
    var prog=null,hdr=document.querySelector('header');
    if(!soft){prog=document.createElement('div');prog.className='mo-prog';prog.setAttribute('aria-hidden','true');document.body.appendChild(prog)}
    var tick=false;
    function onScroll(){if(tick)return;tick=true;requestAnimationFrame(function(){tick=false;var h=document.documentElement,max=h.scrollHeight-innerHeight,y=scrollY;
      if(prog)prog.style.transform='scaleX('+(max>0?Math.min(1,y/max):0)+')';
      if(hdr)hdr.classList.toggle('mo-scrolled',y>8)})}
    addEventListener('scroll',onScroll,{passive:true});onScroll();
    // hero: gentle entrance
    if(!soft){var hero=document.querySelector('.hero');if(hero){var kids=hero.querySelectorAll('h1, .hero p, .hero .btns, .hero .eyebrow');kids.forEach(function(k,i){try{k.animate([{opacity:0,translate:'0 26px'},{opacity:1,translate:'0 0'}],{duration:900,delay:120+i*110,easing:'cubic-bezier(.2,.9,.2,1)',fill:'backwards'})}catch(e){}})}}
    // let the page's own content render first
    if(document.readyState==='complete')setTimeout(start,60);else addEventListener('load',function(){setTimeout(start,60)});
  }


  /* ---------------- circle theme switch (same feel as entraiot.com) ---------------- */
  var motionOff=false;
  (function(){
    if(!document.startViewTransition)return;
    css('ebc-vt','html.ebc-vt::view-transition-old(root),html.ebc-vt::view-transition-new(root){animation:none;mix-blend-mode:normal}html.ebc-vt::view-transition-old(root){z-index:1}html.ebc-vt::view-transition-new(root){z-index:2}');
    document.addEventListener('click',function(e){
      var b=e.target&&e.target.closest&&e.target.closest('.themeb');
      if(!b||b.__ebPass||reduce||motionOff)return;
      e.preventDefault();e.stopImmediatePropagation();
      var r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,R=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)),root=document.documentElement;
      root.classList.add('ebc-vt');
      var t;
      try{t=document.startViewTransition(function(){b.__ebPass=true;try{b.click()}finally{b.__ebPass=false}})}
      catch(err){root.classList.remove('ebc-vt');b.__ebPass=true;b.click();b.__ebPass=false;return}
      t.ready.then(function(){root.animate({clipPath:['circle(0px at '+x+'px '+y+'px)','circle('+R+'px at '+x+'px '+y+'px)']},{duration:750,easing:'cubic-bezier(.4,0,.2,1)',pseudoElement:'::view-transition-new(root)'})}).catch(function(){});
      t.finished.then(function(){root.classList.remove('ebc-vt')},function(){root.classList.remove('ebc-vt')});
    },true);
  })();


  /* ---------------- visitor extras (visits, greeting, welcome back, festivals, WhatsApp, Aa, search) ---------------- */
  var isHome=function(){return !!document.getElementById('builder')||/\/(index\.html)?$/.test(location.pathname)};
  var pageTitle=function(){return (document.title||'').replace(/\s*\|\s*EntraBuild.*$/,'').trim()};
  function beacon(){try{if(!/^https?:$/.test(location.protocol))return;var d=JSON.stringify({t:'visit',p:location.pathname,r:document.referrer||''});
    if(navigator.sendBeacon)navigator.sendBeacon('/api/lead',new Blob([d],{type:'application/json'}));else fetch('/api/lead',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:d})}catch(e){}}
  function remember(){if(!/\/(services|work|team|locations|notes)\/|\/plan\.html$/.test(location.pathname))return;ls('eb-last',JSON.stringify({t:pageTitle(),u:location.pathname,at:Date.now()}))}
  function lastPage(){try{var o=JSON.parse(ls('eb-last')||'null');return o&&o.t&&o.u&&Date.now()-o.at<60*86400e3?o:null}catch(e){return null}}
  function greeting(){var h=document.querySelector('.hero .eyebrow');if(!h||!isHome()||document.querySelector('.ebc-greet'))return;
    var hr=new Date().getHours(),g=hr<5?'Working late? Hello':hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
    var el=document.createElement('div');el.className='ebc-greet';el.textContent=g+' from Chennai 👋';h.parentNode.insertBefore(el,h)}
  function welcomeBack(){var o=lastPage();if(!o||!isHome()||Date.now()-o.at<20*60e3||ss('ebc-wb'))return;
    var el=document.createElement('div');el.className='ebc-wb';el.setAttribute('role','status');
    el.innerHTML='<b>Welcome back!</b><span>Last time you looked at <a href="'+esc(o.u)+'">'+esc(o.t)+'</a>.</span><a class="ebc-wb-go" href="'+esc(o.u)+'">Continue →</a><button type="button" aria-label="Close">×</button>';
    el.querySelector('button').onclick=function(){el.remove()};document.body.appendChild(el);ss('ebc-wb','1');
    setTimeout(function(){el.classList.add('on')},1200);setTimeout(function(){if(el.isConnected){el.classList.remove('on');setTimeout(function(){el.remove()},400)}},16000)}
  var FEST=[['12-24','12-26','Merry Christmas from all of us at EntraBuild 🎄'],['12-31','12-31','Happy New Year from EntraBuild ✨'],['01-01','01-02','Happy New Year from EntraBuild ✨'],['01-13','01-17','இனிய பொங்கல் நல்வாழ்த்துகள் · Happy Pongal from EntraBuild 🌾'],['01-26','01-26','Happy Republic Day 🇮🇳'],['04-14','04-14','இனிய தமிழ் புத்தாண்டு நல்வாழ்த்துகள் · Happy Tamil New Year'],['08-15','08-15','Happy Independence Day 🇮🇳'],['2027-10-28','2027-10-29','Happy Deepavali from EntraBuild 🪔'],['2028-10-16','2028-10-17','Happy Deepavali from EntraBuild 🪔']];
  function festival(ctl){if(ctl.festivals===false||(ctl.banner&&ctl.banner.enabled))return;var t=today(),md=t.slice(5);
    for(var i=0;i<FEST.length;i++){var f=FEST[i],k=f[0].length>5?t:md;if(k>=f[0]&&k<=f[1]){maybeBar({enabled:true,text:f[2],tone:'gold'});return}}}
  function whatsapp(settings){var o=lastPage(),here=pageTitle(),num=String((settings&&settings.whatsapp)||'919944442061').replace(/\D/g,'');
    var msg=!isHome()&&here?'Hi EntraBuild, I\'m looking at "'+here+'" on your website and would like to talk.':o?'Hi EntraBuild, I was looking at "'+o.t+'" on your website and would like to talk.':'';
    document.querySelectorAll('a.wa,#waBtn').forEach(function(a){a.classList.add('ebc-pulse');if(msg)a.href=waLink(num,msg)})}
  function chunks(t){var out=[],buf='';t.replace(/\s+/g,' ').split(/(?<=[.!?])\s/).forEach(function(s){if((buf+' '+s).length>220){if(buf)out.push(buf);buf=s}else buf=(buf?buf+' ':'')+s});if(buf)out.push(buf);return out}
  function mainText(){var m=document.querySelector('main')||document.body,c=m.cloneNode(true);c.querySelectorAll('script,style,nav,svg,.ebc-tools,.ebc-panel,button,form,.track,.ctrack,[aria-hidden="true"]').forEach(function(x){x.remove()});return (c.innerText||c.textContent||'').replace(/\n{2,}/g,'\n').trim()}
  function tools(){
    if(document.querySelector('.ebc-tools'))return;
    var box=document.createElement('div');box.className='ebc-tools';
    box.innerHTML='<button type="button" class="ebc-tb" id="ebcSearch" aria-label="Search the website (Ctrl+K)" title="Search (Ctrl+K)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></button><button type="button" class="ebc-tb" id="ebcAa" aria-label="Reading help: read aloud, bigger text, explain simply" aria-expanded="false">Aa</button>';
    document.body.appendChild(box);
    var panel=null,speaking=false,zoom=+(ls('ebc-zoom')||1);if(zoom>1)document.documentElement.style.zoom=zoom;
    function closeP(){if(panel){panel.remove();panel=null;document.getElementById('ebcAa').setAttribute('aria-expanded','false')}}
    document.getElementById('ebcAa').onclick=function(){if(panel)return closeP();
      panel=document.createElement('div');panel.className='ebc-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Reading help');
      panel.innerHTML='<b>Reading help</b><button type="button" data-a="read">'+(speaking?'⏹ Stop reading':'🔊 Read this page aloud')+'</button><div class="ebc-row"><span>Text size</span><button type="button" data-z="1">A</button><button type="button" data-z="1.12" style="font-size:16px">A</button><button type="button" data-z="1.25" style="font-size:19px">A</button></div><button type="button" data-a="simple">💡 Explain this page simply</button><div class="ebc-simple" aria-live="polite"></div>';
      box.appendChild(panel);document.getElementById('ebcAa').setAttribute('aria-expanded','true');
      panel.querySelectorAll('[data-z]').forEach(function(b){if(+b.dataset.z===zoom)b.setAttribute('aria-pressed','true');b.onclick=function(){zoom=+b.dataset.z;document.documentElement.style.zoom=zoom>1?zoom:'';ls('ebc-zoom',String(zoom));panel.querySelectorAll('[data-z]').forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')})}});
      panel.querySelector('[data-a=read]').onclick=function(){var b=this;if(!('speechSynthesis' in window)){b.textContent='Reading aloud is not supported in this browser';return}
        if(speaking){speechSynthesis.cancel();speaking=false;b.textContent='🔊 Read this page aloud';return}
        speechSynthesis.cancel();var parts=chunks(mainText()).slice(0,120);speaking=true;b.textContent='⏹ Stop reading';
        parts.forEach(function(p,i){var u=new SpeechSynthesisUtterance(p);u.lang=/[஀-௿]/.test(p)?'ta-IN':'en-IN';u.rate=.98;if(i===parts.length-1)u.onend=function(){speaking=false;if(panel){var r=panel.querySelector('[data-a=read]');if(r)r.textContent='🔊 Read this page aloud'}};speechSynthesis.speak(u)})};
      panel.querySelector('[data-a=simple]').onclick=function(){var out=panel.querySelector('.ebc-simple'),b=this;b.disabled=true;out.textContent='Thinking…';
        fetch('/api/lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t:'simple',title:pageTitle(),text:mainText().slice(0,3500)})}).then(function(r){return r.ok?r.json():Promise.reject()}).then(function(j){out.textContent=j.text}).catch(function(){var m=document.querySelector('meta[name=description]');out.textContent='• '+(m?m.content:pageTitle())}).then(function(){b.disabled=false})};
    };
    document.addEventListener('keydown',function(e){if(e.key==='Escape')closeP()});
    document.addEventListener('click',function(e){if(panel&&!box.contains(e.target))closeP()});
    document.getElementById('ebcSearch').onclick=openSearch;
    document.addEventListener('keydown',function(e){var t=e.target,typing=t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!typing)){e.preventDefault();openSearch()}});
  }
  var IDX=null;
  function openSearch(){
    if(document.querySelector('.ebc-search'))return;
    var prev=document.activeElement,ov=document.createElement('div');ov.className='ebc-ov ebc-search';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Search the website');
    ov.innerHTML='<div class="ebc-box ebc-sbox"><div class="ebc-sin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" placeholder="Search services, projects, prices… or ask anything" aria-label="Search" autocomplete="off"><kbd>Esc</kbd></div><div class="ebc-res" role="listbox"></div></div>';
    document.body.appendChild(ov);requestAnimationFrame(function(){ov.classList.add('on')});
    var inp=ov.querySelector('input'),res=ov.querySelector('.ebc-res'),sel=0,hits=[];
    function close(){ov.classList.remove('on');setTimeout(function(){ov.remove()},250);if(prev&&prev.focus)try{prev.focus()}catch(e){}}
    function ask(q){close();if(document.getElementById('botFab'))dispatchEvent(new CustomEvent('eb:ask',{detail:{q:q}}));else location.href=BASE+'index.html#ask='+encodeURIComponent(q)}
    function render(){var q=inp.value.trim().toLowerCase(),words=q.split(/\s+/).filter(function(w){return w.length>1});
      hits=!IDX||!words.length?[]:IDX.map(function(it){var t=it.t.toLowerCase(),d=(it.d||'').toLowerCase(),s=0;words.forEach(function(w){if(t.indexOf(w)>-1)s+=3;if(d.indexOf(w)>-1)s+=1});if(t.indexOf(q)>-1)s+=4;return [s,it]}).filter(function(x){return x[0]>0}).sort(function(a,b){return b[0]-a[0]}).slice(0,7).map(function(x){return x[1]});
      var html=hits.map(function(it,i){return '<a role="option" class="ebc-hit'+(i===sel?' on':'')+'" href="'+esc(BASE+it.u)+'"><b>'+esc(it.t)+'</b><span>'+esc(it.d||'')+'</span></a>'}).join('');
      if(q)html+='<button type="button" class="ebc-hit ebc-ask'+(sel===hits.length?' on':'')+'"><b>💬 Ask Build: “'+esc(inp.value.trim())+'”</b><span>Our assistant answers from this website</span></button>';
      else html='<p class="ebc-tip">Try “website price”, “billing software”, “Chennai”, “Shalini” or “mobile app”.</p>';
      res.innerHTML=html;var a=res.querySelector('.ebc-ask');if(a)a.onclick=function(){ask(inp.value.trim())}}
    inp.addEventListener('input',function(){sel=0;render()});
    inp.addEventListener('keydown',function(e){var n=hits.length+(inp.value.trim()?1:0);
      if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(n-1,sel+1);render()}else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(0,sel-1);render()}
      else if(e.key==='Enter'){e.preventDefault();if(sel<hits.length&&hits[sel])location.href=BASE+hits[sel].u;else if(inp.value.trim())ask(inp.value.trim())}});
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    ov.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();close()}});
    setTimeout(function(){inp.focus()},30);render();
    if(!IDX)fetch(BASE+'content/search.json',{cache:'no-cache'}).then(function(r){return r.json()}).then(function(j){IDX=j;render()}).catch(function(){IDX=[]});
  }
  css('ebc-extras',
    '.ebc-greet{font:500 14px/1.4 Geist,system-ui,sans-serif;color:var(--muted,#8E97AF);margin-bottom:10px}'+
    '.ebc-wb{position:fixed;right:16px;bottom:calc(160px + env(safe-area-inset-bottom,0px));z-index:40;max-width:320px;display:grid;gap:6px;padding:14px 40px 14px 16px;border-radius:16px;background:var(--panel,#121829);color:var(--ink,#E9ECF5);border:1px solid var(--line,rgba(233,236,245,.12));box-shadow:0 20px 50px -20px rgba(0,0,0,.5);font:14px/1.45 Geist,system-ui,sans-serif;opacity:0;transform:translateY(12px);transition:opacity .4s,transform .4s}'+
    '.ebc-wb.on{opacity:1;transform:none}.ebc-wb a{color:inherit;font-weight:600}.ebc-wb .ebc-wb-go{color:'+GOLD+';text-decoration:none}.ebc-wb button{position:absolute;top:8px;right:8px;border:0;background:transparent;color:inherit;font-size:18px;cursor:pointer;width:28px;height:28px;border-radius:50%}'+
    '.ebc-tools{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:40;display:flex;flex-direction:column;gap:8px;align-items:flex-start}'+
    '.ebc-tb{width:44px;height:44px;border-radius:50%;border:1px solid var(--line,rgba(127,127,127,.3));background:var(--panel,#fff);color:var(--ink,#111);font:700 15px Geist,system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;box-shadow:0 10px 24px -14px rgba(0,0,0,.5);transition:transform .2s,border-color .2s}'+
    '.ebc-tb:hover{transform:translateY(-2px);border-color:'+GOLD+'}.ebc-tb svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}'+
    '.ebc-tb:focus-visible,.ebc-panel button:focus-visible{outline:3px solid '+GOLD+';outline-offset:2px}'+
    '.ebc-panel{position:absolute;left:54px;bottom:0;width:270px;display:grid;gap:8px;padding:14px;border-radius:16px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,rgba(127,127,127,.25));box-shadow:0 24px 60px -24px rgba(0,0,0,.55);font:14px/1.45 Geist,system-ui,sans-serif}'+
    '.ebc-panel>button{text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid var(--line,rgba(127,127,127,.25));border-radius:10px;padding:9px 12px;cursor:pointer}.ebc-panel>button:hover{border-color:'+GOLD+'}'+
    '.ebc-row{display:flex;align-items:center;gap:6px}.ebc-row span{flex:1;color:var(--muted,#888)}.ebc-row button{width:36px;height:34px;border-radius:9px;border:1px solid var(--line,rgba(127,127,127,.25));background:transparent;color:inherit;cursor:pointer;font-weight:700}.ebc-row button[aria-pressed=true]{background:'+GOLD+';color:#0A0E1A;border-color:'+GOLD+'}'+
    '.ebc-simple{white-space:pre-wrap;font-size:13.5px;color:var(--muted,#666);max-height:220px;overflow:auto}.ebc-simple:empty{display:none}'+
    '.ebc-search{align-items:flex-start;padding-top:12vh}.ebc-sbox{width:min(640px,100%)}'+
    '.ebc-sin{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(233,236,245,.12)}.ebc-sin svg{width:20px;height:20px;fill:none;stroke:#8E97AF;stroke-width:2;flex:none}'+
    '.ebc-sin input{flex:1;background:transparent;border:0;color:#E9ECF5;font:500 17px Geist,system-ui,sans-serif;outline:none}.ebc-sin kbd{font:11px "Geist Mono",monospace;color:#8E97AF;border:1px solid rgba(233,236,245,.2);border-radius:6px;padding:2px 6px}'+
    '.ebc-res{display:grid;padding:8px;max-height:60vh;overflow:auto}.ebc-hit{display:grid;gap:2px;text-align:left;padding:10px 12px;border-radius:12px;text-decoration:none;color:#E9ECF5;background:transparent;border:0;font:inherit;cursor:pointer}'+
    '.ebc-hit span{color:#8E97AF;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ebc-hit.on,.ebc-hit:hover{background:rgba(245,176,60,.12)}.ebc-ask b{color:'+GOLD+'}.ebc-tip{margin:10px 12px;color:#8E97AF;font-size:14px}'+
    '@keyframes ebcPulse{0%{box-shadow:0 0 0 0 rgba(37,211,102,.55)}70%{box-shadow:0 0 0 16px rgba(37,211,102,0)}100%{box-shadow:0 0 0 0 rgba(37,211,102,0)}}'+
    'html:not(.ebc-still) .ebc-pulse{animation:ebcPulse 2.6s ease-out infinite}'+
    '@media (prefers-reduced-motion:reduce){.ebc-pulse{animation:none!important}.ebc-wb{transition:none}}'+
    '@media print{.ebc-tools,.ebc-wb,.ebc-bar,.wa,.botfab,#waBtn{display:none!important}}');


  /* ---------------- fancy dropdowns (replace the plain rectangle lists) ---------------- */
  var selN=0;
  function fancySelect(sel){
    if(sel.__ebc||sel.multiple||sel.closest('.ebc-ov,.ebc-panel'))return;sel.__ebc=1;
    var pill=sel.classList.contains('lang'),id='ebcs'+(++selN);
    var wrap=document.createElement('span');wrap.className='ebc-selw'+(pill?' pill':'');
    var btn=document.createElement('button');btn.type='button';btn.className='ebc-sel';btn.setAttribute('aria-haspopup','listbox');btn.setAttribute('aria-expanded','false');
    var lab=sel.getAttribute('aria-label')||(sel.labels&&sel.labels[0]?sel.labels[0].textContent.trim():'')||sel.name||'Choose';btn.setAttribute('aria-label',lab.slice(0,60));
    btn.innerHTML=(pill?'<svg class="ebc-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>':'')+'<span class="ebc-sv"></span><svg class="ebc-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    var host=pill?sel.closest('.langwrap')||sel:sel;
    host.parentNode.insertBefore(wrap,host);wrap.appendChild(btn);wrap.appendChild(host);
    if(pill)host.classList.add('ebc-hidelang');else sel.classList.add('ebc-native');
    sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
    var list=null,act=-1,last=-2;
    function label(){var o=sel.options[sel.selectedIndex];btn.querySelector('.ebc-sv').textContent=o?o.textContent:'';last=sel.selectedIndex;wrap.classList.toggle('empty',!!o&&o.value==='')}
    function close(focus){if(!list)return;list.classList.remove('on');var l=list;list=null;setTimeout(function(){l.remove()},180);btn.setAttribute('aria-expanded','false');wrap.classList.remove('open');if(focus)btn.focus()}
    function pick(i){if(i<0||i>=sel.options.length||sel.options[i].disabled)return;if(sel.selectedIndex!==i){sel.selectedIndex=i;sel.dispatchEvent(new Event('change',{bubbles:true}));sel.dispatchEvent(new Event('input',{bubbles:true}))}label();close(true)}
    function mark(){if(!list)return;[].forEach.call(list.children,function(li,i){li.classList.toggle('act',i===act);if(i===act){li.scrollIntoView({block:'nearest'});btn.setAttribute('aria-activedescendant',li.id)}})}
    function open(){if(list)return close();label();list=document.createElement('ul');list.className='ebc-list';list.setAttribute('role','listbox');list.id=id+'l';btn.setAttribute('aria-controls',list.id);
      [].forEach.call(sel.options,function(o,i){var li=document.createElement('li');li.id=id+'o'+i;li.setAttribute('role','option');li.setAttribute('aria-selected',i===sel.selectedIndex?'true':'false');if(o.disabled)li.setAttribute('aria-disabled','true');
        li.innerHTML='<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';li.firstChild.textContent=o.textContent;
        li.addEventListener('mousedown',function(e){e.preventDefault()});li.addEventListener('click',function(){pick(i)});li.addEventListener('mousemove',function(){if(act!==i){act=i;mark()}});list.appendChild(li)});
      wrap.appendChild(list);act=sel.selectedIndex;
      var r=btn.getBoundingClientRect();wrap.classList.toggle('up',r.bottom+300>innerHeight&&r.top>320);
      requestAnimationFrame(function(){if(list)list.classList.add('on')});btn.setAttribute('aria-expanded','true');wrap.classList.add('open');mark()}
    btn.addEventListener('click',open);
    var typed='',tt;
    btn.addEventListener('keydown',function(e){var n=sel.options.length;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!list){open();return}act=(act+(e.key==='ArrowDown'?1:n-1))%n;mark()}
      else if(e.key==='Enter'||e.key===' '){if(list){e.preventDefault();pick(act)}}
      else if(e.key==='Escape'){if(list){e.preventDefault();close(true)}}
      else if(e.key==='Tab'){close()}
      else if(e.key.length===1&&/\S/.test(e.key)){typed+=e.key.toLowerCase();clearTimeout(tt);tt=setTimeout(function(){typed=''},600);
        for(var i=0;i<n;i++)if(sel.options[i].textContent.trim().toLowerCase().indexOf(typed)===0){if(list){act=i;mark()}else pick(i);break}}});
    btn.addEventListener('blur',function(){setTimeout(function(){if(list&&!wrap.contains(document.activeElement))close()},120)});
    document.addEventListener('click',function(e){if(list&&!wrap.contains(e.target))close()});
    sel.addEventListener('change',label);
    new MutationObserver(label).observe(sel,{childList:true,subtree:true,characterData:true});
    setInterval(function(){if(sel.selectedIndex!==last&&!list)label()},700);
    label();
  }
  function fancyAll(){document.querySelectorAll('main select, header select, .langwrap select, #builder select, .pw select').forEach(fancySelect)}
  css('ebc-fancy',
    '.ebc-selw{position:relative;display:block;width:100%}.ebc-selw.pill{display:inline-block;width:auto}'+
    '.ebc-native{position:absolute!important;opacity:0!important;pointer-events:none!important;width:1px!important;height:1px!important;inset:auto!important;left:0!important;bottom:0!important}'+
    '.ebc-hidelang{display:none!important}'+
    '.ebc-sel{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;font-size:15px;color:var(--ink,#111);background:var(--bg,#fff);border:1px solid var(--line,rgba(127,127,127,.3));border-radius:14px;padding:12px 14px;cursor:pointer;transition:border-color .2s,box-shadow .2s,background .2s}'+
    '.ebc-sel:hover{border-color:var(--muted,#888)}.ebc-sel:focus-visible,.ebc-selw.open .ebc-sel{outline:none;border-color:'+GOLD+';box-shadow:0 0 0 3px rgba(245,176,60,.22)}'+
    '.ebc-sv{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ebc-selw.empty .ebc-sv{color:var(--muted,#888)}'+
    '.ebc-chev{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:transform .25s;opacity:.7}.ebc-selw.open .ebc-chev{transform:rotate(180deg)}'+
    '.ebc-selw.pill .ebc-sel{border-radius:999px;padding:7px 12px 7px 11px;gap:7px;font-size:13.5px;font-weight:600;min-width:118px;background:transparent}'+
    '.ebc-globe{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;opacity:.8}'+
    '.ebc-list{position:absolute;left:0;top:calc(100% + 8px);z-index:90;min-width:100%;max-height:300px;overflow:auto;margin:0;padding:6px;list-style:none;border-radius:16px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,rgba(127,127,127,.25));box-shadow:0 24px 60px -22px rgba(0,0,0,.45),0 4px 14px -8px rgba(0,0,0,.2);opacity:0;transform:translateY(-6px) scale(.98);transform-origin:top center;transition:opacity .18s,transform .18s}'+
    '.ebc-selw.pill .ebc-list{left:auto;right:0;min-width:170px}'+
    '.ebc-selw.up .ebc-list{top:auto;bottom:calc(100% + 8px);transform-origin:bottom center;transform:translateY(6px) scale(.98)}'+
    '.ebc-list.on{opacity:1;transform:none!important}'+
    '.ebc-list li{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;font-size:14.5px;line-height:1.3;white-space:nowrap}'+
    '.ebc-list li span{flex:1}.ebc-list li svg{width:16px;height:16px;fill:none;stroke:'+GOLD+';stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;opacity:0}'+
    '.ebc-list li.act{background:rgba(245,176,60,.14)}.ebc-list li[aria-selected=true]{font-weight:600}.ebc-list li[aria-selected=true] svg{opacity:1}.ebc-list li[aria-disabled=true]{opacity:.45;cursor:default}'+
    '@media (prefers-reduced-motion:reduce){.ebc-list,.ebc-chev{transition:none}}');

  /* ---------------- public API (used by the Super Admin preview) ---------------- */
  window.EBControl={preview:{offer:function(o,s){var old=document.querySelector('.ebc-ov');if(old)old.remove();return offerNode(o||{},s||{},true)},bar:function(b){return barNode(b||{})}},base:BASE};
  if(me&&me.hasAttribute('data-preview-only'))return;

  /* ---------------- run ---------------- */
  var started=false;
  function apply(c){
    if(started)return;started=true;
    var ctl=(c&&c.control)||{},settings=(c&&c.settings)||{};
    ready(function(){
      if(maybeMaintenance(ctl.maintenance,settings))return;
      hideSections(ctl.sections);
      maybeBar(ctl.banner);
      festival(ctl);
      maybeOffer(ctl.offer,settings);
      motionOff=(ctl.motion==='off');if(motionOff)document.documentElement.classList.add('ebc-still');
      motion(ctl.motion||'full');
      try{beacon();remember();greeting();whatsapp(settings);tools();setTimeout(welcomeBack,2500)}catch(e){}
      try{fancyAll();setTimeout(fancyAll,1500)}catch(e){}
    });
  }
  try{
    fetch(BASE+'content/site.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(apply,function(){apply(null)});
  }catch(e){apply(null)}
  setTimeout(function(){apply(null)},4000); // slow network: still give motion
})();
