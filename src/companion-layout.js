// All rectangles are local to the CRT glass. The preferred pin is never
// overwritten by a temporary collision, a font change or a viewport resize.
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const obstacles=[
  '.portrait-wrap','.hero-name-line','.opening-role','.opening-focus','[data-protect]','.opening-line','.opening-bar',
  '.opening-nav','button','a','.type-reserve','.section-meta','.project-card',
  '.contact-link-key','.contact-foot','.contact-email-row>.pixel-icon','.detail-meta-id','.proof-wrap','.proof-stage',
  '.detail-sub','.proof-actions','.detail-footer','.term-cursor','.studio-resize-grip',
  '.studio-widget','.project-card-meta','.proof-bar','.proof-caption'
].join(',');

export function measure(view,cfg,pin) {
  const origin=view.getBoundingClientRect(), w=view.clientWidth, h=view.clientHeight;
  const rect=r=>({x:r.left-origin.left,y:r.top-origin.top,r:r.right-origin.left,b:r.bottom-origin.top});
  const get=selector=>{
    const node=view.querySelector(selector);
    return node && rect(node.getBoundingClientRect());
  };
  const blocks=[];
  const range=document.createRange();
  for(const el of view.parentElement.querySelectorAll(obstacles)){
    if(el.id==='companion'||el.id==='companion-speech')continue;
    if(el.closest('.project-card') && !el.matches('.project-card,.studio-resize-grip'))continue;
    const text=el.classList.contains('type-reserve');
    if(text)range.selectNodeContents(el);
    for(const r of (text?range:el).getClientRects()){
      if(el.classList.contains('opening-nav') && r.width && r.height) {
        blocks.push({...rect(r),y:r.top-origin.top-6});
        continue;
      }
      if(r.width && r.height && r.bottom>origin.top && r.top<origin.bottom)blocks.push(rect(r));
    }
  }
  const free=(x,y,width,height)=>{
    if(x<2||y<3||x+width>w-2||y+height>h-3)return false;
    if((x<16||x+width>w-16)&&(y<16||y+height>h-16))return false;
    return !blocks.some(b=>x<b.r+2&&x+width>b.x-2&&y<b.b+2&&y+height>b.y-2);
  };
  // Use the final frame bounds, including during the four animated edge wipes.
  const header=get('.detail-topbar');
  if(header)blocks.push({...header,y:header.b-1});
  // Full-width horizontal divider rules (section headings, stack groups, achievement, archive rows)
  for(const el of view.querySelectorAll('.section-heading')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x,y:lr.b-2,r:lr.r,b:lr.b+2});
    }
  }
  for(const el of view.querySelectorAll('.stack-group')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x,y:lr.y-1,r:lr.r,b:lr.y+2});
    }
  }
  for(const el of view.querySelectorAll('.achievement')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x,y:lr.y-1,r:lr.r,b:lr.y+2},{x:lr.x,y:lr.b-2,r:lr.r,b:lr.b+2});
    }
  }
  for(const el of view.querySelectorAll('.archive details')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x,y:lr.b-2,r:lr.r,b:lr.b+2});
    }
  }
  // Dashed separator under email / COPY row inside Contact box
  for(const el of view.querySelectorAll('.contact-email-row')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x,y:lr.b-3,r:lr.r,b:lr.b+4});
    }
  }
  // Extra right clearance on detail title for trailing blinking "_" typing cursor
  for(const el of view.querySelectorAll('.detail-title')){
    const target=el.querySelector('.type-reserve')||el;
    range.selectNodeContents(target);
    for(const r of range.getClientRects()){
      if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
        const lr=rect(r);
        blocks.push({x:lr.x,y:lr.y,r:lr.r+18,b:lr.b});
      }
    }
  }
  // Extra horizontal breathing room around stack chips/items (e.g. Docker next to bubble)
  for(const el of view.querySelectorAll('.stack-items li')){
    const r=el.getBoundingClientRect();
    if(r.width&&r.height&&r.bottom>origin.top&&r.top<origin.bottom){
      const lr=rect(r);
      blocks.push({x:lr.x-4,y:lr.y-1,r:lr.r+8,b:lr.b+1});
    }
  }
  const contact=get('.contact-box');
  if(contact&&contact.b>0&&contact.y<h){
    const {x,y,r,b}=contact;
    blocks.push({x,y,r,b:y+2},{x,y:b-2,r,b},{x,y,r:x+2,b},{x:r-2,y,r,b});
  }
  const slot=get('.buddy-slot'), pinned=pin?.pinned, compact=w<520;
  const progress=slot?clamp(view.scrollTop/Math.max(1,h*cfg.shrink/100),0,1):1;
  const large=slot&&!pinned?Math.min(cfg.large,slot.b-slot.y,slot.r-slot.x)
    :compact?clamp(cfg.large*.74,48,86):cfg.large;
  const minFloor=compact?36:12;
  const small=Math.min(large,compact?clamp(cfg.small*.86,36,60):cfg.small);
  const size=Math.max(minFloor,Math.round(large+(small-large)*progress));
  let place=slot?'home':'detail',anchor=slot||get('.detail-topbar'),card=-1;
  if(slot){
    for(const id of ['profile','work','stack','contact']){
      const heading=get('#sec-'+id+' .section-heading');
      if(heading.y<h*.46||(id==='contact'&&view.scrollHeight-h-view.scrollTop<3)){
        place=id;anchor=heading;
      }
    }
    if(place==='work'){
      view.querySelectorAll('.project-card').forEach((el,i)=>{
        const r=rect(el.getBoundingClientRect());
        if(r.y<=h*.55 && r.b>0){card=i;if(anchor.y<0)anchor=r;}
      });
    }
  }
  const hero=place==='home' && slot.b>0;
  const side=cfg[place+'Side']||'auto';
  const right=side!=='auto'?side==='right':cfg.route!=='auto'?cfg.route==='right'
    :place==='work'?card!==1:!['stack','contact'].includes(place);
  const left=hero?slot.x+cfg.offset/100*Math.max(0,slot.r-slot.x-size):0;
  let x=hero?left+progress*(w-size-left-12):right?w-size-14:14;
  let y=hero?(slot.b+slot.y-size)/2:anchor.b-size;
  if(place==='detail')y=anchor.b+8;
  if(place==='contact')y=anchor.y-size-9;
  if(pinned){
    x=clamp(w*pin.xPct/100,8,w-size-12);
    y=clamp(h*pin.yPct/100,8,h-size-12);
  }
  // For each possible top edge, subtract the blocked horizontal intervals.
  // A message and its speaker must fit in the same empty rectangle.
  blocks.sort((a,b)=>a.x-b.x);
  function position(speech=[],last=null){
    let best=null;
    const preferTop=place==='home'&&pinned&&!compact;
    function fit(s,bw,bh,tail,dx,dy,width,height,penalty){
      if(width>w-4||height>h-6||(best&&penalty>=best.cost))return;
      const tx=x-dx,ty=y-dy;
      const ys=new Set([clamp(ty,6,h-height-6),16,h-height-16,5,h-height-5]);
      for(const b of blocks){ys.add(b.b+3);ys.add(b.y-height-3);}
      for(const top of ys){
        const d=penalty+Math.abs(top-ty);
        if(top<3||top+height>h-3||(best&&d>=best.cost))continue;
        const edge=top<16||top+height>h-16?16:s<18?2:6;
        let start=edge;
        function span(end){
          if(end-start<width)return;
          const left=clamp(tx,start,end-width);
          const ax=left+dx,ay=top+dy;
          const cost=d+Math.abs(left-tx)+ (last?Math.min(28,Math.hypot(last.x-ax,last.y-ay)*.24):0);
          if(best&&cost>=best.cost)return;
          const bx=tail==='left'?left+s+11:tail==='right'?left:clamp(ax+s/2-bw/2,left,left+width-bw);
          const by=tail==='top-right'?top+s+11:tail==='bottom-right'?top:top+(height-bh)/2;
          best={x:ax,y:ay,s,cost,bx,by,bw,bh,tail};
        }
        for(const b of blocks){
          if(top>=b.b+2||top+height<=b.y-2)continue;
          span(b.x-2);
          start=Math.max(start,b.r+2);
          if(start+width>w-edge)break;
        }
        span(w-edge);
      }
    }
    // Enforce readable minimum >=36px on compact phone screens (<520px) so the
    // racer never collapses into a tiny speck inside narrow card gutters.
    const sizes=compact
      ? new Set([size,Math.floor(size*.86),42,36])
      : new Set([size,Math.floor(size*.82),Math.floor(size*.65),36,28,22,18,16,14,12]);
    for(const s of sizes){
      if(s>size||s<minFloor)continue;
      // Use a smaller gutter sprite only if there is no readable alternative.
      const loss=(size-s)*(place==='home'?4:2.5)+Math.max(0,Math.min(32,size)-s)*(speech.length?28:5);
      if(!speech.length)fit(s,0,0,null,0,0,s,s,loss);
      for(const {bw,bh} of speech){
        const wide=bw+s+11,tall=Math.max(s,bh),dy=(tall-s)/2;
        const penalty=loss+Math.max(0,bh-54)*.28+Math.max(0,bh-bw*.58)*2;
        fit(s,bw,bh,'right',bw+11,dy,wide,tall,penalty+(preferTop?16:0));
        fit(s,bw,bh,'left',0,dy,wide,tall,penalty+(preferTop?16:0));
        for(const dx of [Math.max(0,bw-s),0]){
          const width=Math.max(s,bw),height=bh+11+s;
          fit(s,bw,bh,'bottom-right',dx,bh+11,width,height,penalty+(preferTop?0:8));
          fit(s,bw,bh,'top-right',dx,0,width,height,penalty+12);
        }
      }
      if(best?.cost<5)break;
    }
    if(!best && compact && !speech.length){
      // No clean >=36px gutter exists (e.g. tall card filling the phone glass):
      // park neatly at bottom-right at readable 36px, marked parked so companion.js fades gently.
      return {x:Math.max(6,w-36-10),y:Math.max(6,h-36-10),s:36,cost:9999,parked:true};
    }
    return best;
  }
  return {place,card,progress,free,position,w,h,size};
}
