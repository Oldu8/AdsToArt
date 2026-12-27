// Anonymous usage stats via the GA4 Measurement Protocol (background only).
//
// Never sent: URLs, domains, page content, the paused-sites list.
// Sent: a random install id, the extension version and the events below.
// Off when the user unticks "Share anonymous usage stats" in the popup
// (storage.sync.analytics === false) or when the build has no credentials
// (GA_MEASUREMENT_ID / GA_API_SECRET, read from .env.analytics by webpack).

const MEASUREMENT_ID = process.env.GA_MEASUREMENT_ID;
const API_SECRET = process.env.GA_API_SECRET;
const ENDPOINT = 'https://www.google-analytics.com/mp/collect';
const SESSION_TTL_MS = 30 * 60 * 1000;

// Events the popup and content script may ask the background to send.
export const PAGE_EVENTS = new Set([
  'popup_open',
  'set_select',
  'toggle',
  'site_pause',
  'site_resume',
]);

export const configured = Boolean(MEASUREMENT_ID && API_SECRET);

async function allowed() {
  if (!configured) return false;
  const { analytics } = await chrome.storage.sync.get('analytics');
  return analytics !== false;
}

async function clientId() {
  const { cid } = await chrome.storage.local.get('cid');
  if (cid) return cid;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ cid: id });
  return id;
}

// GA4 needs a session id to put events into sessions; a new one after
// 30 minutes without events, like gtag does.
async function sessionId() {
  const now = Date.now();
  const { session } = await chrome.storage.session.get('session');
  const sid = session && now - session.last < SESSION_TTL_MS ? session.id : String(now);
  await chrome.storage.session.set({ session: { id: sid, last: now } });
  return sid;
}

export async function track(name, params = {}) {
  try {
    if (!(await allowed())) return;
    const body = {
      client_id: await clientId(),
      events: [
        {
          name,
          params: {
            session_id: await sessionId(),
            engagement_time_msec: 100,
            version: chrome.runtime.getManifest().version,
            ...params,
          },
        },
      ],
    };
    const url = `${ENDPOINT}?measurement_id=${encodeURIComponent(MEASUREMENT_ID)}&api_secret=${encodeURIComponent(API_SECRET)}`;
    await fetch(url, { method: 'POST', body: JSON.stringify(body) });
  } catch {
    // Offline or blocked: stats are best effort.
  }
}

// Ads replaced since the last daily_active event (a number, nothing else).
let counting = Promise.resolve();
export function countReplaced(count) {
  if (!Number.isFinite(count) || count <= 0) return counting;
  counting = counting.then(async () => {
    const { replaced = 0 } = await chrome.storage.local.get('replaced');
    await chrome.storage.local.set({ replaced: replaced + count });
  });
  return counting;
}

// One daily_active per calendar day (UTC): active users, chosen set, on/off.
let pinging = null;
export function dailyPing() {
  pinging ??= (async () => {
    await counting;
    const today = new Date().toISOString().slice(0, 10);
    const { lastPing, replaced = 0 } = await chrome.storage.local.get(['lastPing', 'replaced']);
    if (lastPing === today) return;
    await chrome.storage.local.set({ lastPing: today, replaced: 0 });
    const [{ enabled = true, selectedSet = 'set_space' }, { whitelist = [], activeDays = 0 }] = await Promise.all([
      chrome.storage.sync.get(['enabled', 'selectedSet']),
      chrome.storage.local.get(['whitelist', 'activeDays']),
    ]);
    // Never sent: only tells the popup when to ask for a review.
    if (enabled) await chrome.storage.local.set({ activeDays: activeDays + 1 });
    await track('daily_active', {
      set: selectedSet,
      enabled: enabled ? 'on' : 'off',
      paused_sites: whitelist.length,
      ads_replaced: replaced,
    });
  })().finally(() => {
    pinging = null;
  });
  return pinging;
}
