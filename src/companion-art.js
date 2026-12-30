import {drawRacingDriver, applyCoarsePixels} from './elements-art.js';

// Hand-drawn sprites on a 48 × 48 / 64 × 64 grid. Racing driver (pit-stop, no car) is default.
export const suits = {racer:'Racer',classic:'Pixel',hood:'Hoodie',scout:'Scout'};
export const activities = {
  wave:'Flag Wave',dash:'Aero Dash',brake:'Air Brake',salute:'Visor Salute',
  board:'Pit Board',wrench:'Wrench',radio:'Radio Wave',inspect:'Loupe',
  pose:'Power Pose',thumb:'Thumbs up',game:'Handheld',coffee:'Coffee',code:'Laptop',
  book:'Comics',film:'Movies',smile:'Wink',
  confused:'Confused',stop:'Wait!',sleep:'Sleep'
};
export function drawBuddy(canvas, style, action, time, gaze=[0,0], facing=1, colors, eyes='normal', pixels='fine', lift=0) {
  if(style==='racer'){
    drawRacingDriver(canvas, action, time, gaze, facing, colors, eyes, pixels, lift);
    return;
  }
  const ctx=canvas.getContext('2d');
  const [dark,low,mid,light,white]=colors || ['#06150c','#205638','#43b966','#8fffb0','#dcffe4'];
  const {sin,round}=Math, phase=sin(time*6);
  const box=(c,x,y,w=1,h=1)=>{ctx.fillStyle=c;ctx.fillRect(round(x),round(y),w,h);};
  const bar=(c,x,y,a,b,w=1)=>{
    const n=Math.max(1,Math.abs(a-x),Math.abs(b-y));
    for(let i=0;i<=n;i++)box(c,x+(a-x)*i/n,y+(b-y)*i/n,w,w);
  };
  const tile=(c,x,y,w,h,d=1)=>{
    box(c,x+d,y,w-2*d,h);box(c,x,y+d,w,h-2*d);
  };
  ctx.clearRect(0,0,48,48);
  ctx.save();
  if(facing<0){ctx.translate(48,0);ctx.scale(-1,1);}
  const jumping=action==='jump', walking=action==='walk'||action==='dash';
  const braking=action==='brake';
  const sitting=['sit','sleep','film','game','book','code'].includes(action);
  const happy=['wave','thumb','smile','pose'].includes(action);
  const raised=['stretch','pose','jump'].includes(action);
  const nap=action==='sleep', tilt=walking?round(sin(time*16)*3):0;
  box(low,10,46,28,1);
  if(walking){const s=Math.floor(time*14)%5;box(light,3+s,21,5,1);box(mid,1+s,29,6,1);}
  if(braking){const p=Math.floor(time*10)%2;box(light,6-p,43,4,2);box(white,37+p,43,5,2);}
  for(const side of [-1,1]){
    const x=21+side*(braking?6:4+tilt), y=jumping?38:(walking && side*tilt>0?40:43);
    box(low,x,34,6,y-32);box(mid,x+1,36,2,6);
    tile(light,x-(side<0?2:0),y,9,4);box(white,x,y+1,6);box(mid,x,y+3,6);
    if(sitting)box(mid,x,39,6,2);
  }
  ctx.translate(walking?2:braking?-2:0,sitting?3:jumping?-2:braking?2:walking?round(sin(time*15)):round(.62*sin(time*3)));
  // Hoodie, cuffs and zipper
  tile(mid,14,24,20,14,2);box(low,17,26,13,11);
  box(light,16,26,3,9);box(mid,20,29,8,6);box(light,19,34,10);
  box(dark,22,27,4,10);box(white,24,29,1,7);box(white,20,28,1,4);box(white,28,28,1,3);
  for(const side of [-1,1]){
    const up=raised || (side===1 && action==='wave');
    const x=side<0?13:31;
    let dx=x+side*4,dy=walking?32+side*tilt:33;
    if(up){dx+=side*3+(raised?0:round(2*phase));dy=17+round(phase);}
    if(side===1 && ['thumb','stop','salute'].includes(action)) {dx=action==='salute'?34:39;dy=action==='salute'?15:23;}
    if(side===1 && ['think','confused','yawn'].includes(action)){dx=32;dy=22;}
    if(side===1 && ['board','wrench','radio'].includes(action)){dx=36;dy=action==='wrench'?21:25;}
    if(braking){dx=side<0?8:40;dy=29;}
    bar(mid,x,27,dx,dy,4);bar(light,x,27,dx,dy,2);
    tile(light,dx-1,dy,6,5);box(white,dx,dy,4,2);
    if(up){box(light,dx-1,dy-2,2,3);box(white,dx+2,dy-3,2,4);}
    if(side===1 && action==='thumb')box(white,dx,dy-3,2,4);
  }
  ctx.save();
  ctx.translate(0,nap?3:action==='think'?1:0);
  tile(dark,10,4,28,23,5);
  tile(style==='hood'?mid:light,11,4,26,21,4);
  tile(dark,13,9,22,15,3);
  if(style==='scout'){
    tile(white,12,3,24,10,3);box(light,10,8,28,6);box(mid,20,3,6,7);
    tile(dark,12,11,25,12,3);box(mid,17,12,15);box(white,31,13,3);
    box(mid,8,13,3,8);box(white,9,14,2,3);
    box(mid,13,0,1,6);box(white,12,0,3,2);
  }else if(style==='hood'){
    tile(light,10,3,28,19,5);tile(mid,11,5,26,19,5);
    tile(dark,13,9,22,16,4);box(low,18,8,10,2);
    box(white,17,3,11);box(light,11,11,1,10);box(light,36,10,1,12);
    box(mid,16,11,6,3);box(mid,19,13,2,3);box(low,22,11,7,2);
  }else{
    tile(low,11,4,25,11,3);box(low,9,9,5,9);
    box(mid,13,5,6,4);box(mid,17,3,7,5);box(mid,23,2,7,4);box(mid,28,5,6,4);
    box(light,11,7,4,2);box(light,16,4,6,2);box(light,23,2,5,2);
    box(low,20,1,3,5);box(mid,32,6,5,4);box(light,34,8,3,2);
    box(low,14,10,5,5);box(low,18,11,5,2);box(low,22,10,3,5);box(low,27,10,8,2);
    bar(mid,14,10,19,7);bar(mid,22,10,27,6);
    box(mid,9,16,4,6);box(white,10,17,2,3);
  }
  const blink=nap||action==='yawn'||time%4.2>4.03;
  for(const x of [18,28]){
    const dx=x+gaze[0]*facing,dy=15+gaze[1];
    if(blink)box(light,x-1,19,5);
    else if(action==='smile'||eyes==='happy'){box(white,x,16,3);box(white,x-1,17,1,2);box(white,x+3,17,1,2);}
    else if(eyes==='tiny')box(white,dx,dy+1,2,3);
    else {box(light,dx,dy,3,5);box(white,dx,dy,2,3);}
    if(happy)box(mid,x-2,20,3);
  }
  if(happy){box(light,22,21,6);box(white,23,22,4);}
  else if(['yawn','confused'].includes(action))tile(light,23,20,4,4);
  else box(mid,23,22,4);
  ctx.restore();
  if(action==='wave'||action==='jump'){
    box(light,42,8,1,5);box(white,40,10,5);box(mid,6,17,3);box(light,7,16,1,3);
  }
  if(action==='sleep'){
    for(let j=0;j<2;j++){const y=7-j*6+round(phase);box(light,37+j*4,y,5);bar(light,41+j*4,y,37+j*4,y+4);box(light,37+j*4,y+4,5);}
  }
  if(['think','confused'].includes(action)){
    box(white,39,3,5);box(light,43,4,2,3);box(light,40,7,4);box(light,40,8,2,2);box(white,40,12,2,2);
  }
  if(action==='game'){
    tile(dark,12,28,25,10,2);tile(mid,13,29,23,8);box(dark,18,30,13,6);box(white,14,32,3);box(white,15,31,1,3);
    box(white,32,32,2,2);box(light,20+round(3+phase*3),32,3,2);
  }
  if(action==='code'||action==='film'){
    tile(light,14,27,22,13);box(dark,15,28,20,10);
    if(action==='code') {for(let i=0;i<3;i++)box(mid,17+i,30+i*2,6+round(3*sin(time*6+i)));box(white,27,35,3);}
    else{box(mid,17,30,16,6);bar(white,20,35,25,31);bar(white,25,31,29,35);box(white,29,30,2,2);box(white,11,14,3,8);box(white,35,14,3,8);}
    box(white,11,39,28);
  }
  if(action==='book'){
    box(light,12,27,12,11);box(light,25,27,12,11);box(white,23,29,3,10);
    for(let i=0;i<3;i++)box(low,15,29+i*3,6);
    bar(low,30,29,28,33,2);bar(low,28,33,33,31,2);bar(low,33,31,30,35,2);
  }
  if(action==='file'||action==='board'){box(white,29,21,14,16);box(low,30,22,12,14);box(light,32,25,8);box(mid,32,28,6);box(light,32,31,8);}
  if(action==='wrench'){bar(light,34,26,41,15,2);tile(white,38,11,8,7,2);box(dark,41,12,3,3);}
  if(action==='radio'){bar(light,36,24,36,12,1);box(white,35,10,3,3);if(Math.floor(time*3)%2){box(light,40,9,1,5);box(white,43,7,1,9);}}
  if(action==='coffee'){tile(white,25,25,10,10);box(light,34,27,4,6);box(dark,35,28,2,4);box(mid,27,27,6,2);box(white,31+round(phase),21,1,3);}
  if(action==='inspect'){tile(white,26,13,13,13,3);tile(low,28,15,9,9,2);box(white,30,16,4,2);bar(light,36,24,42,30,3);}
  if(action==='car'){tile(light,14,31,22,5);box(mid,20,28,10,4);tile(dark,17,34,5,5);tile(dark,29,34,5,5);}
  if(action==='pose'){for(const x of [3,41]){bar(white,x,15,x+2,6);bar(light,x+2,11,x+4,5);}}
  if(action==='stop'){tile(light,31,16,15,15,4);tile(dark,33,18,11,11,3);box(white,34,22,9,3);}
  ctx.restore();
  if(pixels==='coarse'){
    applyCoarsePixels(canvas,2);
  }
}
