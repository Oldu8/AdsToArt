import { createArtFrame, REPLACED_ATTR } from './replaceAd.js';
import {
  HIDDEN_ATTR,
  findBackdrops,
  hideElement,
  isModalOrPopup,
} from './overlayUtils.js';

const MAX_WIDTH = 970;
const MAX_HEIGHT = 600;
// Height used when the slot collapsed to 0 (ad script blocked by DNR).
const FALLBACK_HEIGHT = 250;
// Below this the slot is a tracking pixel or a sliver: hide, don't replace.
const MIN_WIDTH = 40;
const MIN_HEIGHT = 20;
// Two candidates whose centres are this close are the same visual slot.
const DUPLICATE_DISTANCE = 50;
// A generic match with more text than this is an article or a widget, not an ad.
const MAX_AD_TEXT = 200;
const CONTENT_SELECTOR = 'article, main, h1, h2, form, input, video';
// When this many subtrees are queued, one document scan is cheaper.
const FULL_SCAN_THRESHOLD = 200;

const idle =
  window.requestIdleCallback?.bind(window) ||
  ((cb) => setTimeout(() => cb({ timeRemaining: () => 0 }), 50));

// Width available to the slot: the nearest ancestor that has a layout width.
function containerWidth(element) {
  let node = element.parentElement;
  while (node && node !== document.body) {
    if (node.clientWidth > 0) return node.clientWidth;
    node = node.parentElement;
  }
  return window.innerWidth || 0;
}

