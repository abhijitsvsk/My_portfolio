import {suits,activities,drawBuddy} from './companion-art.js';

const greetings=[
  'Hi there!\nNice to meet you.',
  "Hey, I’m Abhijit!\nWelcome to my corner of the internet.",
  "Oh, hey!\nDidn't see you there.",
  'Hey there!\nWelcome aboard.',
  "Visitor detected.\nOh, it’s you! Hi!"
];
const messages={
  greeting:greetings[2],profile:'Here’s my professional side.',
  work:'Here’s what I’m working on.',stack:'My favorite tools.',
  contact:'Well, that’s me.\nYour turn to say hi.',detail:'See how it works?'
};
const ranges={
  large:['Opening size',56,148,'px',100],small:['Scroll size',16,72,'px',54],
  shrink:['Finish shrinking',25,95,'%',65],offset:['Opening position',0,100,'%',0],
  portrait:['Portrait width',16,30,'%',23],gap:['Column gap',2,9,'%',6],
  spacing:['Space below tagline',4,36,'px',18],speed:['Walking speed',50,180,'%',100],
  jump:['Jump height',0,28,'px',12],brightness:['Brightness',65,140,'%',100],
  glow:['Glow',0,10,'px',3],type:['Typing speed',12,90,' cps',42],
  duration:['Speech duration',2,12,'s',6],idle:['First idle activity',6,30,'s',12]
};
const selects={
  route:['Path',['auto','Alternate sides'],['left','Prefer left'],['right','Prefer right']],
  bubble:['Speech bubble',['outline','Pixel outline'],['solid','Solid phosphor'],['plain','Plain text']],
  talk:['Dialogue',['repeat','On each visit'],['once','Once per section'],['quiet','Only on tap']],
  eyes:['Eyes',['normal','Bright'],['tiny','Small'],['happy','Smiling']],
  pixels:['Pixel detail',['fine','Fine'],['coarse','Chunky']],
};
const toggles={track:'Follow pointer',interact:'Tap reactions',rest:'Idle activities',sleep:'Sleep',reduced:'Reduced motion',game:'Gaming',film:'Movies',book:'Comics',pose:'Power pose',code:'Laptop',coffee:'Coffee'};
const defaults={style:'racer',...messages};
for(const [id,spec] of Object.entries(ranges)) defaults[id]=spec[4];
for(const [id,spec] of Object.entries(selects)) defaults[id]=spec[1][0];
for(const id in toggles) defaults[id]=id!=='reduced';
for(const id of ['profile','work','stack','contact']) {
  selects[id+'Side']=[id[0].toUpperCase()+id.slice(1)+' side',['auto','Automatic'],['left','Left'],['right','Right']];
  defaults[id+'Side']='auto';
}
const key='crt-helper-v3';
function load(){
  const out={...defaults};
  let raw;
  try {
    const fresh=localStorage.getItem(key);
    raw=JSON.parse(fresh||localStorage.getItem('crt-helper-v2')||localStorage.getItem('crt-helper-v1'));
    if(!fresh && raw) { raw.style='racer'; raw.talk='repeat'; }
  } catch {}
  for(const k of Object.keys(defaults)){
    const v=raw?.[k];
    if(typeof v!==typeof defaults[k]) continue;
    if(k==='style' && !Object.hasOwn(suits,v))continue;
    if(selects[k] && !selects[k].slice(1).some(([id])=>id===v))continue;
    if(ranges[k])out[k]=Math.min(ranges[k][2],Math.max(ranges[k][1],v));
    else out[k]=typeof v==='string'?v.slice(0,96):v;
  }
  return out;
}

