'use strict';

const card = document.querySelector('.private-envelope');
const tiles = [...card.querySelectorAll('.envelope-tile')];
const heading = document.querySelector('#envelope-title');
const message = document.querySelector('#envelope-message');
const recipient = document.querySelector('#recipient');
const button = document.querySelector('#envelope-action');
const api = document.querySelector('meta[name="envelope-api"]').content;
const hash = location.hash.slice(1);
const sharedLink = /^([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{32})$/.exec(hash);
const legacyLink = /\/konvert-([A-Za-z0-9_-]{16})\.html$/.exec(location.pathname);
const id = sharedLink?.[1] ?? legacyLink?.[1];
const key = sharedLink?.[2] ?? hash;
const attemptStorageKey = 'ladies-secret-santa:gift:pending:' + id;
let pendingInMemory;
let useBrowserStorage = true;
let action;

if (legacyLink && /^[A-Za-z0-9_-]{32}$/.test(key)) {
  history.replaceState(null, '', './#' + id + '.' + key);
}

function show(state, title, copy, buttonLabel, nextAction) {
  card.dataset.state = state;
  heading.textContent = title;
  message.textContent = copy;
  button.textContent = buttonLabel ?? '';
  button.hidden = !nextAction;
  action = nextAction;
}

async function request(operation, details = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(api + '/api/envelope/' + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, key, ...details }),
      signal: controller.signal,
    });
    if (response.status === 404) return null;
    if (response.status === 409) return { opened: true };
    if (!response.ok) throw new Error('Request failed');
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function pendingAttempt() {
  if (useBrowserStorage) {
    try {
      return localStorage.getItem(attemptStorageKey);
    } catch {
      useBrowserStorage = false;
    }
  }
  return pendingInMemory;
}

function rememberAttempt(value) {
  pendingInMemory = value;
  if (!useBrowserStorage) return;
  try {
    if (value) localStorage.setItem(attemptStorageKey, value);
    else localStorage.removeItem(attemptStorageKey);
  } catch {
    useBrowserStorage = false;
  }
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
    const owner = data.owner;
    tiles.forEach(tile => { tile.classList.toggle('is-personal', tile.dataset.owner === owner); });
    const pending = pendingAttempt();
    if (data.opened && !pending) {
      showOpened();
      return;
    }
    if (pending) {
      show('ready', owner + ', твой конверт', 'Если имя не загрузилось, здесь можно продолжить попытку.', 'Продолжить открытие', openEnvelope);
      return;
    }
    show('ready', owner + ', твой конверт', 'Запомни имя после открытия. Конверт открывается один раз.', 'Открыть конверт', openEnvelope);
  } catch {
    show('error', 'Конверт не загрузился', 'Проверь интернет и повтори загрузку.', 'Повторить', loadEnvelope);
  }
}

async function revealEnvelope() {
  const attempt = pendingAttempt() ?? crypto.randomUUID();
  rememberAttempt(attempt);
  const data = await request('open', { attempt });
  if (!data || data.opened) {
    rememberAttempt(null);
    showOpened();
    return;
  }
  if (typeof data.recipient !== 'string' || !data.recipient) throw new Error('Missing recipient');

  recipient.textContent = data.recipient;
  recipient.hidden = false;
  show('revealed', 'Ты готовишь подарок для', 'Запомни имя и скрой его, когда закончишь.', 'Скрыть имя', showOpened);
  rememberAttempt(null);
  recipient.focus();
}

async function openEnvelope() {
  try {
    if (navigator.locks) await navigator.locks.request(attemptStorageKey, revealEnvelope);
    else await revealEnvelope();
  } catch {
    show('error', 'Имя не загрузилось', 'Проверь интернет и повтори открытие в этом браузере.', 'Повторить открытие', openEnvelope);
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
window.addEventListener('hashchange', () => location.reload());
window.addEventListener('pagehide', () => {
  if (card.dataset.state === 'revealed') showOpened();
});
