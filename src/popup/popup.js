import {
  WHITELIST,
  isHostWhitelisted,
  normalizeDomain,
} from '../content_script/defaultWhiteList.js';
import quiz from '../quiz/questions.json';
import { score } from '../quiz/quizLogic.js';
import { REVIEW_URL, afterAnswer, afterShown, shouldAsk } from './reviewPrompt.js';

const DEFAULT_SET = 'set_space';
const SETS = [
  { id: 'set_space', name: 'Space' },
  { id: 'set_cats', name: 'Cats' },
  { id: 'set_flower', name: 'Dark flowers', preview: 'preview.webp' },
  { id: 'set_pixel', name: 'Pixel art', preview: 'preview.webp' },
  { id: 'set_painting', name: 'Paintings', preview: 'preview.webp' },
  { id: 'set_animals', name: 'Animals', preview: 'preview.webp' },
  { id: 'set_city', name: 'Night city', preview: 'preview.webp' },
  { id: 'set_mix', name: 'Mix', preview: 'preview.webp' },
];

const $ = (id) => document.getElementById(id);

// Anonymous usage events go through the background (it alone sends them,
// and only if the user left "Share anonymous usage stats" on).
function track(name, params) {
  chrome.runtime?.sendMessage?.({ type: 'aa:track', name, params })?.catch(() => {});
}
const imageUrl = (setId, file) => `../../images/${setId}/${file}`;

const state = {
  enabled: true,
  setId: DEFAULT_SET,
  whitelist: [],
  tabDomain: '',
};

// ---------- rendering ----------

function renderSets() {
  const container = $('sets');
  container.replaceChildren(
    ...SETS.map((set) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cartridge';
      button.setAttribute('role', 'radio');
      button.dataset.set = set.id;
      const img = document.createElement('img');
      img.src = imageUrl(set.id, 'thumbnail.webp');
      img.alt = '';
      const label = document.createElement('span');
      label.textContent = set.name;
      button.append(img, label);
      button.addEventListener('click', () => selectSet(set.id));
      return button;
    })
  );
}

function renderRivets() {
  const port = $('port');
  for (let i = 0; i < 12; i++) {
    const rivet = document.createElement('span');
    rivet.className = 'rivet';
    rivet.style.setProperty('--a', `${i * 30}deg`);
    port.append(rivet);
  }
}

function renderSelection(animate) {
  const index = Math.max(0, SETS.findIndex((s) => s.id === state.setId));
  const set = SETS[index];
  document.querySelectorAll('.cartridge').forEach((el) => {
    const checked = el.dataset.set === set.id;
    el.setAttribute('aria-checked', String(checked));
    el.tabIndex = checked ? 0 : -1;
  });
  const hero = $('hero');
  $('preview').src = imageUrl(set.id, set.preview ?? 'default_v1.webp');
  $('preview-name').textContent = set.name;
  $('set-num').textContent = String(index + 1).padStart(2, '0');
  $('set-total').textContent = String(SETS.length).padStart(2, '0');
  if (animate) {
    hero.classList.remove('swap');
    void hero.offsetWidth; // restart the animation
    hero.classList.add('swap');
  }
}

function isPaused() {
  return (
    Boolean(state.tabDomain) &&
    isHostWhitelisted(state.tabDomain, [...WHITELIST, ...state.whitelist])
  );
}

function isBuiltInPause() {
  return (
    Boolean(state.tabDomain) && isHostWhitelisted(state.tabDomain, WHITELIST)
  );
}

function renderStatus() {
  const shell = document.querySelector('.shell');
  const paused = isPaused();
  shell.classList.toggle('off', !state.enabled);
  shell.classList.toggle('paused', state.enabled && paused);

  // Chip: one word. LCD: the site it applies to (full sentence for screen readers).
  let word;
  let line;
  if (!state.enabled) {
    word = 'Off';
    line = 'off everywhere';
  } else {
    word = paused ? 'Paused' : 'Active';
    line = state.tabDomain || 'this page';
  }
  $('status-chip').textContent = word;
  $('status-text').textContent = line;
  $('status-text').setAttribute(
    'aria-label',
    state.enabled ? `${word} on ${line}` : 'Off on all sites'
  );

  $('toggle').checked = state.enabled;

  // "This page" row in the Sites tab
  const action = $('site-action');
  if (!state.tabDomain) {
    $('site-domain').textContent = 'This page';
    $('site-note').textContent = 'Browser pages can’t be paused';
    action.hidden = true;
  } else {
    $('site-domain').textContent = state.tabDomain;
    action.hidden = false;
    if (isBuiltInPause()) {
      $('site-note').textContent = 'Always paused: art breaks this site';
      action.hidden = true;
    } else if (paused) {
      $('site-note').textContent = 'Paused. Ads here are left alone';
      action.textContent = 'Resume';
    } else {
      $('site-note').textContent = 'Ads here are replaced with art';
      action.textContent = 'Pause here';
    }
  }
}

function renderWhitelist() {
  const list = $('whitelist-list');
  list.replaceChildren(
    ...state.whitelist.map((domain) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = domain;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = 'Resume';
      remove.setAttribute('aria-label', `Resume art on ${domain}`);
      remove.addEventListener('click', () => removeSite(domain));
      li.append(name, remove);
      return li;
    })
  );
  $('whitelist-empty').hidden = state.whitelist.length > 0;
}

