// Public copy. Keep the original résumé outside the site.
const github = 'https://github.com/abhijitsvsk';
const phone = '+91 89210 27691';
export const PROFILE = {
  badgeTop: 'ABHIJIT', badgeLines: ['Personal', 'Portfolio'],
  nameLine1: 'ABHIJIT', nameLine2: 'S.',
  photoCaption: 'ABHIJIT S. · KERALA, INDIA',
  role: 'AI & Data Science Student',
  focus: 'Developer Tools · Automation · Full-Stack',
  tagline: 'Curious enough to build it. Stubborn enough to debug it.',
  introHeading: '01 · PROFILE',
  introLines: [
    'Hey, I’m Abhijit.',
    'I build software around things that inconvenience me.',
    'Mostly developer tools, automation, and experiments with AI.'
  ],
  education: [
    ['Institution','Rajagiri School of Engineering & Technology'],
    ['Programme','B.Tech in Artificial Intelligence and Data Science'],
    ['Graduation','Expected 2029'],
    ['CGPA','9.25 / 10 · Semesters 1–2'],
    ['Location','Kerala, India']
  ],
  exploring: 'When should a coding agent skip a tool entirely?',
  honour: '3rd place · Crushing Depths Cybersecurity CTF',
  honourDetail: 'Team of four · September 2026',
  workHeading: '02 · WORK INDEX', workMeta: '03 FEATURED PROJECTS  /  SELECT A PROJECT',
  stackHeading: '03 · STACK',
  stackGroups: [
    {title:'Programming', items:['Python','Java','R','SQL']},
    {title:'Application development', items:['FastAPI','Next.js']},
    {title:'Databases', items:['PostgreSQL','SQLite','Supabase']},
    {title:'Tools & automation', items:['Git','GitHub','GitHub Actions','Playwright','Docker']},
    {title:'AI-assisted development', items:['Codex','Claude Code','Google Antigravity']},
    {title:'Deployment', items:['Cloudflare','Vercel']}
  ],
  process:['Find an inconvenience.','Build the smallest useful version.','Use AI to explore and iterate.','Question the output.','Test what actually happens.','Go back to step 02.'],
  contactHeading:'04 · CONTACT',
  contactTitle:'LET’S BUILD SOMETHING.',
  contactClosing:'I’m open to internships, collaborations and interesting conversations about software, AI and developer tools. A good movie recommendation works too.',
  email: 'abhijit.svsk05@gmail.com',
  links:[
    {id:'phone',label:'Phone',value:phone,href:'tel:'+phone.replaceAll(' ','')},
    {id:'github',label:'GitHub',value:'abhijitsvsk',href:github},
    {id:'linkedin',label:'LinkedIn',value:'abhijitsvsk',href:'https://www.linkedin.com/in/abhijitsvsk/'},
    {id:'resume',label:'Résumé',value:'View PDF',href:'assets/Abhijit-S.pdf'}
  ],
  statusLine:'KERALA, INDIA · IST'
};

export const INTERESTS = [
  ['cinema','Cinema','Movies. Series. Animation. Always looking for the next great story.','film'],
  ['gaming','Gaming','Just one more round. Probably.','game'],
  ['f1','Formula 1','Lights out and away we go.','wave'],
  ['cars','Cars','Somewhere between engineering and art.','inspect'],
  ['marvel','Marvel','Yes, I stay for the post-credits scenes.','pose']
];

