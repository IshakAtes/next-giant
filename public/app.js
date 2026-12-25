const menu=document.querySelector('.menu'),nav=document.querySelector('#navigation');
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}));
const form = document.getElementById('inquiry');
const draft = document.getElementById('draft');
const feedback = document.getElementById('feedback');
const result = document.getElementById('formResult');
const openMail = document.getElementById('openMail');
const mailto = document.getElementById('officeEmail').getAttribute('href');
const address = mailto.slice('mailto:'.length);
const copyHint = document.getElementById('copyHint');
const contactSubmit = document.getElementById('contactSubmit');
const contactHint = document.getElementById('contactHint');
const contactStatus = document.getElementById('contactStatus');
const endpoint = '/api/contact';
const limits = {name: 100, company: 150, email: 254, topic: 80, message: 4000};
let direct = false;
let sending = false;

async function checkContact() {
  // Resolve the delivery method before the button can be used.
  contactSubmit.disabled = true;
  contactSubmit.textContent = 'Versand wird geprüft …';
  form.hidden = false;
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(3500)
    });
    direct = response.status === 200 && (await response.json()).enabled === true;
  } catch {
    direct = false;
  }
  if (direct) {
    contactHint.textContent = 'Ihre Anfrage wird über unseren Server direkt an ' + address + ' gesendet.';
  }
  contactSubmit.textContent = direct ? 'Anfrage senden' : 'E-Mail vorbereiten';
  contactSubmit.disabled = false;
}

function resetDraft() {
  result.hidden = true;
  openMail.removeAttribute('href');
  draft.value = '';
  feedback.textContent = '';
  contactStatus.textContent = '';
}

document.querySelectorAll('[data-topic]').forEach(link => link.addEventListener('click', () => {
  if (sending) return;
  form.elements.topic.value = link.dataset.topic;
  form.elements.topic.setCustomValidity('');
  resetDraft();
}));
form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  resetDraft();
});

function prepareDraft(data) {
  const subject = 'Projektanfrage – ' + data.topic;
  const body = [
    'Guten Tag,', '', data.message, '',
    'Interesse: ' + data.topic,
    'Name: ' + data.name,
    'Unternehmen: ' + data.company,
    'E-Mail: ' + data.email
  ].join('\n');
  draft.value = body;
  const url = mailto + '?subject=' + encodeURIComponent(subject) +
    '&body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n'));
  // Long mailto URLs can be truncated by external mail clients.
  openMail.hidden = url.length > 1900;
  if (openMail.hidden) openMail.removeAttribute('href');
  else openMail.href = url;
  copyHint.textContent = (openMail.hidden ? 'Für diesen langen Entwurf ' : 'Falls sich kein E-Mail-Programm öffnet, ') +
    'kopieren Sie den Text und senden Sie ihn an ' + address + '.';
  result.hidden = false;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending || contactSubmit.disabled) return;
  resetDraft();
  const data = {};
  for (const [key, limit] of Object.entries(limits)) {
    const field = form.elements.namedItem(key);
    data[key] = field.value.trim();
    if (!data[key] || data[key].length > limit) {
      field.setCustomValidity(data[key] ? 'Bitte verwenden Sie höchstens ' + limit + ' Zeichen.' : 'Bitte füllen Sie dieses Feld aus.');
      field.reportValidity();
      return;
    }
  }
  data.website = form.elements.website.value;
  if (!direct) {
    prepareDraft(data);
    (openMail.hidden ? draft : openMail).focus();
    return;
  }

  sending = true;
  const fields = form.querySelectorAll('input, select, textarea, button[type="submit"]');
  fields.forEach(field => { field.disabled = true; });
  contactSubmit.textContent = 'Anfrage wird gesendet …';
  contactStatus.dataset.state = 'error';
  let error = 'Der Versand konnte nicht bestätigt werden. Wir senden Ihre Anfrage nicht automatisch erneut. Sie können uns direkt per E-Mail kontaktieren.';
  try {
    const response = await fetch(endpoint, {
      method: 'POST', mode: 'same-origin', redirect: 'error',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(data), signal: AbortSignal.timeout(45000)
    });
    if (response.status === 200 && (await response.json()).ok === true) {
      form.reset();
      contactStatus.dataset.state = 'success';
      contactStatus.textContent = 'Vielen Dank! Unser Mailserver hat Ihre Anfrage angenommen.';
      return;
    }
    if (response.status === 400) {
      error = 'Bitte prüfen Sie Ihre Eingaben und korrigieren Sie die Anfrage vor dem erneuten Senden.';
    } else if (response.status === 429) {
      error = 'Zu viele Anfragen in kurzer Zeit. Versuchen Sie es später noch einmal oder schreiben Sie uns direkt per E-Mail.';
    }
  } catch {
    // A disconnected client cannot tell whether the mail server already accepted the message.
  } finally {
    sending = false;
    fields.forEach(field => { field.disabled = false; });
    contactSubmit.textContent = 'Anfrage senden';
  }
  contactStatus.textContent = error;
  prepareDraft(data);
});
document.getElementById('copyDraft').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(draft.value);
    feedback.textContent = 'Text kopiert. Sie können ihn jetzt in Ihre E-Mail einfügen.';
  } catch {
    draft.select();
    feedback.textContent = 'Bitte kopieren Sie den markierten Text manuell.';
  }
});
checkContact();
document.querySelectorAll('[data-dialog]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.dialog).showModal());
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