// Titles stay hidden until the artist question is answered, so the list gives nothing away.
function renderQuiz(answers) {
  const { right, wrong, paintings } = score(quiz, answers);
  $('quiz-right').textContent = String(right);
  $('quiz-wrong').textContent = String(wrong);
  // Started pictures first: the list scrolls.
  const started = ({ revealed, solved }) => Number(revealed || solved > 0);
  paintings.sort((a, b) => started(b) - started(a));
  $('quiz-list').replaceChildren(
    ...paintings.map(({ title, revealed, solved, total }) => {
      const li = document.createElement('li');
      li.classList.toggle('done', solved === total);
      const name = document.createElement('span');
      name.textContent = revealed ? title : 'Mystery picture';
      name.title = name.textContent;
      name.classList.toggle('muted', !revealed);
      const count = document.createElement('b');
      count.textContent = `${solved}/${total}`;
      li.append(name, count);
      return li;
    })
  );
  $('quiz-empty').hidden = right + wrong > 0;
}

// The review request takes the place of the support line, so the popup stays the same height.
function showReview(visible) {
  $('review').hidden = !visible;
  $('support').hidden = visible;
}

function askForReview({ activeDays, review }) {
  const working = state.enabled && Boolean(state.tabDomain) && !isPaused();
  if (!shouldAsk({ activeDays, review, working })) return;
  const answer = () => {
    chrome.storage.local.set({ review: afterAnswer(review) });
    showReview(false);
  };
  $('review-link').href = REVIEW_URL;
  $('review-link').addEventListener('click', answer);
  $('review-close').addEventListener('click', answer);
  chrome.storage.local.set({ review: afterShown(review) });
  showReview(true);
}

function render() {
  renderSelection(false);
  renderStatus();
  renderWhitelist();
}

// ---------- actions ----------

function selectSet(setId) {
  if (setId === state.setId) return;
  state.setId = setId;
  renderSelection(true);
  chrome.storage.sync.set({ selectedSet: setId });
  track('set_select', { set: setId });
}

function saveWhitelist(next) {
  state.whitelist = next;
  renderWhitelist();
  renderStatus();
  chrome.storage.local.set({ whitelist: next });
}

function addSite(domain) {
  if (!domain || state.whitelist.includes(domain)) return;
  saveWhitelist([...state.whitelist, domain]);
}

function removeSite(domain) {
  saveWhitelist(state.whitelist.filter((d) => d !== domain));
}

// Resume removes every user entry that covers this page
// (e.g. both "example.com" and "news.example.com").
function toggleThisSite() {
  if (!state.tabDomain) return;
  if (isPaused()) {
    saveWhitelist(
      state.whitelist.filter((d) => !isHostWhitelisted(state.tabDomain, [d]))
    );
    track('site_resume');
  } else {
    addSite(state.tabDomain);
    track('site_pause');
  }
}

// ---------- wiring ----------

$('toggle').addEventListener('change', (event) => {
  state.enabled = event.target.checked;
  renderStatus();
  chrome.storage.sync.set({ enabled: state.enabled });
  track('toggle', { enabled: state.enabled ? 'on' : 'off' });
});

$('stats').addEventListener('change', (event) => {
  chrome.storage.sync.set({ analytics: event.target.checked });
});

$('quiz-on').addEventListener('change', (event) => {
  chrome.storage.sync.set({ quiz: event.target.checked });
});

$('site-action').addEventListener('click', toggleThisSite);

$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('manual-input');
  const domain = normalizeDomain(input.value);
  if (!domain || !domain.includes('.')) {
    input.setAttribute('aria-invalid', 'true');
    input.placeholder = 'Enter a domain like example.com';
    input.value = '';
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  input.value = '';
  addSite(domain);
});

$('manual-input').addEventListener('input', (event) => {
  event.target.removeAttribute('aria-invalid');
});

$('about-btn').addEventListener('click', (event) => {
  const about = $('about');
  about.hidden = !about.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!about.hidden));
});

// Tabs with arrow-key support.
const tabs = [
  { tab: $('tab-sets'), panel: $('panel-sets'), key: 'sets' },
  { tab: $('tab-sites'), panel: $('panel-sites'), key: 'sites' },
  { tab: $('tab-quiz'), panel: $('panel-quiz'), key: 'quiz' },
];

function activateTab(key) {
  tabs.forEach(({ tab, panel, key: k }) => {
    const active = k === key;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  });
  document.querySelector('.tabs').dataset.active = key;
}

tabs.forEach(({ tab, key }, index) => {
  tab.addEventListener('click', () => activateTab(key));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    activateTab(next.key);
    next.tab.focus();
  });
});

// Arrow keys move through the set radiogroup.
$('sets').addEventListener('keydown', (event) => {
  const step = { ArrowRight: 1, ArrowDown: 4, ArrowLeft: -1, ArrowUp: -4 }[event.key];
  if (!step) return;
  event.preventDefault();
  const index = SETS.findIndex((s) => s.id === state.setId);
  const next = SETS[(index + step + SETS.length) % SETS.length];
  selectSet(next.id);
  document.querySelector(`.cartridge[data-set="${next.id}"]`).focus();
});

async function init() {
  renderRivets();
  renderSets();
  const [sync, local, tabsList] = await Promise.all([
    chrome.storage.sync.get(['enabled', 'selectedSet', 'analytics', 'quiz']),
    chrome.storage.local.get(['whitelist', 'quiz', 'activeDays', 'review']),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  state.enabled = sync.enabled ?? true;
  state.setId = SETS.some((s) => s.id === sync.selectedSet)
    ? sync.selectedSet
    : DEFAULT_SET;
  state.whitelist = local.whitelist || [];
  $('stats').checked = sync.analytics !== false;
  $('quiz-on').checked = sync.quiz !== false;
  renderQuiz(local.quiz || {});
  const url = tabsList[0]?.url || '';
  state.tabDomain = /^https?:/.test(url) ? normalizeDomain(url) : '';
  render();
  askForReview(local);
  track('popup_open');
}

init();
