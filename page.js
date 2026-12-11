'use strict';

const card = document.querySelector('.private-envelope');
const heading = document.querySelector('#envelope-title');
const message = document.querySelector('#envelope-message');
const recipient = document.querySelector('#recipient');
const button = document.querySelector('#envelope-action');
const id = /^\/konvert\/([A-Za-z0-9_-]{16})\/?$/.exec(location.pathname)?.[1]
  ?? /\/konvert-([A-Za-z0-9_-]{16})\.html$/.exec(location.pathname)?.[1];
const key = location.hash.slice(1);
const api = document.querySelector('meta[name="envelope-api"]')?.content ?? '';
let owner;
let attempt;
let action;

function show(state, title, copy, buttonLabel, nextAction) {
  card.dataset.state = state;
  heading.textContent = title;
  message.textContent = copy;
  button.textContent = buttonLabel ?? '';
  button.hidden = !nextAction;
  action = nextAction;
}

async function request(operation, details = {}) {
  const response = await fetch(api + '/api/envelope/' + operation, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, key, ...details }),
  });
  if (response.status === 404) return null;
  if (response.status === 409) return { opened: true };
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

function showOpened() {
  recipient.textContent = '';
  recipient.hidden = true;
  show('opened', 'Конверт уже открыт', 'Этот конверт можно открыть один раз.');
  heading.focus();
}

async function loadEnvelope() {
  if (!id || !/^[A-Za-z0-9_-]{32}$/.test(key)) {
    show('invalid', 'Нужна персональная ссылка', 'Открой ссылку на конверт, которую тебе прислали.');
    return;
  }
  try {
    const data = await request('status');
    if (!data) {
      show('invalid', 'Конверт не найден', 'Проверь, что открыла персональную ссылку целиком.');
      return;
    }
    owner = data.owner;
    if (data.opened) {
      showOpened();
      return;
    }
    show('ready', owner + ', это твой конверт', 'Открыть конверт можно один раз. Запомни имя после открытия.', 'Открыть конверт', openEnvelope);
  } catch {
    show('error', 'Конверт не загрузился', 'Проверь подключение к интернету и попробуй снова.', 'Повторить', loadEnvelope);
  }
}

async function openEnvelope() {
  attempt ??= crypto.randomUUID();
  try {
    const data = await request('open', { attempt });
    if (!data || data.opened) {
      showOpened();
      return;
    }
    recipient.textContent = data.recipient;
    recipient.hidden = false;
    show('revealed', 'Ты готовишь подарок для', 'Запомни имя и скрой его, когда закончишь.', 'Скрыть имя', showOpened);
    recipient.focus();
  } catch {
    show('error', 'Не удалось открыть конверт', 'Попробуй ещё раз. Имя в конверте останется тем же.', 'Повторить', openEnvelope);
  }
}

button.addEventListener('click', async () => {
  if (!action || button.disabled) return;
  button.disabled = true;
  try {
    await action();
  } finally {
    button.disabled = false;
  }
});
loadEnvelope();
window.addEventListener('pagehide', () => {
  if (card.dataset.state === 'revealed') showOpened();
});
