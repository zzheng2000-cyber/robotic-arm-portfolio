'use strict';
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const pad = x => String(x).padStart(2,'0');
const canvas=$('arm'), view=ArmView.make(canvas);
const pathSelect=$('path'), scrub=$('scrub'), play=$('animate');
let trace, angle, tilt, sample, active=false, previous=0, request=0, speed=.5;
const last=()=>trace.q.length-1;
function resize() {
  const h=canvas.clientHeight-parseFloat(getComputedStyle(canvas).paddingTop);
  const ratio=active?1.15:Math.min(2,Math.max(1.6,window.devicePixelRatio));
  view.resize(canvas.clientWidth,h,ratio);
}
function paint() {
  view.render(trace,sample,angle,tilt);
  const idx=Math.round(sample);
  scrub.value=idx;
  scrub.style.setProperty('--position',(100*sample/last())+'%');
  scrub.setAttribute('aria-valuetext','Waypoint '+idx+' of '+last());
  $('frame').textContent=pad(idx)+' / '+last();
  $('time').textContent=(idx*.05).toFixed(2)+' s';
  $('state').textContent=idx?(trace.passed[idx-1]?'Passed':'Missed'):'Start';
  $('state').style.color=idx?(trace.passed[idx-1]?'var(--teal)':'var(--deep)'):'inherit';
}
function animate(now) {
  if (!active) return;
  if (previous) sample=Math.min(last(),sample+(now-previous)*speed/50);
  previous=now;
  if (sample>=last()) return playing(false);
  paint();
  request=requestAnimationFrame(animate);
}
function playing(on) {
  cancelAnimationFrame(request);
  active=on;previous=0;
  if (on && sample>=last()) sample=0;
  if (!on) sample=Math.round(sample);
  play.title=(on?'Pause':'Play')+' replay';
  play.setAttribute('aria-label',play.title);
  play.querySelector('use').setAttribute('href',on?'#pause':'#play');
  resize();paint();
  if(on)request=requestAnimationFrame(animate);
}
function selectTrace(index) {
  trace=STUDY.traces[index];
  pathSelect.value=index;
  angle=trace.az;tilt=trace.el;sample=trace.wp;
  scrub.max=last();
  $('controller').textContent=trace.method==='DLS'?'DLS':'Fixed five · 302';
  playing(false);
}
STUDY.traces.forEach((t,i)=>pathSelect.add(new Option(t.title,i)));
selectTrace(0);
pathSelect.addEventListener('change',()=>selectTrace(Number(pathSelect.value)));
new ResizeObserver(()=>{resize();paint()}).observe(canvas);
play.onclick=()=>playing(!active);
scrub.oninput=()=>{sample=Number(scrub.value);playing(false)};
$('speed').onclick=()=>{
  speed=speed===.5?1:speed===1?.25:.5;
  $('speed').textContent=speed+'×';
  $('speed').setAttribute('aria-label','Playback speed '+speed+' times. Change speed');
};
const reset=()=>{angle=trace.az;tilt=trace.el;paint()};
$('reset-view').onclick=reset;
let drag=null;
canvas.onpointerdown=e=>{
  if (e.button!==0) return;
  drag={x:e.clientX,y:e.clientY,angle,tilt};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
  angle=drag.angle-(e.clientX-drag.x)*.012;
  tilt=clamp(drag.tilt+(e.clientY-drag.y)*.008,.10,1.23);
  if(!active)paint();
};
canvas.onlostpointercapture=()=>{drag=null};
canvas.onkeydown=e=>{
  if (e.key==='Home') {e.preventDefault();return reset()}
  if(e.key===' '){e.preventDefault();return playing(!active)}
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  angle+=(e.key==='ArrowRight'?-.13:e.key==='ArrowLeft'?.13:0);
  tilt=clamp(tilt+(e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0),.10,1.23);
  paint();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)playing(false)});
$('jump').onclick=()=>{
  selectTrace(3);
  $('demo').scrollIntoView({block:'center'});
  scrub.focus({preventScroll:true});
};

