import { sketch } from './sketches.js';
import { mountCompanion } from './companion.js';
import { makeControls } from './companion-controls.js';
import { drawBuddy } from './companion-art.js';
import { createElementsStudio } from './elements-studio.js';

const scenes = [
  ['companion', 'Companion', 'Tap the character to say hi. Tune size, movement and dialogue in Character.'],
  ['mobius', 'CP3 · Möbius', 'Drag the ribbon to spin it. Tap to pause or resume.'],
  ['knot', 'Wireframe', 'Drag to rotate. Tap to change the knot.'],
  ['kerala', 'Kerala', 'Tap the backwaters to switch the monsoon on or off.'],
  ['radar', 'Radar', 'Move across the radar to aim. Tap to lock the sweep.'],
  ['policy', 'AI check', 'Tap the simulation to change the elapsed time and see the retry rule.'],
];
import { PROFILE } from './data.js';
const lines = [
  PROFILE.tagline,
  'I automate things that annoy me.',
  'I build things I wish already existed.',
  'Somewhere between an idea and a working prototype.',
  'I build tools. Then I try to break them.',
  'I build things to understand how they work.',
  'I build AI systems and check their answers.',
  'Build. Break. Understand.',
  'Curious by default.',
  'I learn by building things I wish existed.',
  '',
];
const defaults = {scene:'companion', line:lines[0], seconds:1.4, role:true, clock:true, chapters:true, motion:true, original:false};
const key = 'crt-opening-choices-v2';
const $ = s => document.querySelector(s);
const isPhoneScreenGuard = () =>
  (Boolean(window.matchMedia?.('(pointer: coarse)').matches) && Math.min(innerWidth, innerHeight) < 600) ||
  innerWidth < 720;
const isCompactSheet = () => innerWidth <= 720 || innerHeight < 500;

function load() {
  const value = {...defaults};
  try {
    const fresh = localStorage.getItem(key);
    const saved = JSON.parse(fresh || localStorage.getItem('crt-opening-choices-v1'));
    for (const k of Object.keys(value)) {
      if (typeof saved?.[k] === typeof value[k]) value[k] = saved[k];
    }
    if (!saved?.contentVersion && value.line === 'I build tools. Then I try to break them.') value.line=PROFILE.tagline;
    if (!fresh) {value.scene='companion';value.original=false;}
  } catch {}
  if (!scenes.some(([id]) => id === value.scene)) value.scene = defaults.scene;
  value.line = value.line.slice(0,80);
  value.seconds = Math.min(2.5, Math.max(.4, value.seconds));
  return value;
}

