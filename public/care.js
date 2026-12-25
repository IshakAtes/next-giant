(() => {
  const panel = document.getElementById('demo');
  const messages = document.getElementById('conversation');
  const controls = document.getElementById('controls');
  const label = document.getElementById('channel');
  const customer = 'Max Mustermann';
  const chat = salesConversation;
  const opening = chat.intro.attachment + chat.intro.text;
  const cases = {
    ok: { title: 'OK', reply: chat.ok.text, response: chat.check.text },
    call: {
      title: 'Rückruf',
      reply: 'Können Sie mich morgen ab 15 Uhr dazu anrufen?',
      response: 'Gerne, ich gebe Ihren Rückrufwunsch für morgen ab 15 Uhr an Ihren Berater weiter.',
      result: 'Rückruf im CRM vorgemerkt',
      note: 'Aufgabe für den Vertrieb · Morgen ab 15 Uhr'
    },
    stop: {
      title: 'Absage',
      reply: 'Nein, danke. Bitte kontaktieren Sie mich nicht mehr zu Angeboten.',
      response: 'Verstanden, Herr Mustermann. Wir werden Sie zu Angeboten nicht mehr kontaktieren.',
      result: 'Kontaktwunsch gespeichert',
      note: 'Werbekontakt gesperrt und offene Angebotserinnerung entfernt.'
    }
  };
  const dataReplies = {
    confirmed: {
      title: 'Daten stimmen',
      reply: chat.confirmed.text,
      response: chat.contract.attachment + chat.contract.text,
      result: 'Vertrag zur Unterschrift übermittelt',
      note: 'Die Unterschrift steht noch aus.'
    },
    changed: {
      title: 'Daten geändert',
      reply: 'Meine Adresse hat sich geändert.',
      response: 'Danke für den Hinweis, Herr Mustermann. Ihr Berater meldet sich bei Ihnen, um die neue Adresse abzugleichen.',
      result: 'Datenänderung zur Prüfung vorgemerkt',
      note: 'Der Vertrag bleibt bis zur Klärung zurückgestellt.'
    }
  };
  let channel = 'WhatsApp';
  let stage = 'start';
  function bubble(person, text, time, side) {
    return '<div class="message '+side+'"><b>'+person+'</b>'+text+'<time>'+time+'</time></div>';
  }
  function log(title, desc) {
    return '<div class="outcome"><span class="tick" aria-hidden="true">✓</span><div><b>'+title+'</b><small>'+desc+'</small></div></div>';
  }
  function button(action, text, cls = '', pressed = null) {
    return '<button type="button" class="'+cls+'" data-action="'+action+'"'+(pressed===null?'':' aria-pressed="'+pressed+'"')+'>'+text+'</button>';
  }
  function exchange(item, times) {
    return bubble(customer, item.reply, times[0], 'in') +
      bubble('KI-Assistent', item.response, times[1], 'out') +
      (item.result ? log(item.result, item.note) : '');
  }
  function render(focus) {
    const internal = stage==='start';
    const email = channel==='E-Mail';
    panel.dataset.stage = stage;
    document.getElementById('avatar').textContent = internal ? 'N' : 'MM';
    document.getElementById('careName').textContent = internal ? 'Vertriebsagent' : customer;
    document.getElementById('careSub').textContent = internal ? 'Interne Wiedervorlage' : 'Stromvertrag · Beispielkunde';
    label.textContent = internal ? 'Teamchat' : channel;
    label.className = 'channel '+(internal?'teamchat':email?'mail':'wa');
    if(internal) {
      messages.innerHTML = '<div class="phase">Vertragsprüfung · Beispiel</div>'+
        bubble('KI-Agent','Die Preisgarantie von Herrn Mustermann endet am 31. August. Das neue Angebot ist vorbereitet.', '08:00','in')+
        '<div class="record"><b>Stromvertrag · Max Mustermann</b><div>Preisgarantie bis<strong>31. August 2027</strong></div><div>Neues Angebot<strong>Ø 87 € im Monat</strong></div></div>';
      controls.innerHTML = '<strong>Nachricht vorbereiten</strong><div class="choice">'+button('wa','Per WhatsApp','button')+button('email','Per E-Mail','button secondary')+'</div>';
    } else if (stage==='preview') {
      messages.innerHTML = '<div class="phase">Entwurf zur Freigabe</div>'+
        bubble('KI-Assistent'+(email?' · Betreff „Ihr Stromangebot“':''),opening,'Entwurf','out')+
        log('Kontaktweg geprüft','Zustimmung für '+channel+' im Beispiel hinterlegt.')+
        '<p class="policy">Sie geben die Nachricht und das vorbereitete Angebot frei. Herr Mustermann erhält beides zusammen. Sein OK gilt für die Vorbereitung des Vertrags.</p>';
      controls.innerHTML = '<div class="choice">'+button('start','Zurück','button secondary')+button('approve','Versand simulieren','button')+'</div>';
    } else {
      const checkData = stage==='ok' || Object.hasOwn(dataReplies,stage);
      const options = checkData ? dataReplies : cases;
      const prompt = checkData ? 'Stimmen die Daten?' : 'Antwort des Kunden wählen';
      let transcript = bubble('KI-Assistent'+(email?' · Ihr Stromangebot':''),opening,'09:41','out');
      if (checkData) transcript += exchange(cases.ok,['09:42','09:42']);
      if (Object.hasOwn(options,stage)) transcript += exchange(options[stage],checkData?['09:43','09:43']:['09:42','09:42']);
      messages.innerHTML = transcript;
      controls.innerHTML = '<div class="reply-bar"><strong>'+prompt+'</strong>'+
        button('start','Neu starten','again')+'</div><div class="choice scenarios" role="group" aria-label="'+prompt+'">'+
        Object.entries(options).map(([id,entry])=>button(id,entry.title,'variant',stage===id)).join('')+'</div>'+
        (checkData ? button('answers','Andere Antwort wählen','again') : '');
    }
    messages.scrollTop = ['start','preview','answers'].includes(stage) ? 0 : messages.scrollHeight;
    if (focus) {
      const target = controls.querySelector('[data-action="'+focus+'"]') || panel;
      target.focus({preventScroll:true});
    }
  }
  function start() {
    stage='start';
    render('wa');
  }
  controls.addEventListener('click',event=>{
    const action = event.target.closest('button')?.dataset.action;
    if(!action) return;
    if (action==='start') return start();
    if (action==='wa'||action==='email') {
      channel=action==='wa'?'WhatsApp':'E-Mail';
      stage='preview';
      return render('approve');
    }
    if (action==='approve'||action==='answers') {stage='answers';return render('ok');}
    if (Object.hasOwn(cases,action)||Object.hasOwn(dataReplies,action)) {
      stage=action;
      render(stage==='ok'?'confirmed':stage);
    }
  });
  document.querySelectorAll('[data-play]').forEach(el=>el.addEventListener('click',start));
  start();
})();
