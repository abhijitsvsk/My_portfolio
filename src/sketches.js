// Original miniature phosphor drawings. The tuner and the screen share each drawing.
const {sin, cos, PI, abs} = Math;
const tau = 2*PI;
const noise = i => (sin(473.4*i+17)*5231 % 1 + 1) % 1;

export function sketch(canvas, scene, thumb, motion=true) {
  const ctx = canvas.getContext('2d');
  const button = canvas.parentElement;
  const ribbon = scene==='mobius';
  const w = ribbon ? 288 : 240, h = ribbon ? 156 : 292;
  const fit = Math.min(canvas.width/w,canvas.height/h);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let t=0, x=.48, y=.45, angle=0, pressed=false, start, moved=false;
  let ink, dark;
  function line(points, alpha=1, width=1) {
    ctx.globalAlpha=alpha;
    ctx.lineWidth=width;
    ctx.beginPath();
    for (const [i,p] of points.entries()) {
      if (i===0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    }
    ctx.stroke();
  }
  function circle(a,b,r,opacity=1,solid=false) {
    ctx.globalAlpha=opacity;
    ctx.beginPath();
    ctx.arc(a,b,r,0,tau);
    if (solid) ctx.fill();
    else {ctx.lineWidth=1;ctx.stroke();}
  }
  function rect(a,b,c,d,opacity=1,fill=ink) {
    ctx.globalAlpha=opacity;
    ctx.fillStyle=fill;
    ctx.fillRect(a,b,c,d);
    ctx.fillStyle=ink;
  }
  function label(text,a,b,size=12,alpha=1) {
    ctx.globalAlpha=alpha;
    ctx.font=`500 ${size}px "IBM Plex Mono",monospace`;
    ctx.textAlign='center';
    ctx.fillText(text,a,b);
  }
  function mobius() {
    // A single half-turn joins opposite edges at the seam. Draw back to front
    // so the front of the band obscures the far side as it turns.
    const spin=angle+.52*t-.65, tilt=.33+.055*sin(spin);
    function point(u,v) {
      const r=101+v*cos(u/2), z=v*sin(u/2);
      const a=u+spin;
      return [144+r*cos(a),78+r*sin(a)*sin(tilt)-z*cos(tilt)];
    }
    const steps=144, step=tau/steps;
    const strips=Array.from({length:steps},(_,i)=>i);
    const depth=i=>sin((i+.5)*step+spin);
    strips.sort((a,b)=>depth(a)-depth(b));
    for(const i of strips) {
      const u=i*step, light=.74+.26*depth(i);
      const a=point(u,-34), b=point(u,34);
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineTo(...point(u+step,34));
      ctx.lineTo(...point(u+step,-34));
      ctx.closePath();
      ctx.globalAlpha=1;
      ctx.fillStyle=dark;
      ctx.fill();
      ctx.fillStyle=ink;
      ctx.globalAlpha=.09*light;
      ctx.fill();
      if(i%3===0) line([a,b],.56*light,1);
      for(let j=-4;j<=4;j++) {
        const edge=abs(j)===4;
        const v=j*8.5;
        line([point(u,v),point(u+step,v)],light*(edge?1:.66),edge?1.9:1);
      }
    }
  }
  function globe() {
    const spin=angle+(pressed?0:sin(.32*t)*.68);
    const project=(a,b)=>[120+99*sin(a+spin)*cos(b),136-99*sin(b)];
    for (let i=0;i<28;i++) {
      const a=i*tau/28;
      line(Array.from({length:51},(_,j)=>project(a,(j/50-.5)*PI)),cos(a+spin)>0?.54:.1);
    }
    for(let i=-8;i<=8;i++) {
      const b=i*PI/18;
      line([[120-99*cos(b),136+99*sin(b)],[120+99*cos(b),136+99*sin(b)]],.46);
    }
    circle(120,136,100);
    // Approximate coastlines in degrees relative to the west coast of India.
    const coast=[[34,29],[45,12],[57,17],[60,25],[67,24],[72,19],[76,9],[78,8],[81,16],[88,22],[93,20],[99,10],[104,2],[100,14],[110,11],[107,22],[120,30],[126,39],[143,51],[165,62],[147,70],[82,74],[41,68],[20,60],[10,45],[25,38],[34,29]];
    const africa=[[-15,32],[8,37],[32,31],[43,12],[51,11],[40,-7],[35,-23],[20,-35],[14,-22],[10,2],[-12,6],[-15,32]];
    for (const outline of [coast,africa]) {
      for (let k=1;k<outline.length;k++) {
        const [a,b]=outline[k-1], [c,d]=outline[k];
        for(let j=0;j<20;j++) {
          const lon=(a+(c-a)*j/20-76)*PI/180;
          if(cos(lon+spin)>0) rect(...project(lon,(b+(d-b)*j/20)*PI/180),1.8,1.8,.95);
        }
      }
    }
    if(cos(spin)>0) {
      const p=project(0,.175);
      circle(...p,4,1,true);
      circle(...p,9+2*sin(t*3),.8);
      line([p,[177,29],[223,29]],.9);
      label('KERALA',194,22,16);
    }
    label('10° N   /   76° E',120,267,16);
  }
  function knot() {
    const spin=angle+.32*t;
    function point(a,b) {
      const r=64+22*cos(3*a)+14*cos(b);
      const u=r*cos((pressed?4:2)*a), v=r*sin((pressed?4:2)*a);
      const z=42*sin(a*3)+14*sin(b);
      return [120+u*cos(spin)-z*sin(spin),135+v*.84+(z*cos(spin)+u*sin(spin))*.46];
    }
    for(let i=0;i<12;i++) line(Array.from({length:241},(_,j)=>point(j*tau/240,i*tau/12)),.55);
    for(let i=0;i<102;i++) line(Array.from({length:17},(_,j)=>point(i*tau/102,j*tau/16)),.55);
    label(pressed?'TORUS   /   4,3':'TREFOIL   /   2,3',120,271,13);
  }
  function radar() {
    const a=pressed?Math.atan2(292*y-136,240*x-120):t*.8;
    for(let r=25;r<=100;r+=25) circle(120,136,r,.5);
    for(let i=0;i<60;i++) {
      const u=tau*i/60;
      line([101,i%5?104:110].map(r=>[120+r*cos(u),136+r*sin(u)]),.7);
    }
    line([[15,136],[225,136]],.4);
    line([[120,31],[120,241]],.4);
    for(let i=0;i<60;i++) line([[120,136],[120+100*cos(a-i*.014),136+100*sin(a-i*.014)]],i?(60-i)/200:1,1.6);
    for(const [u,v,id] of [[72,110,'01'],[174,97,'02'],[106,201,'03']]) {
      circle(u,v,3,1,true); circle(u,v,7+sin(t*4),.65);
      label(id,u+15,v-8,11);
    }
    label(pressed?'TARGET LOCK':'SWEEP   /   03',120,271,13);
  }
  function kerala() {
    rect(0,0,240,292,.045);
    for(let i=0;i<60;i++) rect(noise(i)*240,noise(i+93)*120,1.4,1.4,.5);
    for(let j=-42;j<42;j+=2) {
      const r=Math.sqrt(42*42-j*j);
      rect(150-r,123+j,r*2,j>9?1:2,pressed?.27:.92);
    }
    for(let k=0;k<3;k++) for(let i=0;i<240;i+=2) {
      const top=142+16*k+Math.floor(8*sin(i*.052+k)+11*cos(i*.031+2*k)+4*noise(i));
      rect(i,top,2,191-top,1,dark);
      rect(i,top,2,191-top,.36-.12*k);
    }
    for(let j=0;j<310;j++) {
      const v=noise(j+8)*98;
      const u=(noise(j)*240+3*sin(t+j)+240)%240;
      rect(u,191+v,2+noise(j+28)*13,1.4,abs(u-146)<v*.36+8?.78:.22);
    }
    function palm(a,b,scale) {
      ctx.save();ctx.translate(a,b);ctx.scale(scale,scale);
      for(let i=0;i<126;i+=2) rect(.0017*i*i,-i,8-i*.027,3,1,dark);
      for(let dir of [-1,1]) for(let k=0;k<4;k++) for(let i=0;i<54;i+=2) {
        const u=29+dir*i*(1-.09*k),v=-124-i*(1.42-.58*k)+i*i*.021+sin(t+i*.05)*i*.045;
        rect(u,v,3,5+i%4+sin(i*.06)*9,1,dark);
        rect(u,v,2,1.3,.42);
      }
      ctx.restore();
    }
    for(let i=0;i<100;i+=2) rect(i,196+i*.18,2,96,1,dark);
    palm(19,208,1);palm(57,211,.67);
    for(let i=0;i<125;i+=2) rect(i,210+i*.5+3*sin(i),2,84,1,dark);
    const boat=156+9*sin(t*.38);
    for(let i=-33;i<34;i++) rect(boat+i,213-.007*i*i,1.2,6-abs(i)*.12,1,dark);
    rect(boat-1,189,2,24,1,dark);
    for(let i=0;i<22;i++) rect(boat+2,190+i,i*.75,1,.84);
    if(pressed) for(let i=0;i<110;i++) {
      const u=240*noise(i),v=(noise(i+8)*292+t*180)%292;
      line([[u,v],[u-4,v+11]],.45);
    }
    label(pressed?'MONSOON':'KERALA',53,270,12);
  }
  function policy() {
    const wait = !pressed;
    label('RECOVERAI  /  DEMO',120,30,14);
    label('AI suggests a retry',120,74,16);
    line([[24,97],[216,97]],.42);
    label('Time since failure',120,125,14,.82);
    label(wait?'05 s':'16 s',120,171,36);
    rect(22,189,196,4,.2);rect(22,189,wait?62:196,4,.98);
    label('15 s minimum',120,218,13,.85);
    rect(15,238,210,38,.14);
    label(wait?'WAIT  /  +11s →':'ALLOW  /  RESET ↺',120,262,16);
  }
  const drawScene = {mobius,globe,knot,radar,kerala,policy}[scene];
  function paint() {
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ink=thumb?(getComputedStyle(document.documentElement).getPropertyValue('--crt-bright').trim()||'#9cfbb3'):getComputedStyle(button).color;
    dark=thumb?(getComputedStyle(document.documentElement).getPropertyValue('--crt-bg').trim()||'#08150e'):getComputedStyle(button).getPropertyValue('--crt-bg').trim();
    ctx.strokeStyle=ctx.fillStyle=ink;
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(fit,fit);
    ctx.translate(-w/2,-h/2);
    drawScene();
  }
  paint();
  if(thumb) return;
  let frame,last=0,visible=false;
  function tick(now) {
    if(now-last>=42) {
      t+=Math.min(90,now-last)/1000;
      last=now;
      paint();
    }
    frame=requestAnimationFrame(tick);
  }
  function play() {
    cancelAnimationFrame(frame);
    if(visible && motion && !reduced.matches && scene!=='policy' && !(ribbon && pressed)) frame=requestAnimationFrame(tick);
    else paint();
  }
  const observer = new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;play();});
  observer.observe(button);
  const palette=new MutationObserver(()=>{if(visible) paint();});
  palette.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  reduced.addEventListener('change',play);
  function position(e) {
    const r=button.getBoundingClientRect();
    x=(e.clientX-r.x)/r.width;
    y=(e.clientY-r.y)/r.height;
  }
  button.onpointerdown=e=>{
    position(e);
    moved=false;
    start={x,angle};
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove=e=>{
    if(!start && !(scene==='radar' && !pressed))return;
    position(e);
    if(start && ['mobius','knot','globe'].includes(scene) && abs(x-start.x)>.02) {
      moved=true;
      angle=start.angle+(x-start.x)*tau;
    }
    paint();
  };
  button.onlostpointercapture=()=>{start=null;};
  button.onclick=e=>{
    if(moved && e.detail) return;
    pressed=!pressed;
    if(scene==='globe') angle=0;
    button.setAttribute('aria-pressed',String(pressed));
    paint();
    if(ribbon) play();
  };
  return ()=>{
    observer.disconnect();
    palette.disconnect();
    reduced.removeEventListener('change',play);
    cancelAnimationFrame(frame);
  };
}
