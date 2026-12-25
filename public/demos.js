(() => {
  'use strict';
  const root = document.getElementById('examples');
  const get = selector => root.querySelector(selector);
  const cards = document.querySelector('#loesungen .services');
  const list = get('.example-list'), scene = get('.example-scene');
  const heading = get('#example-heading'), description = get('.example-description');
  const toggle = get('.example-toggle'), rewind = get('.example-rewind');
  const sequence = get('#example-sequence'), progress = get('.example-line div');
  const status = get('.example-status span');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const paths = {
    order:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 12h8 M8 16h6',
    sync:'M9 15l6-6 M10 7l2-2a5 5 0 1 1 7 7l-2 2 M14 17l-2 2a5 5 0 1 1-7-7l2-2',
    support:'M5 18l-3 3V7a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4z M7 10.5h.2 M12 10.5h.2 M17 10.5h.2',
    digest:'M3 4h7v7H3z M14 14h7v7h-7z M14 7h3a1 1 0 0 1 1 1v2 M10 18H7a1 1 0 0 1-1-1v-2',
    knowledge:'M4 10h16v11H4z M7 10V7a5 5 0 0 1 10 0v3 M12 14v3',
    sales:'M3 21V4 M3 21h18 M8 16v-5 M13 16V4 M18 16V8',
    mail:'M3 5h18v14H3z M3 6l9 7 9-7',
    box:'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5v4',
    truck:'M2 17V5h12v12H9 M14 9h4l4 5v3h-2 M4 17H2 M16 17h-2 M9 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    contacts:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 20a7 6 0 0 1 14 0 M16 4a4 4 0 0 1 0 8 M18 15a6 6 0 0 1 4 5',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
    book:'M12 6C9 4 6 4 2 4v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2z M12 6v15',
    calendar:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 14h1 M14 14h1',
    sparkle:'M10 5C9 11 8 12 2 13c6 1 7 2 8 8 1-6 2-7 8-8-6-1-7-2-8-8Z M19 2v6 M16 5h6',
    tick:'M4.5 12l5 5L20 6.5',
    replay:'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
    pause:'M8 5v14 M16 5v14',
    play:'M6 4l13 8-13 8z',
    plane:'M2 10l20-8-5 20-6-8-4 4 1-6z M8 12l14-10'
  };
  const icon = key => '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
  const badge = (key, tone = '') => '<span class="ex-badge '+tone+'">'+icon(key)+'</span>';
  const dots = '<span class="ex-typing" aria-hidden="true"><i></i><i></i><i></i></span>';
  const system = (name, symbol, at) => `
    <div class="ex-target ex-window" data-update="${at}">
      <div class="ex-target-name">${icon(symbol)}${name}</div>
      <div class="ex-old">Tor 1</div>
      <div class="ex-new">Tor 3 ${icon('tick')}</div>
    </div>`;
  const task = (source, symbol, time, title, slot) => `
    <div class="ex-task" style="--slot:${slot}">
      <span class="ex-clock">${time}</span><b>${title}</b><span class="ex-source">${icon(symbol)}${source}</span>
    </div>`;

  // Each scene uses fictional, local examples. The last cue stays visible for reading.
  const demos = [
    {
      id:'order', short:'Aufträge', hint:'Bestellungen aus E-Mails erfassen',
      cues:[[0,'Neue Bestellung im Postfach'],[1800,'KI liest Artikel und Mengen'],[3700,'KI gleicht den Artikel mit dem Katalog ab'],[5600,'KI berechnet die Stückzahl'],[7800,'Auftrag liegt zur Freigabe vor']],
      html:`<div class="ex-stack ex-order">
        <div class="ex-window ex-letter">
          <div class="ex-head">${badge('mail')}<strong>Bestellung per E-Mail</strong><small>08:14</small></div>
          <div>Bitte liefern Sie <mark data-lit="1">12 Kartons</mark> <mark data-lit="1">Filter F-20</mark> mit je <mark data-lit="1">6 Stück</mark>.</div>
        </div>
        <div class="ex-link" aria-hidden="true"></div>
        <div class="ex-window ex-order-sheet">
          <div class="ex-head">${badge('order','violet')}<strong>Auftrag A-218</strong><span class="ex-tag" data-in="4">Entwurf</span></div>
          <div class="ex-cells">
            <div><small>Artikel</small><b><span data-in="2">Filter F-20</span></b></div>
            <div><small>Menge</small><b><span data-in="3">12 × 6</span></b></div>
            <div><small>Gesamt</small><b><span data-in="4">72 Stück</span></b></div>
          </div>
        </div>
      </div>`
    },
    {
      id:'sync', short:'Integration', hint:'Lieferdaten abgleichen',
      cues:[[0,'Neue Lieferanweisung im CRM'],[2000,'KI sucht Aufträge zu K-104'],[3800,'Offener Auftrag A-218 gefunden'],[5800,'KI aktualisiert die Warenwirtschaft'],[7800,'Tor 3 in beiden Systemen hinterlegt']],
      html:`<div class="ex-stack ex-sync">
        <div class="ex-window ex-crm">
          <div class="ex-head">${badge('contacts')}<strong>CRM · Kunde K-104</strong></div>
          <div>„Anlieferung ab sofort an <mark data-lit="1">Tor 3</mark> statt Tor 1.“</div>
        </div>
        <div class="ex-fork"><span data-in="2">Auftrag A-218</span></div>
        <div class="ex-targets">${system('Warenwirtschaft','box',3)}${system('Versand','truck',4)}</div>
      </div>`
    },
    {
      id:'support', short:'Service', hint:'Lieferstatus im Chat beantworten',
      cues:[[0,'Neue Frage im Kundenchat'],[2000,'KI ruft die Sendung zu B-42 ab'],[4000,'Lieferzeit im Versandsystem gefunden'],[5800,'KI formuliert die Antwort'],[8100,'Kunde hat die Lieferzeit erhalten']],
      html:`<div class="ex-stack ex-support">
        <div class="ex-window ex-chat">
          <div class="ex-head">${badge('support')}<strong>Kundenchat</strong><small>10:23</small></div>
          <div class="ex-bubbles">
            <div class="ex-bubble"><b>Kunde</b>Wann kommt meine Bestellung <mark data-lit="1">B-42</mark> an?</div>
            <div class="ex-lookup" data-in="2">${icon('truck')}<span>B-42 · In Zustellung · Heute, 14–16 Uhr</span></div>
            <div class="ex-bubble ex-answer" data-in="3"><b>KI-Assistent</b><span data-until="4">${dots}</span><span data-in="4">Ihr Paket ist schon im Zustellfahrzeug. Die Lieferung ist heute zwischen 14 und 16 Uhr geplant.</span></div>
          </div>
        </div>
      </div>`
    },
    {
      id:'digest', short:'Berichte', hint:'Aufgaben nach Frist sortieren',
      cues:[[0,'KI sammelt die offenen Aufgaben'],[1800,'KI erkennt die heutigen Fristen'],[3900,'KI sortiert nach Fälligkeit'],[6100,'KI markiert den nächsten Termin'],[8000,'Morgenübersicht im Teamchat geteilt']],
      html:`<div class="ex-stack ex-report">
        <div class="ex-window">
          <div class="ex-head">${badge('calendar')}<strong><span data-until="2">Offene Aufgaben</span><span data-in="2">Ihr Tag im Überblick</span></strong><small>08:00</small></div>
          <div class="ex-tasks">
            ${task('Kalender','calendar','09:00','Max Mustermann anrufen',1)}
            ${task('CRM','contacts','11:00','Angebot prüfen',2)}
            ${task('E-Mail','mail','15:00','Lieferung bestätigen',0)}
          </div>
          <div class="ex-next"><span data-in="3">${icon('sparkle')}Nächster Rückruf um 09:00 Uhr.</span></div>
        </div>
      </div>`
    },
    {
      id:'knowledge', short:'Firmenwissen', hint:'Antworten mit Quellen finden',
      cues:[[0,'Eine Frage aus dem Lager'],[2100,'KI durchsucht freigegebene Handbücher'],[4200,'Passende Textstelle gefunden'],[6200,'KI fasst die Anweisung zusammen'],[8200,'Antwort mit Quelle im Teamchat']],
      html:`<div class="ex-stack ex-knowledge">
        <div class="ex-question ex-window">${icon('search')}<strong>Was mache ich mit einer beschädigten Retoure?</strong></div>
        <div class="ex-window ex-book">
          <div class="ex-head">${icon('book')}<strong>Retourenhandbuch · Abschnitt 3.2</strong></div>
          <div>„Bei Schäden ist die Ware <mark data-lit="2">im Sperrlager</mark> abzulegen. Ein <mark data-lit="2">Foto des Schadens</mark> ist im Vorgang zu speichern.“</div>
        </div>
        <div class="ex-response" data-in="3">${icon('sparkle')}<div><b>KI-Assistent</b><span data-until="4">${dots}</span><span data-in="4">Lege die Ware ins Sperrlager und lade ein Foto vom Schaden im Retourenvorgang hoch.</span></div></div>
      </div>`
    },
    {
      id:'sales', short:'Vertrieb', hint:'Im eigenen Vertrieb erprobt',
      cues:[
        [0,'Angebot für Herrn Mustermann vorbereitet'],
        [3100,'Vertrieb gibt den Versand frei'],
        ...Object.values(salesConversation).map(message => [5500 + message.at, message.phase])
      ],
      html:`<div class="ex-stack ex-sales">
        <div class="ex-window ex-chat" data-until="2">
          <div class="ex-head">${badge('plane')}<strong>Teamchat · Vertrieb</strong><small>08:00</small></div>
          <div class="ex-bubbles">
            <div class="ex-bubble"><b>KI-Assistent</b>Die Preisgarantie von Herrn Mustermann endet am <mark data-lit="1">31. August</mark>. Das neue Angebot ist vorbereitet.</div>
            <div class="ex-bubble ex-answer" data-in="1"><b>Vertrieb</b>Das Angebot passt. Schick es ihm bitte per WhatsApp.</div>
          </div>
        </div>
        <div class="ex-window ex-chat" data-in="2">
          <div class="ex-head">${badge('support')}<strong>Max Mustermann</strong><small>WhatsApp</small></div>
          <div class="ex-bubbles ex-transcript" tabindex="0" role="log" aria-live="off" aria-label="WhatsApp-Chat mit Herrn Mustermann">
            ${Object.values(salesConversation).map((message,i) =>
              `<div class="ex-bubble${message.customer?'':' ex-answer'}" data-in="${i+2}"><b>${message.customer?'Max Mustermann':'KI-Assistent'}</b>${message.attachment}${message.text}</div>`
            ).join('')}
          </div>
        </div>
      </div>`
    }
  ];

  let current = 0, position = 0, lastCue = -1;
  let visible = false, paused = false, lastTick = 0, timer = null;
  const duration = () => demos[current].cues.at(-1)[0] + 5700;
  const finished = () => position >= duration();
  let activeNodes, transcript;
  const buttons = demos.map((demo, index) => {
    const card = cards.querySelector('[data-example="'+demo.id+'"]');
    demo.title = card.querySelector('h3').textContent;
    demo.copy = card.querySelector('p');
    demo.link = card.querySelector('a');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls','example-view');
    button.setAttribute('aria-label',demo.title + ' – ' + demo.hint);
    button.innerHTML = badge(demo.id) + '<span class="ex-label"><strong>' + demo.title + '</strong><small>' + demo.hint + '</small></span><strong class="ex-short">' + demo.short + '</strong>';
    button.addEventListener('click', () => {
      sequence.checked = false;
      start(index, motion.matches);
      const top = scene.getBoundingClientRect().top;
      if (top > innerHeight * 0.6 || top < 60) {
        get('.example-view').scrollIntoView({block:'start',behavior:motion.matches?'instant':'smooth'});
      }
    });
    list.append(button);
    return button;
  });
  rewind.innerHTML = icon('replay');
  sequence.checked = !motion.matches;

  function paint() {
    const cues = demos[current].cues;
    let cue = cues.length - 1;
    while (cue > 0 && cues[cue][0] > position) cue--;
    progress.style.transform = 'scaleX(' + position / duration() + ')';
    if (lastCue === cue) return;
    lastCue = cue;
    scene.dataset.step = cue;
    status.textContent = cues[cue][1];
    root.classList.toggle('ex-complete', cue === cues.length - 1);
    for (const node of activeNodes) {
      const flags = node.dataset;
      if ('in' in flags) node.hidden = cue < Number(flags.in);
      if ('until' in flags) node.hidden = cue >= Number(flags.until);
      if ('lit' in flags) node.classList.toggle('ex-lit',cue >= Number(flags.lit));
      if ('update' in flags) node.classList.toggle('ex-updated',cue >= Number(flags.update));
    }
    if (transcript) transcript.scrollTop = cue <= 2 ? 0 : transcript.scrollHeight;
  }

  function start(index, showResult = false) {
    const demo = demos[index];
    current = index;
    position = showResult ? duration() : 0;
    paused = false;
    lastCue = -1;
    buttons.forEach((b,i) => b.setAttribute('aria-pressed',String(i===index)));
    heading.textContent = demo.title;
    description.replaceChildren(demo.copy, demo.link);
    scene.innerHTML = demo.html;
    transcript = scene.querySelector('.ex-transcript');
    activeNodes = scene.querySelectorAll('[data-in],[data-until],[data-lit],[data-update]');
    paint();
    sync();
  }

  function tick() {
    const now = performance.now();
    position = Math.min(duration(),position + now - lastTick);
    lastTick = now;
    paint();
    if (!finished()) return;
    if (sequence.checked && current + 1 < demos.length) {
      // Hold the final frame if the visitor is targeting the current service link.
      if (description.querySelector('a:hover')) return;
      start(current + 1);
    } else {
      sync();
    }
  }

  function sync() {
    clearInterval(timer);
    timer = null;
    const label = finished() ? (sequence.checked ? 'Alle Demos wiederholen' : 'Beispiel wiederholen') : paused ? 'Beispiel fortsetzen' : 'Beispiel pausieren';
    toggle.title = label;
    toggle.setAttribute('aria-label',label);
    toggle.classList.toggle('ex-play', paused || finished());
    toggle.innerHTML = icon(paused || finished() ? 'play' : 'pause');
    const running = visible && !document.hidden && !paused && !finished() && !document.querySelector('dialog[open]');
    root.classList.toggle('ex-still',!running);
    if (running) {
      lastTick = performance.now();
      timer = setInterval(tick,70);
    }
  }

  toggle.addEventListener('click', () => {
    if (finished()) return start(sequence.checked ? 0 : current);
    paused = !paused;
    sync();
  });
  rewind.addEventListener('click', () => start(current));
  sequence.addEventListener('change', () => {
    if (sequence.checked && finished()) start((current+1) % demos.length);
    else sync();
  });
  description.addEventListener('focusin', () => { sequence.checked = false; });
  motion.addEventListener('change', e => {
    sequence.checked = !e.matches;
    start(current, e.matches);
  });
  document.addEventListener('visibilitychange',sync);
  const observeDialogs = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) {
    observeDialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  start(0, motion.matches);
  cards.hidden = true;
  root.hidden = false;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= (innerHeight < 450 ? 0.25 : 0.5);
      sync();
    },{threshold:[0,0.25,0.5],rootMargin:'-70px 0px 0px 0px'});
    observer.observe(scene);
  } else {
    visible = true;
    sync();
  }
})();
