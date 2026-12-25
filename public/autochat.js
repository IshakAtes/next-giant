// Keep the automatic chats and the interactive contact demo on the same transcript.
const salesConversation = Object.fromEntries(
  Array.from(document.querySelectorAll('#thread [data-message]'), message => {
    const file = message.querySelector('a.file');
    const link = file?.cloneNode(false);
    if (link) {
      link.className = 'demo-pdf';
      link.textContent = file.querySelector('strong').textContent;
    }
    return [message.dataset.message, {
      text: message.querySelector(':scope > span').innerHTML,
      attachment: link?.outerHTML || '',
      at: Number(message.dataset.at),
      phase: message.dataset.phase,
      customer: message.classList.contains('from-customer')
    }];
  })
);

(() => {
  const get = id => document.getElementById(id);
  const box = get('whatsapp'), thread = get('thread'), writing = get('writing');
  const messages = Array.from(thread.querySelectorAll('[data-at]'));
  const pause = get('pause'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const end = Number(messages[messages.length-1].dataset.at);
  const events = messages.flatMap((message, index) => {
    const {at, phase} = message.dataset;
    const steps = [[Number(at), phase, '']];
    const next = messages[index + 1];
    if (next) {
      const customer = next.classList.contains('from-customer');
      steps.push([Number(next.dataset.at) - 1350, phase, customer ? 'Max schreibt' : 'KI schreibt']);
    }
    return steps;
  });
  let position = reduced.matches ? end : 0;
  let paused = false, inView = false, timer = null, last = 0, previous = -1;
  function paint() {
    let eventIndex = events.length-1;
    while(eventIndex>0 && events[eventIndex][0]>position) eventIndex--;
    get('elapsed').style.transform='scaleX('+position/end+')';
    if (previous !== eventIndex) {
      previous=eventIndex;
      const [,phase,writer] = events[eventIndex];
      for (const msg of messages) msg.hidden=Number(msg.dataset.at)>position;
      writing.hidden=!writer;
      writing.classList.toggle('agent-writing', writer === 'KI schreibt');
      get('writer').textContent=writer;
      get('presence').textContent=writer==='Max schreibt'?'schreibt …':'Stromvertrag · Beispielkunde';
      get('phase').textContent=phase;
      const latest = messages.filter(message => !message.hidden).at(-1);
      box.querySelector('.statusline span').textContent=latest.querySelector('time').textContent;
      thread.scrollTop=position===0?0:thread.scrollHeight;
    }
  }
  function updateButtons(){
    const done = position>=end;
    const label = done?'Demo wiederholen':paused?'Demo fortsetzen':'Demo pausieren';
    pause.setAttribute('aria-label',label);
    pause.title = label;
    pause.firstElementChild.className = done||paused?'play-icon':'pause-icon';
    box.classList.toggle('frozen',paused || !inView || document.hidden);
  }
  function tick() {
    const now=performance.now();
    position=Math.min(end,position+now-last);
    last=now;
    paint();
    if(position>=end) sync();
  }
  function sync(){
    if (timer!==null) clearInterval(timer);
    timer=null;
    updateButtons();
    if (!paused && inView && !document.hidden && position<end) {
      last=performance.now();
      timer=setInterval(tick,80);
    }
  }
  function reset(){
    position=0; previous=-1; paused=false;
    paint(); sync();
  }
  function watch(){
    reset();
    box.focus({preventScroll:true});
    const rect=box.getBoundingClientRect();
    if(rect.top<82 || rect.bottom>innerHeight) box.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
  }
  pause.addEventListener('click',()=>{
    if(position>=end) return reset();
    paused=!paused;
    sync();
  });
  get('replay').addEventListener('click',reset);
  get('watch').addEventListener('click',watch);
  get('watchAgain').addEventListener('click',watch);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',()=>{
    if(reduced.matches) {position=end; paused=false;paint();sync();}
  });
  paint();sync();
  if('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry])=>{
      inView = entry.isIntersecting && entry.intersectionRatio >= (innerHeight < 450 ? 0.2 : 0.5);
      sync();
    },{threshold:[0,0.2,0.5],rootMargin:'-70px 0px 0px 0px'});
    observer.observe(box);
  } else {inView=true;sync();}
})();
