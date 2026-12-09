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
      maybeOffer(ctl.offer,settings);
      motionOff=(ctl.motion==='off');
      motion(ctl.motion||'full');
    });
  }
  try{
    fetch(BASE+'content/site.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(apply,function(){apply(null)});
  }catch(e){apply(null)}
  setTimeout(function(){apply(null)},4000); // slow network: still give motion
})();