function centre(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function isNear(a, b) {
  return (
    Math.abs(a.x - b.x) < DUPLICATE_DISTANCE &&
    Math.abs(a.y - b.y) < DUPLICATE_DISTANCE
  );
}

export function createAdProcessor({
  inlineSelector,
  genericSelector,
  outOfPageSelector,
  overlaySelector,
  setName,
  onReplace,
}) {
  const slotSelector = `${inlineSelector},${genericSelector}`;
  const anySelector = `${slotSelector},${overlaySelector}`;
  let currentSet = setName;
  let running = false;
  let scheduled = false;
  const pending = new Set();
  let seen = new WeakSet();
  let frames = []; // { host, show }
  let undoHide = []; // functions that bring hidden elements back

  const mutationObserver = new MutationObserver((mutations) => {
    for (const { addedNodes } of mutations) {
      for (const node of addedNodes) {
        if (node.nodeType === 1 && !node.hasAttribute(REPLACED_ATTR)) {
          queue(node);
        }
      }
    }
  });

  // Elements that were hidden (display:none) when found: process them
  // once they get a layout box, instead of guessing a size for them.
  const resizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const waitsForHeight = isGenericOnly(target);
      if (
        target.isConnected &&
        target.getClientRects().length > 0 &&
        (!waitsForHeight || target.offsetHeight >= MIN_HEIGHT)
      ) {
        resizeObserver.unobserve(target);
        seen.delete(target);
        queue(target);
      }
    }
  });

  function isGenericOnly(element) {
    return !element.matches(inlineSelector) && element.matches(genericSelector);
  }

  // Class names like "ad-container" are sometimes used around real content.
  function hasContent(element) {
    return (
      element.matches(CONTENT_SELECTOR) ||
      element.querySelector(CONTENT_SELECTOR) !== null ||
      (element.innerText || '').trim().length > MAX_AD_TEXT
    );
  }

  function hide(element) {
    undoHide.push(hideElement(element));
  }

  function queue(node) {
    if (!running) return;
    pending.add(node);
    if (scheduled) return;
    scheduled = true;
    idle(flush, { timeout: 300 });
  }

  function collect(roots) {
    const found = new Set();
    const scan = (root) => {
      if (root.nodeType === 1 && root.matches(anySelector)) found.add(root);
      root.querySelectorAll(anySelector).forEach((el) => found.add(el));
      if (root.shadowRoot) scan(root.shadowRoot);
    };
    if (roots.length > FULL_SCAN_THRESHOLD) {
      scan(document);
    } else {
      roots.forEach((root) => root.isConnected && scan(root));
    }
    return found;
  }

  // Nested matches (e.g. div-gpt-ad > iframe#google_ads_iframe_…) are one
  // slot: always act on the outermost matching element.
  function outermost(element) {
    let top = element;
    let parent = element.parentElement?.closest(slotSelector);
    while (parent) {
      // A generic wrapper counts only if it holds the ad and nothing else.
      if (!isGenericOnly(parent) || (parent.offsetHeight >= MIN_HEIGHT && !hasContent(parent))) {
        top = parent;
      }
      parent = parent.parentElement?.closest(slotSelector);
    }
    return top;
  }

  // Read phase: measure everything first, without touching the DOM,
  // so the browser does not recompute layout between candidates.
  function plan(element, planned) {
    if (!element.isConnected || seen.has(element)) return null;
    if (element.closest(`[${HIDDEN_ATTR}]`)) return null;
    seen.add(element);

    const style = window.getComputedStyle(element);
    if (element.matches(overlaySelector) || isModalOrPopup(element, style)) {
      return { type: 'overlay', element, backdrops: findBackdrops(element) };
    }

    // Hidden by the site (e.g. a mobile-only slot on desktop): wait.
    if (style.display === 'none' || element.getClientRects().length === 0) {
      resizeObserver.observe(element);
      return null;
    }

    const rect = element.getBoundingClientRect();
    if (rect.height < MIN_HEIGHT && element.matches(outOfPageSelector)) {
      return { type: 'hide', element };
    }
    if (isGenericOnly(element)) {
      // An empty slot that takes no space stays as is until it grows.
      if (rect.height < MIN_HEIGHT) {
        resizeObserver.observe(element);
        return null;
      }
      if (hasContent(element)) return null;
    }

    const available = containerWidth(element);
    let width = rect.width || available;
    let height = rect.height || FALLBACK_HEIGHT;
    width = Math.min(width, available || width, MAX_WIDTH);
    height = Math.min(height, MAX_HEIGHT);

    if (width < MIN_WIDTH || height < MIN_HEIGHT) {
      return { type: 'hide', element };
    }

    const point = centre({ left: rect.left, top: rect.top, width, height });
    const duplicate =
      planned.some((job) => job.point && isNear(job.point, point)) ||
      frames.some(
        ({ host }) =>
          host.isConnected && isNear(centre(host.getBoundingClientRect()), point)
      );
    if (duplicate) return { type: 'hide', element };

    return { type: 'replace', element, width, height, point };
  }

  function apply(job) {
    if (!job.element.isConnected) return;
    if (job.type === 'overlay') {
      hide(job.element);
      job.backdrops.forEach(hide);
      return;
    }
    if (job.type === 'hide') {
      hide(job.element);
      return;
    }
    const frame = createArtFrame({ width: job.width, height: job.height });
    frame.show(currentSet);
    const { host } = frame;
    // Insert exactly where the ad was and keep the ad node hidden in the
    // DOM: ad scripts that still reference it keep working instead of
    // throwing or re-injecting a fresh ad somewhere else.
    job.element.before(host);
    hide(job.element);
    frames.push(frame);
    onReplace?.();
  }

  function flush() {
    scheduled = false;
    if (!running) return;
    const roots = [...pending];
    pending.clear();

    const candidates = new Set();
    collect(roots).forEach((el) => {
      candidates.add(el.matches(slotSelector) ? outermost(el) : el);
    });

    const jobs = [];
    candidates.forEach((element) => {
      const job = plan(element, jobs);
      if (job) jobs.push(job);
    });

    try {
      jobs.forEach(apply);
    } catch (error) {
      // "Extension context invalidated": the extension was reloaded or
      // updated while this page stayed open. Stop quietly.
      stop();
    }
  }

  function start() {
    if (running) return;
    running = true;
    mutationObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    queue(document.documentElement);
  }

  function stop() {
    running = false;
    pending.clear();
    mutationObserver.disconnect();
    resizeObserver.disconnect();
  }

  // Take the art away and bring the ads back, as if we were never here.
  function restore() {
    stop();
    frames.forEach(({ host }) => host.remove());
    undoHide.forEach((undo) => undo());
    frames = [];
    undoHide = [];
    seen = new WeakSet();
  }

  function setSet(name) {
    currentSet = name;
    frames.forEach((frame) => frame.host.isConnected && frame.show(name));
  }

  // Cheap rescan: picks up slots whose layout settled after load.
  function rescan() {
    queue(document.documentElement);
  }

  return { start, restore, setSet, rescan };
}
