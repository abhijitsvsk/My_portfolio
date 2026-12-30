// One 24-unit pixel grid for the profile, contact links and actions.
const shapes = {
  cinema:['M2 10H22V21H2ZM4 14V19H20V14Z','M2 9V5H6V4H11V3H16V2H21V6H17V7H12V8H7V9ZM6 5V7H8V5ZM13 4V6H15V4Z'],
  gaming:['M5 5H19V7H21V11H22V16H23V20H18V18H16V16H8V18H6V20H1V16H2V11H3V7H5ZM6 8V10H4V12H6V14H8V12H10V10H8V8ZM14 11V13H16V11ZM17 8V10H19V8Z','M11 3H13V5H11ZM18 12H20V14H18Z'],
  f1:['M3 2H5V22H3Z','M5 3H21V15H5ZM5 3H9V7H5ZM13 3H17V7H13ZM9 7H13V11H9ZM17 7H21V11H17ZM5 11H9V15H5ZM13 11H17V15H13Z'],
  cars:['M1 12H4V10H6V8H8V6H17V8H19V11H22V13H23V17H21V15H19V13H15V15H13V17H11V15H9V13H5V15H3V17H1ZM7 11H12V8H9V9H7ZM14 8V11H17V9H16V8ZM5 15H9V19H5ZM15 15H19V19H15Z','M1 11H4V13H1ZM20 11H23V13H20Z'],
  marvel:['M1 3H23V21H1ZM3 5V19H21V5Z','M5 7H9V9H11V11H13V9H15V7H19V17H16V11H15V13H13V15H11V13H9V11H8V17H5Z'],
  trophy:['M6 2H18V4H22V10H20V12H17V14H14V18H18V20H20V22H4V20H6V18H10V14H7V12H4V10H2V4H6ZM4 6V10H6V6ZM18 6V10H20V6ZM8 4V10H10V4Z','M18 1H20V3H18Z'],
  email:['M1 5H23V20H1ZM3 7V18H21V7Z','M3 7H6V9H9V11H15V9H18V7H21V9H19V11H16V13H14V14H10V13H8V11H5V9H3Z'],
  github:['M6 3H8V4H10V5H14V4H16V3H18V8H20V14H18V16H15V18H16V22H13V18H11V22H8V18H9V16H6V14H4V8H6ZM7 10V14H17V10ZM9 11H10V13H9ZM14 11H15V13H14Z','M3 16H6V18H9V20H5V18H3Z'],
  linkedin:['M2 2H22V22H2ZM5 5V8H8V5ZM5 10V19H8V10ZM10 10V19H13V13H16V19H19V11H18V10H14V11H13V10Z'],
  resume:['M4 1H15V3H17V5H19V7H21V23H4ZM6 3V21H19V9H13V3Z','M8 11H17V13H8ZM8 15H15V17H8Z'],
  phone:['M3 2H8V4H10V9H7V12H9V14H11V16H15V13H20V15H22V20H20V22H15V21H11V19H8V17H6V15H4V12H2V8H1V4H3Z'],
  pin:['M7 2H17V4H19V6H21V13H19V15H17V17H15V19H13V22H11V19H9V17H7V15H5V13H3V6H5V4H7ZM9 7V12H15V7Z'],
  copy:['M2 2H16V6H14V4H4V15H6V17H2ZM8 8H22V22H8ZM10 10V20H20V10Z'],
  check:['M2 11H5V13H7V15H9V13H11V11H13V9H15V7H17V5H21V8H19V10H17V12H15V14H13V16H11V18H9V20H7V18H5V16H3V14H2Z']
};

export function icon(id) {
  return `<svg class="pixel-icon" data-icon="${id}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges" aria-hidden="true">${shapes[id].map(d=>`<path d="${d}"/>`).join('')}</svg>`;
}

// Replay the icon's own CSS gesture on demand. Motion-disabled icons have no animation.
export function bindIconMotion(control) {
  const svg=control.querySelector('.pixel-icon');
  const replay=()=>{
    const [motion]=svg.getAnimations({subtree:true});
    if(motion)motion.currentTime=motion.effect.getTiming().delay;
  };
  control.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')replay();});
  control.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')replay();});
  control.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))replay();});
  return replay;
}

// Reuse the same artwork when Curved 3D paints the page into a texture.
const paths = new Map();
export function drawIcon(ctx, id, x, y, size) {
  if (!paths.has(id)) paths.set(id, shapes[id].map(d => new Path2D(d)));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  for (const path of paths.get(id)) ctx.fill(path, 'evenodd');
  ctx.restore();
}
