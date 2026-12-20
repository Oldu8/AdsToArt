import {
  inlineAdSelectors,
  overlayAdSelectors,
} from './content_script/adSelectors.js';
import { createAdProcessor } from './content_script/adProcessor.js';
import { HIDDEN_ATTR } from './content_script/overlayUtils.js';
import {
  WHITELIST,
  isHostWhitelisted,
} from './content_script/defaultWhiteList.js';

const DEFAULT_SET = 'set_space';
const inlineSelector = inlineAdSelectors.join(',');
const overlaySelector = overlayAdSelectors.join(',');

let processor = null;

// Count replaced ads and tell the background once things settle (a number
// only: no URL or domain). Used for the anonymous daily stats.
let replacedCount = 0;
let reportTimer = null;
function onReplace() {
  replacedCount++;
  clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    const count = replacedCount;
    replacedCount = 0;
    try {
      chrome.runtime.sendMessage({ type: 'aa:replaced', count }).catch(() => {});
    } catch {
      // Extension reloaded while the page stayed open.
    }
  }, 3000);
}
let earlyStyle = null;

// Injected at document_start, before the page paints: overlay ads never
// flash, inline ads stay invisible (but keep their size, so we can measure
// the slot) until they are replaced.
function injectStyle() {
  if (earlyStyle) return;
  earlyStyle = document.createElement('style');
  earlyStyle.textContent = [
    `[${HIDDEN_ATTR}]{display:none!important}`,
    `${overlaySelector}{display:none!important}`,
    `${inlineSelector}{visibility:hidden!important}`,
  ].join('\n');
  (document.head || document.documentElement).appendChild(earlyStyle);
}

function removeStyle() {
  earlyStyle?.remove();
  earlyStyle = null;
}

function onDomReady(callback) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
  } else {
    callback();
  }
}

function enable(setName) {
  injectStyle();
  if (!processor) {
    processor = createAdProcessor({ inlineSelector, overlaySelector, setName, onReplace });
  } else {
    processor.setSet(setName);
  }
  // Measuring before CSS is parsed gives wrong slot sizes: wait for the DOM.
  onDomReady(() => {
    processor.start();
    // Late slots (lazy ads, layout that settled after images loaded).
    window.addEventListener('load', () => processor?.rescan(), { once: true });
  });
}

function disable() {
  processor?.stop();
  removeStyle();
}

async function readSettings() {
  const [sync, local] = await Promise.all([
    chrome.storage.sync.get(['enabled', 'selectedSet']),
    chrome.storage.local.get(['whitelist']),
  ]);
  const whitelist = [...WHITELIST, ...(local.whitelist || [])];
  return {
    enabled: sync.enabled ?? true,
    setName: sync.selectedSet || DEFAULT_SET,
    whitelisted: isHostWhitelisted(location.hostname, whitelist),
  };
}

async function applySettings() {
  const { enabled, setName, whitelisted } = await readSettings();
  if (enabled && !whitelisted) enable(setName);
  else disable();
}

// Settings take effect live: switching the set swaps images in place,
// turning off or whitelisting stops further replacements.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.selectedSet && processor) {
    processor.setSet(changes.selectedSet.newValue || DEFAULT_SET);
  }
  if ((area === 'sync' && changes.enabled) || (area === 'local' && changes.whitelist)) {
    applySettings().catch(() => {});
  }
});

applySettings().catch(() => {});
