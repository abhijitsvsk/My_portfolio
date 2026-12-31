import { INTERESTS } from './data.js';
import { icon, bindIconMotion } from './icons.js';

const key = 'crt-interests-v1';
const clamp = (x,a,b)=>Math.min(b,Math.max(a,x));
let settings = {};
try { const parsed=JSON.parse(localStorage.getItem(key));
  if(parsed && typeof parsed==='object' && !Array.isArray(parsed))settings=parsed; } catch {}
const saved = () => ({snap:settings.snap!==false, gap:clamp(+settings.gap||12,6,22),
  wide:settings.wide, narrow:settings.narrow});
const persist = () => { try { localStorage.setItem(key,JSON.stringify(saved())); } catch {} };
let refresh = ()=>{};

export function addInterestControls(panel) {
  const group = document.createElement('div');
  group.className='tune-group';
  group.innerHTML=`<span class="tune-label">Off the Clock</span>
    <p>In Edit mode, drag a tile to move or swap it. Drag its corner to resize. Arrow keys move, Shift + arrows resize.</p>
    <label>Spacing <input id="interest-gap" type="range" min="6" max="22"></label>
    <label><input id="interest-snap" type="checkbox"> Snap to grid</label>
    <button type="button" class="tune-action-btn" id="interest-reset">Reset interest tiles</button>`;
  panel.lastElementChild.before(group);
  const gap=group.querySelector('#interest-gap'), snap=group.querySelector('#interest-snap');
  const sync=()=>{gap.value=saved().gap;snap.checked=saved().snap;refresh();};
  const reset=()=>{settings={};persist();sync();};
  gap.oninput=()=>{
    // Retain the user's tile order when adjusting the gutter. A freeform
    // placement that no longer fits falls back to rows in reading order.
    settings.gap=+gap.value;
    persist();
    refresh();
  };
  snap.onchange=()=>{settings.snap=snap.checked;persist();};
  group.querySelector('button').onclick=reset;
  sync();
  return {reset,saved};
}

export const tiles=`<div class="interest-board" data-protect>
  ${INTERESTS.map(([id,name],i)=>`<button type="button" class="interest-tile" aria-pressed="false" data-interest="${i}">
    ${icon(id)}<span data-type="copy">${name}</span><i aria-hidden="true"></i></button>`).join('')}
  </div><p class="interest-output" data-type="copy" data-protect aria-live="polite">Pick an icon to see what keeps me up late.</p>`;

// Horizontal positions use a 600-unit board. Keep row heights in CSS pixels
// so zoom and narrow preview changes don't shrink text or touch targets.
export function mountInterests(view, react, signal) {
  const board=view.querySelector('.interest-board'), buttons=[...board.children];
  const editing=()=>document.querySelector('#app-stage').dataset.editing==='true';
  let boxes, mode, unit, gap, minW, minH, drag, suppress;
  const valid=list=>Array.isArray(list) && list.length===buttons.length && list.every((a,i)=>
    a && [a.x,a.y,a.w,a.h].every(Number.isFinite) &&
    a.x>=0 && a.y>=0 && a.x+a.w<=600.01 && a.y+a.h<=480 && a.w>=minW && a.h>=minH &&
    list.every((b,j)=>i===j || (b && (a.x+a.w+gap<=b.x+.01 || b.x+b.w+gap<=a.x+.01 ||
      a.y+a.h+gap<=b.y+.01 || b.y+b.h+gap<=a.y+.01))));
  function draw(list) {
    list.forEach(({x,y,w,h},i)=>Object.assign(buttons[i].style,{
      left:x/6+'%', top:y+'px', width:w/6+'%',height:h+'px'
    }));
    board.style.height=Math.max(...list.map(r=>r.y+r.h))+'px';
  }
  function layout(){
    if(!board.clientWidth)return;
    drag=null;
    unit=board.clientWidth/600;
    mode=board.clientWidth<390?'narrow':'wide';
    gap=saved().gap;
    const w=(600-2*gap)/3, h=mode==='narrow'?86:104;
    minW=Math.min(w,Math.ceil(78/unit));
    minH=80;
    const custom=settings[mode];
    const order=buttons.map((_,i)=>i);
    if(Array.isArray(custom) && custom.length===buttons.length)
      order.sort((a,b)=>custom[a]?.y-custom[b]?.y || custom[a]?.x-custom[b]?.x);
    boxes=valid(custom) ? custom : buttons.map((_,i)=>order.indexOf(i)).map(i=>({
      x:(i<3?i:i-2.5)*(w+gap), y:i<3?0:h+gap, w,h
    }));
    draw(boxes);
  }
  function proposal(i,resize,dx,dy) {
    const b=boxes[i], grid=n=>saved().snap?Math.round(n/6)*6:Math.round(n);
    const list=boxes.slice();
    list[i]=resize?{...b,w:clamp(b.w+grid(dx),minW,600-b.x),h:clamp(b.h+grid(dy),minH,480-b.y)}
      :{...b,x:clamp(b.x+grid(dx),0,600-b.w),y:clamp(b.y+grid(dy),0,480-b.h)};
    if(valid(list))return list;
    if(!resize){
      const x=b.x+b.w/2+dx,y=b.y+b.h/2+dy;
      const j=boxes.findIndex(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
      if(j>=0 && j!==i){list[i]=boxes[j];list[j]=b;return list;}
    }
    return null;
  }
  function commit(list){
    if(list){boxes=list;settings[mode]=boxes;persist();}
    draw(boxes);
  }
  buttons.forEach((button,i)=>{
    const replay=bindIconMotion(button);
    button.onclick=e=>{
      if(editing() || (suppress===i && e.detail))return;
      replay();
      const [,,description,pose]=INTERESTS[i];
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      board.nextElementSibling.textContent=description;
      react(pose);
    };
    button.onkeydown=e=>{
      if(!editing()||!e.key.startsWith('Arrow'))return;
      e.preventDefault();
      const delta={Left:[-6,0],Right:[6,0],Up:[0,-6],Down:[0,6]}[e.key.slice(5)];
      commit(proposal(i,e.shiftKey,...delta));
    };
    button.onpointerdown=e=>{
      suppress=null;
      if(!editing() || drag || e.button!==0)return;
      button.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,resize:e.target.matches('i')};
    };
    button.onpointermove=e=>{
      if(drag?.id!==e.pointerId || !editing())return;
      const scale=board.getBoundingClientRect().width/board.clientWidth;
      const dx=(e.clientX-drag.x)/scale,dy=(e.clientY-drag.y)/scale;
      if(Math.hypot(dx,dy)<3){drag.last=null;draw(boxes);return;}
      suppress=i;
      const list=proposal(i,drag.resize,dx/unit,dy);
      drag.last=list;
      draw(list||boxes);
    };
    button.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      commit(editing()?drag.last:null);
      drag=null;
    };
    button.onlostpointercapture=button.onpointercancel=e=>{
      if(drag?.id===e.pointerId){drag=null;draw(boxes);}
    };
  });
  let width;
  const observer=new ResizeObserver(()=>{
    if(width!==board.clientWidth){width=board.clientWidth;layout();}
  });
  refresh=layout;
  layout();
  observer.observe(board);
  signal.addEventListener('abort',()=>{observer.disconnect();refresh=()=>{};});
}
