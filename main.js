(() => {
  const menu = document.querySelector('.menu'), nav = document.querySelector('#nav');
  function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}
  menu.addEventListener('click',()=>{let open=menu.getAttribute('aria-expanded')==='true';if(open) closeMenu();else{nav.classList.add('open');menu.setAttribute('aria-expanded','true')}});
  nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){closeMenu();menu.focus()}});
  const stage=document.querySelector('.stage'),story=document.querySelector('#story'),steps=[...document.querySelectorAll('[data-step]')],layers=[...document.querySelectorAll('[data-layer]')],buttons=[...document.querySelectorAll('[data-scene]')],toggle=document.querySelector('#view-toggle'),label=document.querySelector('#scene-label');
  const names=['01 / Viewfinder','02 / Film','03 / Exposure','04 / Color calibration','05 / Digital darkroom'];
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),mobile=window.matchMedia('(max-width: 760px)');
  let active=0,assembled=false,override=false,scheduled=false;
  function setScene(i){active=i;label.textContent=names[i];layers.forEach((l,j)=>l.classList.toggle('active',i===j));buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));}
  function setAssembly(value){assembled=value;stage.classList.toggle('assembled',value);toggle.textContent=value?'Assembled view':'Exploded view';toggle.setAttribute('aria-pressed',String(!value));}
  function onScroll(){scheduled=false;if(reduced.matches||mobile.matches||override)return;let center=innerHeight*.56;let best=0,dist=Infinity;steps.forEach((s,i)=>{const b=s.getBoundingClientRect();const d=Math.abs((b.top+b.bottom)/2-center);if(d<dist){dist=d;best=i}});setScene(best);let r=story.getBoundingClientRect(),first=steps[0].getBoundingClientRect(),last=steps[4].getBoundingClientRect();let start=Math.max(0,Math.min(1,(center-first.top+innerHeight*.1)/(innerHeight*.45)));let end=Math.max(0,Math.min(1,(last.bottom-center+innerHeight*.12)/(innerHeight*.48)));stage.style.setProperty('--spread',String(Math.min(start,end)));if(r.top>innerHeight||r.bottom<0)return;}
  window.addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(onScroll)}},{passive:true});
  window.addEventListener('resize',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(onScroll)}},{passive:true});
  buttons.forEach((b,i)=>b.addEventListener('click',()=>{override=false;setAssembly(false);stage.style.setProperty('--spread','1');setScene(i);if(!mobile.matches)steps[i].scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'center'});else{override=true;}}));
  toggle.addEventListener('click',()=>{override=true;setAssembly(!assembled);if(!assembled)stage.style.setProperty('--spread','1')});
  setScene(0);onScroll();
})();