export function createOpening(refresh, previewMode, mode) {
  let options = load(), dispose, cp1;
  let guide, tourTimer, studio;
  const memory={visited:new Set(),departed:false};
  if (![...document.head.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/opening\.css(?:[?#]|$)/.test(l.href))) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./opening.css', import.meta.url);
    document.head.append(css);
  }
  const tabs = $('.tune-tabs');
  tabs.insertAdjacentHTML('afterbegin','<button type="button" role="tab" class="tune-tab" data-tab="opening">Opening</button>');
  $('[data-tab="type"]').textContent = 'Type';
  if(previewMode) $('[data-seg="screenMode"]').closest('.tune-group').hidden = true;
  const panel = document.createElement('section');
  panel.hidden = true;
  panel.className = 'tune-panel';
  panel.dataset.panel = 'opening';
  panel.innerHTML = `
    <div class="look-grid">
      ${scenes.map(([id,label]) => `<button data-scene="${id}"><canvas aria-hidden="true" width="160" height="80"></canvas>${label}</button>`).join('')}
      <button id="show-contact"><canvas aria-hidden="true" width="160" height="80"></canvas>Contact ↓</button>
      <button id="opening-before"><span>↶</span>CP2 original</button>
    </div>
    <p class="tune-note" id="art-hint" aria-live="polite"></p>
    <div class="tune-group">
      <label class="tune-label" for="opening-pick">Tagline</label>
      <select id="opening-pick">${lines.map((name,i)=>`<option value="${i}">${name || 'No tagline'}</option>`).join('')}<option value="custom">Write my own…</option></select>
      <input type="text" maxlength="80" aria-label="Edit tagline" placeholder="Type your own line" id="opening-line">
      <div class="look-checks">${[['role','Role'],['clock','IST clock'],['chapters','Chapters'],['motion','Animate art']].map(([id,label])=>`<label class="tune-check"><input type="checkbox" data-look-key="${id}">${label}</label>`).join('')}</div>
    </div>
    <div class="tune-slider">
      <label for="opening-boot">Power-on <span id="boot-duration"></span></label>
      <input id="opening-boot" type="range" min=".4" max="2.5" step=".1">
    </div>
    <button class="tune-action-btn" id="opening-replay">↻ Replay here</button>
    <p class="tune-note">Use Flat Sharp for interactive art. Start closes TUNE and replays your opening.</p>`;
  $('#tune-body').prepend(panel);
  const buttons = [...panel.querySelectorAll('[data-scene]')];
  const checks = [...panel.querySelectorAll('[data-look-key]')];
  const before = $('#opening-before'), line = $('#opening-line'), pick = $('#opening-pick');
  const boot = $('#opening-boot'), power = $('#crt-powerline');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const skip = () => power.classList.remove('is-running');
  for (const event of ['pointerdown','keydown','wheel','touchstart']) {
    window.addEventListener(event, skip, {passive:true,capture:true});
  }
  reduced.addEventListener('change', skip);
  function activate(){
    if (mode==='curved' && !isPhoneScreenGuard()) $('[data-seg="screenMode"] [data-val="flat"]').click();
    if(cp1 || options.original || options.scene!=='companion'){
      options.scene='companion';
      change();
    }
  }
  function cancelTour(){
    clearTimeout(tourTimer);
    $('#tour').textContent='▶ Preview journey';
    tourTimer=null;
  }
  function go(id,instant=false){
    const target=$(id==='home'?'#hero-plate':'#sec-'+id);
    target?.scrollIntoView({behavior:instant||reduced.matches||cfg.reduced?'instant':'smooth'});
  }
  function navigate(id){
    const stopping=tourTimer && id==='tour';
    cancelTour();
    if(stopping)return;
    if(!$('#hero-plate')) refresh();
    if(isCompactSheet())$('#tune-close').click();
    if(id!=='tour')return go(id,id==='home');
    memory.visited.clear();
    const sequence=['home','profile','work','stack','contact','home'];
    $('#tour').textContent='■ Stop journey';
    function next(){
      const dest=sequence.shift();
      go(dest,sequence.length===5);
      if(sequence.length===5)guide?.preview('greet');
      if(sequence.length)tourTimer=setTimeout(next,4800);
      else cancelTour();
    }
    next();
  }
  for(const type of ['wheel','touchstart','keydown','pointerdown']){
    window.addEventListener(type,e=>{if(tourTimer && e.target.id!=='tour')cancelTour();},{passive:true});
  }
  function syncIconMotion(){
    const still=!options.motion || cfg.reduced || mode==='curved';
    for(const node of document.querySelectorAll('.interest-board, .contact-box')){
      node.toggleAttribute('data-still',still);
    }
  }
  const {cfg,setStyle,reset:resetCharacter}=makeControls({
    activate, goto:navigate,
    preview(action){if(isCompactSheet())$('#tune-close').click();guide?.preview(action);},
    update(k){
      if(k==='reduced')syncIconMotion();
      guide?.update(k);
    },
    checkpoint(){
      if(mode==='curved' && !isPhoneScreenGuard()) $('[data-seg="screenMode"] [data-val="flat"]').click();
      options.scene=options.scene==='mobius'&&!options.original&&!cp1?'companion':'mobius';
      change();
    }
  });
  studio = createElementsStudio({
    onActivateRacer() {
      setStyle('racer');
      activate();
    },
    isRacerActive() {
      return !cp1 && !options.original && mode === 'flat' && options.scene === 'companion' && cfg.style === 'racer';
    },
    onCharMove() {
      guide?.update('style');
    },
    onChanged() { guide?.update('layout'); },
  });
  const compBtn = buttons.find((b) => b.dataset.scene === 'companion');
  function paintCompanionThumb() {
    if (!compBtn) return;
    const icon = compBtn.querySelector('canvas');
    icon.width = icon.height = 64;
    const st = getComputedStyle(document.documentElement);
    const bg = st.getPropertyValue('--crt-bg').trim() || '#06110A';
    const dim = st.getPropertyValue('--crt-dim').trim() || '#58C478';
    const bright = st.getPropertyValue('--crt-bright').trim() || '#7CFFA0';
    const accent = st.getPropertyValue('--crt-accent').trim() || '#C2FFD2';
    drawBuddy(icon, 'racer', 'wave', 0, [0, 0], 1, [bg, `color-mix(in srgb,${bright} 22%,${bg})`, dim, bright, accent]);
  }
  function paintAllThumbs() {
    paintCompanionThumb();
    for (const btn of buttons) {
      if (btn.dataset.scene !== 'companion') {
        sketch(btn.querySelector('canvas'), btn.dataset.scene, true);
      }
    }
    sketch($('#show-contact canvas'), 'globe', true);
  }
  for (const btn of buttons) {
    btn.onclick = () => { options.scene = btn.dataset.scene; change(); };
  }
  const palKey = () => {
    const st = getComputedStyle(document.documentElement);
    return ['--crt-bg', '--crt-dim', '--crt-bright', '--crt-accent'].map((p) => st.getPropertyValue(p).trim()).join('|');
  };
  // These seven animated previews are only useful inside the Opening tab.
  if ($('#app-stage').dataset.tuner) {
    let lastThumbPal;
    const updateThumbs = () => {
      if (!panel.getClientRects().length) return;
      const k = palKey();
      if (k !== lastThumbPal) { lastThumbPal = k; paintAllThumbs(); }
    };
    new ResizeObserver(updateThumbs).observe(panel);
    new MutationObserver(updateThumbs).observe(document.documentElement,
      { attributes: true, attributeFilter: ['style'] });
  }
  $('#show-contact').onclick = () => {
    if (!$('.contact-globe')) change();
    if (isCompactSheet()) $('#tune-close').click();
    $('.contact-globe').scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
  };
  function save() {
    try { localStorage.setItem(key, JSON.stringify({...options,contentVersion:1})); } catch {}
  }
  function change() {
    options.original = false;
    save();
    refresh();
  }
  before.onclick = () => {
    options.original = !options.original;
    save();
    refresh();
  };
  line.oninput = () => { options.line = line.value; change(); };
  pick.onchange = () => {
    options.line = lines[pick.value] ?? '';
    const custom = pick.value === 'custom';
    change();
    if (custom) { pick.value = 'custom'; line.focus(); }
  };
  checks.forEach(el => el.onchange = () => { options[el.dataset.lookKey] = el.checked; change(); });
  boot.oninput = () => {
    options.seconds = Number(boot.value);
    if (options.original || cp1) change();
    else { save(); sync(); }
  };
  $('#opening-replay').onclick = () => {
    refresh();
    $('#btn-replay-power').click();
  };
  for (const tab of tabs.querySelectorAll('button')) tab.addEventListener('click',()=>$('#tune-body').scrollTop=0);
  function sync() {
    const plain = options.original || cp1;
    $('#compare-cp3').textContent=!plain && options.scene==='mobius'?'→ Companion':'↩ CP3';
    if(plain || options.scene!=='companion' || mode==='curved')$('#buddy-readout').textContent='Choose a character to return to the companion layout.';
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(!plain && b.dataset.scene===options.scene)));
    before.setAttribute('aria-pressed',String(!cp1 && options.original));
    before.lastChild.textContent = options.original && !cp1 ? 'My preview' : 'CP2 original';
    $('#art-hint').textContent = cp1 ? 'CP1 active. Pick a visual to return to Creative v2.' : options.original ?
      'Original opening · 0.42s. Choose My preview to restore your changes.' : scenes.find(([id])=>id===options.scene)[2];
    checks.forEach(el => el.checked = options[el.dataset.lookKey]);
    if (line.value !== options.line) line.value = options.line;
    pick.value = lines.includes(options.line) ? String(lines.indexOf(options.line)) : 'custom';
    boot.value = options.seconds;
    $('#boot-duration').textContent = options.seconds.toFixed(1)+' s';
    power.style.setProperty('--duration-power',plain ? '420ms' : options.seconds+'s');
    power.classList.toggle('warm-up', !plain);
  }
  function mount(checkpoint,replay=false) {
    dispose?.();
    guide=dispose=null;
    cp1 = checkpoint==='cp1';
    mode=isPhoneScreenGuard()?'flat':$('#app-stage').dataset.screenMode;
    sync();
    syncIconMotion();
    if(replay){memory.visited.clear();memory.departed=memory.pending=false;}
    const active=options.scene==='companion'&&!cp1&&!options.original&&mode==='flat';
    function startGuide(){
      guide=mountCompanion(cfg,options.motion,replay?options.seconds:0,memory,studio);
    }
    const hero = $('#hero-plate');
    if (!hero) {
      if(active){startGuide();dispose=()=>guide.destroy();}
      studio?.mount(false);
      return;
    }
    $('.contact-globe')?.remove();
    hero.querySelectorAll('[data-extra]').forEach(el=>el.remove());
    delete hero.dataset.look;
    const portrait = $('#portrait-canvas');
    portrait.style.display = '';
    $('#btn-scroll-cue').hidden = false;
    const allowStudio = !cp1 && !options.original && mode !== 'curved';
    $('#app-stage').dataset.cp2Plain = options.original ? 'true' : 'false';
    if (!allowStudio) {
      studio?.mount(false);
      return;
    }
    hero.dataset.look = options.scene;
    const col = hero.querySelector('.hero-name-col');
    function add(where, tag, cls, text='') {
      const el = document.createElement(tag);
      el.className = cls;
      el.dataset.extra = '';
      if (cls === 'opening-role' || cls === 'opening-line') el.dataset.type = 'copy';
      el.textContent = text;
      where.append(el);
      return el;
    }
    if (options.role) {
      add(col,'div','opening-role',PROFILE.role);
      const focus=add(col,'div','opening-focus');
      const [first,...others]=PROFILE.focus.split(' · ');
      const lead=document.createElement('span');
      lead.dataset.type='copy';
      lead.textContent=first;
      focus.append(lead);
      if (others.length) {
        const rest=document.createElement('span');
        rest.className='focus-rest';
        const words=document.createElement('span');
        words.dataset.type='copy';
        words.textContent=others.join(' · ');
        rest.append(words);
        focus.append(' ',rest);
      }
    }
    if (options.line) add(col,'div','opening-line',options.line===PROFILE.tagline
      ? options.line.replace('. Stubborn','.\nStubborn') : options.line);
    let timer;
    if (options.clock) {
      const bar = add(hero,'div','opening-bar','AS / 01');
      const clock = add(bar,'span','');
      const fmt = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
      const tick = () => clock.textContent = 'Kerala, IN · '+fmt.format(Date.now())+' IST';
      tick();
      timer = setInterval(tick,10000);
    }
    if (options.chapters) {
      $('#btn-scroll-cue').hidden = true;
      const nav = add(hero,'nav','opening-nav');
      nav.setAttribute('aria-label','Chapters');
      ['Profile','Work','Stack','Contact'].forEach((name,i)=>{
        const item = add(nav,'button','',name);
        item.dataset.num = '0'+(i+1);
        item.onclick = () => $('#sec-'+name.toLowerCase()).scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
      });
    }
    let stop;
    if(active){
      add(col,'div','buddy-slot');
      startGuide();
    }else{
      const ribbon = options.scene==='mobius';
      if (!ribbon) portrait.style.display = 'none';
      const art = add(ribbon ? col : portrait.parentElement,'button','opening-art');
      art.setAttribute('aria-label',$('#art-hint').textContent);
      art.setAttribute('aria-pressed','false');
      const canvas = add(art,'canvas','');
      canvas.width = ribbon ? 720 : 500;
      canvas.height = ribbon ? 390 : 610;
      stop = sketch(canvas,options.scene,false,options.motion);
    }
    const globe = add($('.contact-box'),'button','contact-globe');
    $('.contact-foot').before(globe);
    globe.setAttribute('aria-label','Kerala, India. Drag the globe to rotate or tap to center Kerala.');
    globe.setAttribute('aria-pressed','false');
    const earth = add(globe,'canvas','');
    earth.width = 480;
    earth.height = 584;
    const stopGlobe = sketch(earth,'globe',false,options.motion);
    dispose = () => { clearInterval(timer); guide?.destroy(); stop?.(); stopGlobe(); };
    studio?.mount(true, options.motion);
  }
  return {
    mount, settings:()=>({...options,character:{...cfg},layout:studio?.settings()}),
    reset() { options = {...defaults}; resetCharacter(); studio?.reset(); save(); },
  };
}