export function makeControls({activate, preview, goto, update, checkpoint}) {
  const cfg=load();
  const panel=document.createElement('section');
  panel.className='tune-panel buddy-panel';
  panel.dataset.panel='character';
  panel.hidden=true;
  const entries=Object.entries;
  function fields(keys){
    return keys.split(' ').map(k=>{
      if(ranges[k]){
        const [title,min,max]=ranges[k];
        return `<div class="tune-slider"><label for="buddy-${k}">${title}<span id="read-${k}"></span></label><input id="buddy-${k}" type="range" min="${min}" max="${max}" data-buddy="${k}"></div>`;
      }
      if(selects[k]){
        const [title,...values]=selects[k];
        return `<label class="buddy-field">${title}<select data-buddy="${k}">${values.map(([v,name])=>`<option value="${v}">${name}</option>`).join('')}</select></label>`;
      }
      if(toggles[k])return `<label class="tune-check"><input type="checkbox" data-buddy="${k}">${toggles[k]}</label>`;
      return `<label class="buddy-field">${k[0].toUpperCase()+k.slice(1)}<textarea rows="2" maxlength="96" data-buddy="${k}"></textarea></label>`;
    }).join('');
  }
  panel.innerHTML=`
    <div class="buddy-styles">${entries(suits).map(([id,label])=>`<button data-style-id="${id}"><canvas width="${id==='racer'?64:48}" height="${id==='racer'?64:48}"></canvas>${label}</button>`).join('')}</div>
    <div class="buddy-pair"><button data-act="greet">↻ Greeting</button><button id="compare-cp3">↩ CP3</button></div>
    ${fields('large small')}
    <p class="tune-note" id="buddy-readout"></p>
    <div class="buddy-links">${['Home','Profile','Work','Stack','Contact'].map(label=>`<button data-dest="${label.toLowerCase()}">${label}</button>`).join('')}</div>
    <div class="buddy-pair"><select id="select-act" aria-label="Preview activity">${entries(activities).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select><button id="try-act">Play</button></div>
    <button id="tour">▶ Preview journey</button>
    <details open><summary>Dialogue</summary>
      <select id="preset-greeting" aria-label="Greeting choice">${greetings.map((s,i)=>`<option value="${i}">${'ABCDE'[i]} · ${s.split('\n')[0]}</option>`).join('')}<option value="custom">Custom</option></select>
      ${fields('greeting talk bubble type duration profile work stack contact detail')}
    </details>
    <details><summary>Movement & placement</summary>${fields('shrink speed jump route profileSide workSide stackSide contactSide offset portrait gap spacing')}</details>
    <details><summary>Appearance</summary>${fields('eyes pixels brightness glow')}</details>
    <details><summary>Interactions & idle</summary>${fields('idle')}<div class="look-checks">${fields('track interact rest sleep reduced game film book pose coffee code')}</div></details>`;
  document.querySelector('#tune-body').prepend(panel);
  document.querySelector('.tune-tabs').insertAdjacentHTML('afterbegin','<button class="tune-tab" role="tab" data-tab="character">Character</button>');
  const $=s=>panel.querySelector(s);
  const styles=[...panel.querySelectorAll('[data-style-id]')];
  function sync(){
    for(const el of panel.querySelectorAll('[data-buddy]')){
      const k=el.dataset.buddy;
      if(el.type==='checkbox') el.checked=cfg[k];
      else if(el.value!==String(cfg[k]))el.value=cfg[k];
      if(ranges[k]) $('#read-'+k).textContent=cfg[k]+ranges[k][3];
    }
    const idx=greetings.indexOf(cfg.greeting);
    $('#preset-greeting').value=idx<0?'custom':String(idx);
    styles.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.styleId===cfg.style)));
    const poseChk=$('[data-buddy="pose"]');
    if(poseChk && poseChk.nextSibling) poseChk.nextSibling.textContent='Power pose';
    for(const k of ['game','film','book','pose','coffee','code']){
      const el=$('[data-buddy="'+k+'"]');
      if(el) el.disabled=!cfg.rest;
    }
  }
  function commit(k){
    sync();
    if(k==='eyes'||k==='pixels') paintStyleThumbs();
    try{localStorage.setItem(key,JSON.stringify(cfg));}catch{}
    activate();
    update(k);
  }
  function paintStyleThumbs(){
    const st=getComputedStyle(document.documentElement);
    const bg=st.getPropertyValue('--crt-bg').trim()||'#06110A';
    const dim=st.getPropertyValue('--crt-dim').trim()||'#58C478';
    const bright=st.getPropertyValue('--crt-bright').trim()||'#7CFFA0';
    const accent=st.getPropertyValue('--crt-accent').trim()||'#C2FFD2';
    const pal=[bg,'color-mix(in srgb,'+bright+' 22%,'+bg+')',dim,bright,accent];
    styles.forEach(b=>{
      const cv=b.querySelector('canvas');
      drawBuddy(cv,b.dataset.styleId,'wave',0,[0,0],1,pal,cfg.eyes,cfg.pixels);
    });
  }
  styles.forEach(b=>{
    b.onclick=()=>{cfg.style=b.dataset.styleId;commit('style');};
  });
  const palKey=()=>{
    const st=getComputedStyle(document.documentElement);
    return ['--crt-bg','--crt-dim','--crt-bright','--crt-accent'].map(p=>st.getPropertyValue(p).trim()).join('|');
  };
  paintStyleThumbs();
  let lastPalKey=palKey();
  const palObs=new MutationObserver(()=>{
    const keyNow=palKey();
    if(keyNow!==lastPalKey){lastPalKey=keyNow;paintStyleThumbs();}
  });
  palObs.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  panel.oninput=e=>{
    const el=e.target,k=el.dataset.buddy;
    if(!k)return;
    cfg[k]=el.type==='range'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value;
    commit(k);
  };
  $('#preset-greeting').onchange=e=>{
    cfg.greeting=greetings[e.target.value]??'';
    commit('greeting');
    if(!cfg.greeting)$('[data-buddy="greeting"]').focus();
  };
  $('#compare-cp3').onclick=checkpoint;
  $('[data-act]').onclick=()=>{activate();goto('home');preview('greet');};
  $('#try-act').onclick=()=>{activate();preview($('#select-act').value);};
  for(const btn of panel.querySelectorAll('[data-dest]')) btn.onclick=()=>{activate();goto(btn.dataset.dest);};
  $('#tour').onclick=()=>{activate();goto('tour');};
  sync();
  return {cfg,setStyle(s){if(Object.hasOwn(suits,s)){cfg.style=s;commit('style');}},reset(){Object.assign(cfg,defaults);sync();paintStyleThumbs();try{localStorage.removeItem(key);}catch{}}};
}
