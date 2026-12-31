import { PROFILE as bio, PROJECTS, ARCHIVE, INTERESTS } from './data.js';
import { tiles, mountInterests } from './interests.js';
import { icon, bindIconMotion } from './icons.js';

const label=text=>`<h3 class="chapter-label" data-protect><span data-type="heading">${text}</span></h3>`;
const facts=[...bio.education,['Exploring',bio.exploring]];
export const profile=`
  ${label('WHO AM I')}
  ${bio.introLines.map((line,i)=>`<p class="intro-line ${i?'':'is-lead'}" data-type="body">${line}</p>`).join('')}
  ${label('CURRENTLY')}
  <dl class="bio-facts" data-protect>${facts.map(([key,value])=>`<div><dt data-type="body">${key}</dt><dd data-type="body">${value}</dd></div>`).join('')}</dl>
  ${label('OFF THE CLOCK')}
  ${tiles}
  <div class="achievement" data-protect>
    ${icon('trophy')}
    <div><h3 data-type="heading">ACHIEVEMENT UNLOCKED</h3><strong data-type="body">${bio.honour}</strong><small data-type="body">${bio.honourDetail}</small></div>
  </div>`;

export const archive=`<div class="archive" data-protect>
  ${label('PROJECT ARCHIVE')}
  ${ARCHIVE.map(p=>`<details><summary><span data-type="heading">${p.title}</span><small data-type="body">${p.file}</small></summary>
    <p data-type="copy">${p.summary}</p><p class="tech-line">${p.stack.map(s=>`<span data-type="copy">${s}</span>`).join(' ')}</p><a href="${p.href}" target="_blank" rel="noopener noreferrer"><span data-type="copy">View source ↗</span></a>
  </details>`).join('')}</div>`;

const evidence=skill=>[...PROJECTS,...ARCHIVE].filter(p=>p.stack.includes(skill));
export const skillItem=skill=>evidence(skill).length ?
  `<li><button class="skill" data-skill="${skill}" aria-pressed="false"><span data-type="body">${skill}</span></button></li>` :
  `<li data-type="body">${skill}</li>`;
export const processBlock=`<div class="how-build" data-protect>
  ${label('HOW I BUILD')}<ol>${bio.process.map(step=>`<li><span data-type="body">${step}</span></li>`).join('')}</ol></div>`;
export const consoleBlock=`<div class="end-roll" data-protect>
  <button class="crt-btn" id="console-toggle" aria-label="Terminal" aria-expanded="false">&gt;_ [ / ]</button>
  <span class="credit" aria-live="polite"><span data-type="copy">END OF TRANSMISSION</span><span class="term-cursor" aria-hidden="true"></span></span>
  <form hidden class="prompt"><label>&gt; <input aria-label="Command" autocomplete="off" placeholder="help" maxlength="24"></label>
    <button class="crt-btn">Run</button><output aria-live="polite"></output></form>
  </div>`;

function typedText(text){
  const el=document.createElement('span');
  el.dataset.type='copy';
  el.textContent=text;
  return el;
}

let played=false;
export function mountContent(view, openProject) {
  const find=s=>view.querySelector(s);
  const controller=new AbortController(), {signal}=controller;
  const react=(pose,text='')=>view.dispatchEvent(new CustomEvent('portfolioaction',{detail:{pose,text}}));
  mountInterests(view,react,signal);
  view.querySelectorAll('.contact-email-row, .contact-link-row a, .contact-foot > span').forEach(bindIconMotion);
  const badge=find('.achievement');
  const trophy=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting && e.intersectionRatio>=.7)){
      trophy.disconnect();
      react('pose','Flag captured!');
    }
  },{root:view,threshold:.7});
  trophy.observe(badge);

  const skills=view.querySelectorAll('[data-skill]');
  function select(button){
    for(const el of skills)el.setAttribute('aria-pressed',String(el===button));
    const output=button.closest('.stack-group').querySelector('.evidence');
    for(const el of view.querySelectorAll('.evidence'))el.hidden=el!==output;
    const matches=evidence(button.dataset.skill);
    output.replaceChildren('→ ');
    matches.forEach((project,i)=>{
      const link=document.createElement('a');
      link.append(typedText(project.title));
      link.href=project.slug?'#project/'+project.slug:project.href;
      if(project.slug){
        link.onclick=e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
          e.preventDefault();
          openProject(project.slug);
        };
      }else{link.target='_blank';link.rel='noopener noreferrer';}
      if(i)output.append(' · ');
      output.append(link);
    });
    react('code');
  }
  for(const button of skills){
    button.onclick=()=>select(button);
    button.onpointerenter=e=>{if(e.pointerType==='mouse')react('code');};
  }
  const form=find('.prompt'), toggle=find('#console-toggle'), input=find('.prompt input');
  const credit=find('.credit'), output=find('.prompt output');
  const hintCommands=['help','whoami','projects','contact','fact','credits','exit'];
  function showHint(cmds=hintCommands){
    output.replaceChildren(...cmds.map(cmd=>{
      const s=typedText(cmd);
      s.className='cmd-opt';
      return s;
    }));
  }
  function terminal(open){
    form.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    if(open){
      clearTimeout(timer);
      showHint();
      input.focus({preventScroll:true});
      form.scrollIntoView({block:'nearest'});
    }else{
      toggle.focus({preventScroll:true});
      credits();
    }
  }
  toggle.onclick=()=>terminal(form.hidden);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!form.hidden)terminal(false);
    if(e.key!=='/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable], #tune-drawer') ||
      document.querySelector('#app-stage').dataset.screenMode==='curved')return;
    e.preventDefault();
    terminal(true);
  },{signal});
  form.onsubmit=e=>{
    e.preventDefault();
    const command=input.value.trim().toLowerCase();
    input.value='';
    const section=new Map([['whoami','profile'],['projects','work'],['contact','contact']]).get(command);
    if(section){
      terminal(false);
      const target=find('#sec-'+section);
      target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView();
    }else if(command==='exit') terminal(false);
    else if(command==='fact'){
      const [,,fact,pose]=INTERESTS[Math.floor(Math.random()*INTERESTS.length)];
      output.replaceChildren(typedText(fact));react(pose);
    }else if(command==='credits')output.replaceChildren(typedText('Written, built and debugged by Abhijit S. · Kerala, India'));
    else if(command==='help')showHint(['whoami','projects','contact','fact','credits','exit']);
    else output.replaceChildren(typedText('Unknown command. Try help.'));
    if(!form.hidden) form.scrollIntoView({block:'nearest'});
  };
  let timer;
  function credits(){
    if(played && view.scrollHeight-view.clientHeight-view.scrollTop<=5)return;
    clearTimeout(timer);
    if(played||!form.hidden||view.scrollHeight-view.clientHeight-view.scrollTop>5||!view.clientHeight)return;
    timer=setTimeout(()=>{
      if(document.hidden||!form.hidden)return;
      played=true;
      react('film','You’re still here?');
      timer=setTimeout(()=>{
        react('film','I knew you’d stay for\nthe post-credits scene.');
        credit.replaceChildren(typedText('ABHIJIT S. WILL RETURN IN THE NEXT COMMIT_'));
      },3200);
    },6000);
  }
  view.addEventListener('scroll',credits,{signal});
  return ()=>{controller.abort();trophy.disconnect();clearTimeout(timer);};
}