export const PROJECTS = [
  {
    slug:'project-alpha',code:'01',file:'SUPERSEND.APP',year:'2026',title:'Super Send',
    hook:'Your devices should be able to talk to each other.',
    summary:'Send files and notes between a phone and laptop over local Wi-Fi.',
    role:'Local transfer',stack:['Android','Windows','Fedora','QUIC'],
    problem:'Why upload a file to the cloud just to move it across the desk?',
    built:'Pair two devices once. Pick a conversation, drop in a file or a note, and it travels directly across the local network.',
    decision:'I kept transfers on the local network. That removes the need for an account or a relay, but the devices need a direct connection.',
    challenge:'A sleeping phone can disappear halfway through a conversation. The queue holds outgoing items until the peer reconnects.',
    outcome:'The project supports Android, Windows and Fedora. The diagram shows the transfer path. It makes no speed claim.',
    next:'I’d test longer transfers across sleep, wake and changing Wi-Fi conditions on more physical devices.',
    shotLabel:'TRANSFER PATH · ILLUSTRATION',shotAccent:'#3BA3D0',shotKind:'transfer',
    diagramAlt:'A Windows or Fedora laptop exchanges files and notes directly with an Android phone over local Wi-Fi using QUIC.',
    links:[{label:'SOURCE',href:github+'/Super_send'}]
  },
  {
    slug:'project-beta',code:'02',file:'RECOVERAI.SYS',year:'2026',title:'RecoverAI',
    hook:'What happens when an AI wants to retry a payment?',
    summary:'A Razorpay Buildathon prototype that checks AI suggestions against payment rules.',
    role:'Razorpay Test Mode',stack:['Python','SQLite','Razorpay'],
    problem:'A model can suggest a retry even when a payment event has already been handled.',
    built:'I separated the model’s recommendation from the policy checks that decide whether an API call can run.',
    decision:'Every event has a unique ID. An append-only SQLite log records the decision so I can trace the outcome.',
    challenge:'The same event can arrive twice. Checking the ID before acting prevents the second delivery from becoming a second action.',
    outcome:'I tested the workflows on 200 synthetic cases in Razorpay Test Mode. This evaluation measured prototype behavior, with no live payment outcomes.',
    next:'I’d replay out-of-order events and compare the decisions for each payment across policy revisions.',
    shotLabel:'POLICY TRACE · ILLUSTRATION',shotAccent:'#D98E36',shotKind:'policy',
    diagramAlt:'Sample payment checks. The rules approve one retry, block another and flag a third for review. A wait recommendation passes.',
    links:[{label:'SOURCE',href:github+'/Recoverr-ai-pipeline'}]
  },
  {
    slug:'project-gamma',code:'03',file:'COMMAND.LAB',year:'2026',title:'The Commandment',
    hook:'Sometimes the correct tool is no tool at all.',
    summary:'An offline Python router that picks relevant skills for a coding agent, including an empty selection.',
    role:'Skill routing',stack:['Python','BM25','Evaluation'],
    problem:'A coding agent has a long list of skills. How does it tell which ones will actually help?',
    built:'I built a Python router that ranks skills with BM25 and returns up to eight matches. It runs offline with the standard library.',
    decision:'I made an empty result a valid answer. Forcing a match would give the agent irrelevant instructions on simple prompts.',
    challenge:'In my 150-prompt evaluation, the router correctly skipped 71 of 75 prompts that needed no skill. The other four are the cases I’d investigate first.',
    outcome:'I measured 2.97 ms p95 latency over 8,000 single-threaded CPU runs. These figures describe that evaluation, and can vary by version and hardware.',
    next:'I’d keep those four prompts as regression cases and test whether changing the threshold also hides useful matches.',
    shotLabel:'ROUTER · EVALUATION SNAPSHOT',shotAccent:'#9A6BE0',shotKind:'eval',
    diagramAlt:'150 prompts tested. The router correctly skipped 71 of 75 no-skill cases. The 95th percentile latency was 2.97 milliseconds over 8,000 CPU runs.',
    links:[{label:'SOURCE',href:github+'/The-commandment'}]
  }
];

export const ARCHIVE = [
  {title:'Story',file:'STORY.LOG',summary:'Turn exported coding conversations into a project timeline. Each entry links back to its source, and a changed file flags the draft for review.',stack:['FastAPI','PostgreSQL','SQLite'],href:github+'/Story'},
  {title:'Opportunity Hub India',file:'OPPORTUNITY.HUB',summary:'Collect student opportunities from 10+ sources, check application links and rank listings by preference and deadline.',stack:['Next.js','Supabase','PostgreSQL','Playwright','GitHub Actions'],href:github+'/opportunity-hub-india'},
  {title:'ContextGuard',file:'CONTEXT.GUARD',summary:'Track token usage inside Antigravity. Five warning levels and a one-click handoff help move work to a fresh chat.',stack:['Google Antigravity','Chrome DevTools Protocol'],href:github+'/Context_guard'}
];