// Each square is one assigned path. Completion requires zero missed waypoints.
const modeButtons=Array.from($('modes').querySelectorAll('button'));
const families=['Slow interior','Wide interior','Rapid reversal','Near extension','Outer posture','Reach and retract','Alternating sweep','Chirped wave'];
const descriptions=[
  '',
  'The simulator places each joint at the requested angle. This checks the geometry without a motor deadline.',
  'Simulated motors follow the original commands. The tool must reach each target within 50 ms.',
  'The solver recalculates from the simulated arm’s measured joint angles every 50 ms.'
];
const methodNotes={
  DLS:'The classical solver starts from the last joint positions and iteratively reduces the tool error.',
  fixed:'The network makes five corrections. If an error remains outside tolerance, the classical solver takes over.',
  early:'The solver checks the starting pose and stops at the first passing correction. After five attempts it falls back to the classical solver.'
};
let mode=1,selected=0;
const cells=[];
const rows=()=>STUDY.results[$('policy').value];
function describe(i) {
  const row=rows()[i], count=row[0], misses=row[mode];
  return families[Math.floor(i/20)]+' '+pad(1+i%20)+' · '+(count-misses)+'/'+count+' waypoints passed';
}
function inspect(i, focus=false) {
  if(i===undefined) return;
  cells[selected].tabIndex=-1;
  cells[selected].setAttribute('aria-pressed','false');
  selected=clamp(i,0,159);
  cells[selected].tabIndex=0;
  cells[selected].setAttribute('aria-pressed','true');
  $('detail').textContent=describe(selected);
  if (focus)cells[selected].focus({preventScroll:true});
}
families.forEach((name,r)=>{
  const row=document.createElement('div');
  row.className='matrix-row';
  const label=document.createElement('span');
  label.textContent=name;row.append(label);
  for(let j=0;j<20;j++){
    const i=r*20+j;
    const cell=document.createElement('button');
    cell.type='button';cell.tabIndex=-1;
    cell.setAttribute('aria-pressed','false');
    cell.onclick=()=>inspect(i,true);
    cell.onpointerenter=()=>{$('detail').textContent=describe(i)};
    cell.onpointerleave=()=>{$('detail').textContent=describe(selected)};
    cell.onkeydown=e=>{
      const delta={ArrowRight:1,ArrowLeft:-1,ArrowUp:-20,ArrowDown:20}[e.key];
      if(delta){e.preventDefault();inspect(i+delta,true)}
    };
    row.append(cell);cells.push(cell);
  }
  $('grid').append(row);
});
function updateStudy(){
  const results=rows();
  $('policy-note').textContent=methodNotes[$('policy').value.split('_')[0]];
  modeButtons.forEach((b,j)=>{
    const m=j+1,n=results.filter(row=>row[m]===0).length;
    b.querySelector('b').textContent=n+' / 160';
    b.setAttribute('aria-pressed',m===mode?'true':'false');
  });
  $('mode-copy').textContent=descriptions[mode];
  cells.forEach((c,i)=>{
    c.setAttribute('aria-label',describe(i));
    c.classList.toggle('pass',results[i][mode]===0);
  });
  inspect(selected);
}
modeButtons.forEach(b=>b.onclick=()=>{mode=Number(b.dataset.mode);updateStudy()});
$('policy').onchange=updateStudy;
updateStudy();

// Plot the recorded signed angles without treating 180 degrees as a wrap.
const X=t=>52+t*6.8, Y=a=>224-(a+180)*.54;
const orange='#ff8342',teal='#71d6c7';
function chart(){
  let svg='';
  const line=(a,b,c,d,color,extra='')=>'<path d="M'+a+' '+b+'L'+c+' '+d+'" stroke="'+color+'" '+extra+'/>';
  const label=(x,y,text,align='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+text+'</text>';
  for(let a=-180;a<=180;a+=90) {
    svg+=line(X(0),Y(a),X(72),Y(a),'#46514e')+label(X(0)-10,Y(a)+4,a,'end');
  }
  for(let t=0;t<=72;t+=12)svg+=label(X(t),249,t);
  svg+=line(X(62),20,X(62),227,'#eff6f4','stroke-dasharray="3 4"');
  svg+=label(X(62),14,'WP 62');
  for(let a=1;a<=2;a++){
    const points=STUDY.wrist.map(p=>X(p[0])+','+Y(p[a])).join(' ');
    svg+='<polyline points="'+points+'" stroke="'+(a===1?orange:teal)+'" stroke-width="2.6" fill="none" stroke-linejoin="round"/>';
    svg+='<circle cx="'+X(62)+'" cy="'+Y(STUDY.wrist[62][a])+'" r="4.9" fill="'+(a===1?orange:teal)+'" stroke="#1a201f" stroke-width="1.5"/>';
  }
  $('wrist-chart').innerHTML=svg;
}
chart();
const dialog=$('reader');
function read(credits) {
  if(active)playing(false);
  dialog.classList.toggle('license',credits);
  $('dialog-title').textContent=credits?'Robot model credits':'analyze.py';
  $('source').textContent=credits?BUNDLE.license:BUNDLE.python;
  dialog.showModal();dialog.querySelector('pre').scrollTop=0;
}
document.querySelectorAll('[data-code]').forEach(b=>b.onclick=()=>read(false));
$('credits').onclick=()=>read(true);
$('dismiss').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
document.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>{
  const blob=new Blob([Uint8Array.from(atob(BUNDLE.zip),s=>s.charCodeAt(0))],{type:'application/zip'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='KUKA-analysis.zip';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),15000);
});
