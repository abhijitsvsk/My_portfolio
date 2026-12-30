import {drawBuddy} from './companion-art.js';
import {clamp,measure} from './companion-layout.js';

const $=s=>document.querySelector(s);
const clock=()=>performance.now()/1000;

export function mountCompanion(cfg, allowMotion, power, memory, studio) {
  const view=$('#crt-viewport'),clip=$('#crt-clip'),hero=$('#hero-plate');
  const buddy=document.createElement('button'), bubble=document.createElement('button');
  buddy.id='companion';
  buddy.type=bubble.type='button';
  buddy.setAttribute('aria-label','Say hi to the racing companion');
  buddy.innerHTML='<canvas width="64" height="64" aria-hidden="true"></canvas>';
  const canvas=buddy.firstChild;
  bubble.id='companion-speech';
  bubble.hidden=true;
  bubble.innerHTML='<span></span><span aria-hidden="true"></span>';
  const [reserve,words]=bubble.children;
  clip.append(buddy,bubble);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const still=()=>cfg.reduced||reduced.matches||!allowMotion;
  const listeners=new AbortController();
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:listeners.signal,passive:true});

  let board,goal,current,dirty=true,frame=null,stopped=false,previous=0,travelStart=0,from;
  let seenKey='',lastScroll=-100,oldScroll=view.scrollTop,forward=1;
  let activeAt=clock(),lastPaint=0,reply=null,script=null,seenIdle=-1,leisure='coffee';
  let presses=0,lastTap=0,gaze=[0,0],lastPose,colors,initial=true,returning=false,justDragged=false;
  let triggerScrollY=view.scrollTop,lastAppearanceSig='',settling=false;
  const readout=$('#buddy-readout');

  function needsLoop(){
    if(stopped||document.hidden)return false;
    if(dirty||from||dragging||settling)return true;
    if(reply&&!bubble.hidden)return true;
    if(script)return true;
    if(still())return false;
    return true;
  }
  function kick(){
    if(stopped||document.hidden||frame)return;
    frame=requestAnimationFrame(tick);
  }
  function invalidate(){dirty=true;kick();}
  function silence(){
    bubble.hidden=true;
    reply=null;
    dirty=true;
    kick();
  }

  function smartHold(text){
    const len=(text||'').length;
    return clamp(2.2+len*0.07,2.8,Math.max(3.2,cfg.duration));
  }

  // On narrow glass, keep the full message but present it in short phrases.
  function say(text,now=clock(),customHold=null){
    if(!text)return;
    const limit=view.clientWidth<520?48:96;
    const full=text;
    if(text.length>limit){
      const space=text.lastIndexOf(' ',limit);
      const cut=space>limit/2?space:limit;
      text=text.slice(0,cut);
      if(/[\uD800-\uDBFF]$/.test(text))text=text.slice(0,-1);
    }
    reserve.textContent=text;
    words.textContent=still()?text:'';
    bubble.hidden=false;
    bubble.style.visibility='hidden';
    bubble.setAttribute('aria-label',text+' • Dismiss');
    const typeSec=still()?0:text.length/Math.max(12,cfg.type||42);
    const hold=customHold??smartHold(text);
    reply={text,now,end:now+typeSec+hold,key:seenKey,rest:full.slice(text.length).trimStart()};
    triggerScrollY=view.scrollTop;
    dimensions=null;
    dirty=true;
    kick();
  }

  function act(pose,text='',duration=2.4,fromHover=false){
    activeAt=clock();
    script={pose,end:activeAt+duration,fromHover};
    if(text)say(text,activeAt,Math.min(duration,smartHold(text)));
    dirty=true;
    kick();
  }

  function greet(wait=0){
    oldScroll=view.scrollTop;
    const start=clock()+Math.min(0.45,Math.max(0,wait*0.32));
    // Start typing immediately as the beam opens with a quick double-take hop!
    script={pose:'greet',start,end:start+4.0};
    activeAt=start;
    if(still()){
      say(cfg.greeting,clock());
      script.pose='wave';
    } else {
      say(cfg.greeting,start,Math.max(4.8,smartHold(cfg.greeting)));
    }
    dirty=true;
    kick();
  }

  function appearance(){
    const style=getComputedStyle(document.documentElement);
    const bg=style.getPropertyValue('--crt-bg').trim()||'#06110A';
    const dim=style.getPropertyValue('--crt-dim').trim()||'#58C478';
    const bright=style.getPropertyValue('--crt-bright').trim()||'#7CFFA0';
    const accent=style.getPropertyValue('--crt-accent').trim()||'#C2FFD2';
    const pin=studio?.getCharPos?.();
    const pinned=Boolean(pin?.pinned);
    const sig=[bg,dim,bright,accent,cfg.style,cfg.eyes,cfg.pixels,cfg.brightness,cfg.glow,cfg.interact,cfg.bubble,cfg.large,cfg.small,cfg.shrink,cfg.offset,cfg.gap,cfg.portrait,cfg.spacing,cfg.route,cfg.profileSide,cfg.workSide,cfg.stackSide,cfg.contactSide,pinned,pin?.editMode,pin?.xPct,pin?.yPct,still()].join('|');
    if(sig===lastAppearanceSig)return;
    lastAppearanceSig=sig;
    // 5-stop base passed to drawBuddy; elements-art.js derives a rich 6-stop form ramp directly from bg->bright->accent.
    colors=[bg,'color-mix(in srgb,'+bright+' 22%,'+bg+')',dim,bright,accent];
    const px=cfg.style==='racer'?64:48;
    if(canvas.width!==px){canvas.width=canvas.height=px;}
    buddy.dataset.styleId=cfg.style;
    buddy.setAttribute('aria-label',cfg.style==='racer'?'Say hi to the racing companion':'Say hi to the pixel companion');
    buddy.style.filter='brightness('+cfg.brightness+'%) drop-shadow(0 0 '+cfg.glow+'px '+bright+'55)';
    buddy.disabled=!cfg.interact&&!pin?.editMode;
    buddy.setAttribute('aria-label',pin?.editMode?'Move character by dragging': 'Say hi to the pixel companion');
    if(still()){from=null;buddy.getAnimations().forEach(a=>a.cancel());}
    bubble.dataset.skin=cfg.bubble;
    if(hero){
      for(const k of ['large','gap','portrait','spacing'])hero.style.setProperty('--buddy-'+k,String(cfg[k])+(k==='portrait'||k==='gap'?'cqw':'px'));
      hero.dataset.charPinned=pinned?'true':'false';
    }
    invalidate();
    lastPose=null;
    dimensions=null;
  }

  function sectionKey(){
    if(!board) return 'home';
    if(board.place==='detail') return 'detail:'+(location.hash||'#project');
    return board.place;
  }

  function sectionPose(place){
    if(place==='profile') return 'salute';
    if(place==='work') return 'board';
    if(place==='stack') return 'wrench';
    if(place==='contact') return 'radio';
    if(place==='detail') return 'inspect';
    return 'wave';
  }

  // Measure the complete message once, so typing cannot change the chosen spot.
  let dimensions=null, dimensionsKey='',dragging=false,arrival=0;
  function speechSizes(){
    const key=[reply.text,board.w,board.h,getComputedStyle(bubble).font].join('|');
    if(key===dimensionsKey && dimensions)return dimensions;
    dimensionsKey=key;
    dimensions=[];
    for(const mw of new Set([Math.min(252,board.w-40),214,174,132,110,Math.min(370,board.w-52)])){
      bubble.style.maxWidth=mw+'px';
      const box=bubble.getBoundingClientRect();
      const bw=Math.ceil(box.width),bh=Math.ceil(box.height);
      if(bw && !dimensions.some(d=>d.bw===bw && d.bh===bh))dimensions.push({bw,bh});
    }
    return dimensions;
  }

  function enter(place,key,now){
    const first=initial;
    initial=false;
    seenKey=key;
    activeAt=arrival=now;
    seenIdle=-1;
    script=null;
    silence();
    const home=place==='home';
    const back=home&&memory.departed;
    if(back)memory.departed=false;
    const visit=back?'return':key;
    if(cfg.talk==='quiet'||(cfg.talk==='once'&&memory.visited.has(visit)))return;
    if(home){
      if(back)act('wave',returning?'Back for another round?':"Oh, you're back!",3.6);
      else if(first&&view.scrollTop<2)greet(power);
      else return;
    }else say(cfg[place],now);
    if(reply)reply.visit=visit;
  }

  function move(now){
    const pin=studio?.getCharPos?.();
    board=measure(view,cfg,pin);
    const {place}=board, key=sectionKey();
    buddy.dataset.place=place;
    if(initial||seenKey!==key)enter(place,key,now);
    if(view.scrollTop<=1||now-lastScroll>.35)returning=false;
    if(pin?.pinned)buddy.dataset.pinned='true';
    else delete buddy.dataset.pinned;

    const solo=board.position([],current);
    const pair=reply&&!bubble.hidden?board.position(speechSizes(),current):null;
    // During travel don't chase distant speech slots. Re-evaluate on settling.
    const defer=pair&&solo&&now-lastScroll<.16&&Math.hypot(pair.x-solo.x,pair.y-solo.y)>105;
    const next=(!defer&&pair)||solo;
    dirty=false;
    if(!next){
      buddy.hidden=true;
      delete buddy.dataset.parked;
      bubble.style.visibility='hidden';
      current=goal=from=null;
      return;
    }
    buddy.hidden=false;
    if(next.parked)buddy.dataset.parked='true';
    else delete buddy.dataset.parked;
    const changed=!goal||goal.x!==next.x||goal.y!==next.y||goal.s!==next.s;
    goal=next;
    if(changed){
      const distance=current?Math.hypot(current.x-next.x,current.y-next.y):0;
      const safe=current&&board.free(current.x,current.y,next.s,next.s);
      from=!still()&&!next.parked&&distance>1&&safe?current:null;
      travelStart=now-.016;
      if(!from&&distance>75&&!still())appear();
    }
    if(!from)current=goal;
    if(readout){
      const label=(pin?.pinned?'Pin '+pin.xPct+'%, '+pin.yPct+'%':'Auto')+' · '+goal.s+' px on screen';
      if(readout.textContent!==label)readout.textContent=label;
    }
    if(pair&&!defer&&!next.parked){
      bubble.dataset.tail=pair.tail;
      bubble.style.maxWidth=pair.bw+'px';
      bubble.style.transform='translate('+pair.bx+'px,'+pair.by+'px)';
      const tip=clamp(pair.x+pair.s/2-pair.bx-4,8,Math.max(8,pair.bw-16));
      bubble.style.setProperty('--tail-x',tip+'px');
    } else if(next.parked) {
      bubble.style.visibility='hidden';
    }
  }
  function appear(){
    // Disjoint gaps can have a clickable target between them. Fade in at the
    // destination rather than animating through the control.
    buddy.getAnimations().forEach(a=>a.cancel());
    buddy.animate([{opacity:.12},{opacity:1}],{duration:150,easing:'ease-out'});
  }
  function advance(now){
    if(!goal||buddy.hidden||dragging)return;
    if(from){
      const t=clamp((now-travelStart)*cfg.speed/25,0,1);
      const f=1-(1-t)**3;
      const x=from.x+(goal.x-from.x)*f,y=from.y+(goal.y-from.y)*f,s=goal.s;
      if(t>=1||!board.free(x,y,s,s)||Math.hypot(goal.x-x,goal.y-y)<.6){
        if(t<1&&Math.hypot(goal.x-x,goal.y-y)>75)appear();
        from=null;current=goal;
      }else current={x,y,s};
    }
    const {x,y,s}=current;
    buddy.style.width=buddy.style.height=s+'px';
    buddy.style.transform='translate('+x+'px,'+y+'px)';
    if(reply){
      const show=goal.tail&&!from&&words.textContent.length;
      bubble.style.visibility=show?'visible':'hidden';
      if(show&&!reply.shown){
        reply.shown=true;
        if(reply.visit)memory.visited.add(reply.visit);
      }
    }
  }

  function idle(now){
    const age=now-activeAt;
    if(cfg.sleep && age>60)return 'sleep';
    if(cfg.rest && age>cfg.idle && age>5){
      const period=Math.floor((age-cfg.idle)/12);
      if((age-cfg.idle)%12>4&&cfg.style==='racer')return 'idle';
      if(period!==seenIdle){
        const enabled=['coffee','game','film','book','code'].filter(k=>cfg[k]);
        if(cfg.pose)enabled.push('pose');
        const full=[...new Set([...enabled,sectionPose(board.place)])];
        const pool=full.length>1?full.filter(k=>k!==leisure):full;
        leisure=pool[Math.floor(Math.random()*pool.length)];
        seenIdle=period;
      }
      return leisure;
    }
    if(age>5 && cfg.style==='racer')return 'idle';
    return sectionPose(board.place);
  }

  function tick(ms){
    frame=null;
    if(stopped||document.hidden)return;
    const now=ms/1000;
    if(!dirty && !from && now-previous<.033){
      if(needsLoop())frame=requestAnimationFrame(tick);
      return;
    }
    previous=now;
    if(script && now>script.end)script=null;
    if(reply && now>reply.end){
      if(reply.rest&&reply.shown)say(reply.rest,now);
      else silence();
    }
    if(settling&&now-lastScroll>=.17){settling=false;dirty=true;returning=false;}
    if(dirty&&!dragging)move(now);
    if(board && !buddy.hidden && !dragging){
      const moving=now-lastScroll<.22;
      let pose=script?.pose||idle(now);
      if(pose==='greet'){
        const t=now-script.start;
        pose=t<0.42?'surprise':'wave';
      }else if(!still() && moving && !script){
        // Lively racing scroll choreography (ZERO pointing, ZERO plain walk!)
        pose=returning?'jump':forward>0?'dash':'brake';
      }

      if(reply && !bubble.hidden){
        const chars=Math.max(0,Math.floor((now-reply.now)*Math.max(12,cfg.type||42)));
        const label=still()?reply.text:reply.text.slice(0,chars);
        if(label!==words.textContent)words.textContent=label;
      }

      advance(now);
      // Face inward (left) when parked on the right half so props & helmet gaze toward content!
      const face=current && current.x>board.w*0.5?-1:1;
      if(now-lastPaint>.077 && (!still() || pose!==lastPose)){
        buddy.dataset.action=pose;
        const elapsed=now-arrival;
        const lift=still()||moving||elapsed>.4?0:Math.sin(Math.PI*elapsed/.4)*cfg.jump;
        drawBuddy(canvas,cfg.style,pose,still()?0:now,gaze,face,colors,cfg.eyes,cfg.pixels,lift);
        lastPaint=now;
        lastPose=pose;
      }
    }
    if(needsLoop())frame=requestAnimationFrame(tick);
  }

  function react(){
    if(!cfg.interact)return;
    if(justDragged){justDragged=false;return;}
    const now=clock();
    presses=now-lastTap<1.6?presses+1:1;
    lastTap=now;
    const [pose,text]=[
      ['wave','Hey!'],
      ['smile','What’s up?'],
      ['thumb','Still here?'],
      ['confused','Need something?'],
      ['stop','Okay, okay!']
    ][Math.min(presses-1,4)];
    act(pose,text,2.4);
  }

  function wake(){
    if(lastPose==='sleep')act('confused',cfg.talk==='quiet'?'':"I wasn’t sleeping.",2.4);
    activeAt=clock();
  }

  on(buddy,'click',react);
  on(bubble,'click',()=>silence());

  // Free drag-to-move when Edit Layout is ON
  buddy.addEventListener('pointerdown',(e)=>{
    if(!studio?.getCharPos?.().editMode||e.button!==0||!e.isPrimary) return;
    const cr=clip.getBoundingClientRect();
    const br=buddy.getBoundingClientRect();
    const sx=e.clientX, sy=e.clientY;
    const sl=br.left-cr.left, st=br.top-cr.top;
    let moved=false;
    buddy.setPointerCapture(e.pointerId);
    const onMove=(ev)=>{
      const dx=ev.clientX-sx, dy=ev.clientY-sy;
      if(!moved && Math.hypot(dx,dy)<5) return;
      moved=true;
      const w=br.width||64, h=br.height||64;
      const nx=clamp(sl+dx,0,Math.max(0,cr.width-w));
      const ny=clamp(st+dy,0,Math.max(0,cr.height-h));
      goal=current={x:Math.round(nx),y:Math.round(ny),s:Math.round(w)};
      from=null;
      buddy.style.transform='translate('+current.x+'px,'+current.y+'px)';
      buddy.dataset.pinned='true';
      dragging=true;
      bubble.style.visibility='hidden';
    };
    const onUp=(ev)=>{
      buddy.removeEventListener('pointermove',onMove);
      buddy.removeEventListener('pointerup',onUp);
      buddy.removeEventListener('pointercancel',onUp);
      if(moved){
        dragging=false;dirty=true;goal=null;
        if(ev.type==='pointercancel')return;
        justDragged=true;
        const cr2=clip.getBoundingClientRect();
        studio.setCharPos((current.x/Math.max(1,cr2.width))*100,(current.y/Math.max(1,cr2.height))*100);
        setTimeout(()=>{justDragged=false;},120);
      }
    };
    buddy.addEventListener('pointermove',onMove);
    buddy.addEventListener('pointerup',onUp);
    buddy.addEventListener('pointercancel',onUp);
  },{signal:listeners.signal});

  // Forward touch swipes started on non-editing character/bubble straight to page scroller
  let fingerY=null;
  on(clip,'touchstart',e=>{
    if(studio?.getCharPos?.().editMode && e.target.closest('#companion')){fingerY=null;return;}
    fingerY=e.touches.length===1 && e.target.closest('#companion,#companion-speech')
      ? e.touches[0].clientY : null;
  });
  on(clip,'touchmove',e=>{
    if(fingerY===null || e.touches.length!==1)return;
    const y=e.touches[0].clientY;
    view.scrollTop+=fingerY-y;
    fingerY=y;
  });

  on(view,'scroll',()=>{
    const top=view.scrollTop;
    if(oldScroll===top)return;
    forward=top>oldScroll?1:-1;
    oldScroll=top;
    if(forward>0)returning=false;
    settling=true;
    if(board&&board.place!=='home')memory.departed=true;
    lastScroll=activeAt=clock();
    // Immediately release greeting past 24px and any transient hover pose so dash/brake play right away!
    if((script?.pose==='greet' && Math.abs(top-triggerScrollY)>24) || script?.fromHover) script=null;
    // Keep section dialogue through the end of a long section, including Contact.
    if(reply?.key==='home' && top>view.clientHeight*.5)silence();
    dirty=true;
    kick();
  });

  on(clip,'pointermove',e=>{
    wake();
    if(!cfg.track || still() || !current)return;
    const r=buddy.getBoundingClientRect();
    gaze=[Math.sign(Math.round((e.clientX-r.left-r.width/2)/35)),Math.sign(Math.round((e.clientY-r.top-r.height/2)/45))];
    kick();
  });
  on(clip,'pointerdown',()=>{wake();kick();});
  on(buddy,'pointerenter',()=>{if(!script && cfg.interact && !reply)act('smile','',1.0,true);});
  // Card/globe/link hover updates pose cleanly (NO pointing, preserves active speech bubble!)
  on(view,'pointerover',e=>{
    if(!cfg.interact || script || e.pointerType==='touch')return;
    if(reply && clock()-activeAt<1.2)return;
    const card=e.target.closest('.project-card');
    if(card && !card.contains(e.relatedTarget))act('board','',1.2,true);
    if(e.target.closest('.contact-globe'))act('inspect','',1.2,true);
    const link=e.target.closest('.contact-link-row a');
    if(link)act(link.href.includes('github')?'wrench':'salute','',1.4,true);
  });
  on(view,'click',e=>{
    if(e.target.closest('#btn-top'))returning=true;
    if(!cfg.interact)return;
    if(e.target.closest('.contact-globe'))act('inspect','',1.4);
    const link=e.target.closest('.contact-link-row a');
    if(link)act(link.href.includes('github')?'wrench':'salute','',1.4);
  });
  on(view,'portfolioaction',({detail:{pose,text}})=>{
    if(cfg.interact && cfg[pose]!==false && (!script || script.fromHover || !text))act(pose,cfg.talk==='quiet'?'':text,3);
  });
  on(view,'emailcopied',()=>{
    if(cfg.interact)act('thumb',cfg.talk==='quiet'?'':'Copied!',2.7);
  });
  on(reduced,'change',()=>{lastPose=null;from=null;appearance();invalidate();});
  on(document,'visibilitychange',()=>{
    if(document.hidden){if(frame){cancelAnimationFrame(frame);frame=null;}}
    else{previous=0;lastPaint=0;dirty=true;kick();}
  });
  const resize=new ResizeObserver(invalidate);
  resize.observe(view);resize.observe($('#crt-content'));
  if(hero)resize.observe($('.hero-name-col'));
  const geometry=new MutationObserver(invalidate);
  geometry.observe($('#crt-content'),{attributes:true,subtree:true,attributeFilter:['style'],childList:true});
  const palette=new MutationObserver(appearance);
  palette.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  appearance();
  kick();

  return {
    update(k){
      if(k==='track' && !cfg.track) gaze=[0,0];
      if(['rest','sleep','idle','game','film','book','pose','code','coffee'].includes(k)) seenIdle=-1;
      appearance();
      if(k==='greeting'){cfg.greeting?greet():silence();}
      else if(k===board?.place){cfg[k]?say(cfg[k]):silence();}
      else if(k==='talk'){script=null;silence();}
      else if(k)invalidate();
    },
    preview(pose){if(pose==='greet')greet();else act(pose,'',4);},
    destroy(){
      stopped=true;listeners.abort();if(frame)cancelAnimationFrame(frame);frame=null;
      resize.disconnect();geometry.disconnect();palette.disconnect();
      buddy.remove();bubble.remove();
    }
  };
}
