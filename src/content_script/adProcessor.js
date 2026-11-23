import { createArtFrame, REPLACED_ATTR } from './replaceAd.js';
import { getImageName } from './getImageName.js';
import { getUrlForImage } from './functions.js';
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

export function createAdProcessor({ inlineSelector, overlaySelector, setName }) {
  const anySelector = `${inlineSelector},${overlaySelector}`;
  let currentSet = setName;
  let running = false;
  let scheduled = false;
  const pending = new Set();
  const seen = new WeakSet();
  const frames = []; // { host, img, imageName }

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
      if (target.isConnected && target.getClientRects().length > 0) {
        resizeObserver.unobserve(target);
        seen.delete(target);
        queue(target);
      }
    }
  });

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
    let parent = element.parentElement?.closest(inlineSelector);
    while (parent) {
      top = parent;
      parent = parent.parentElement?.closest(inlineSelector);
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
      hideElement(job.element);
      job.backdrops.forEach(hideElement);
      return;
    }
    if (job.type === 'hide') {
      hideElement(job.element);
      return;
    }
    const imageName = getImageName(job.width, job.height);
    const { host, img } = createArtFrame({
      width: job.width,
      height: job.height,
      imageName,
      setName: currentSet,
    });
    // Insert exactly where the ad was and keep the ad node hidden in the
    // DOM: ad scripts that still reference it keep working instead of
    // throwing or re-injecting a fresh ad somewhere else.
    job.element.before(host);
    hideElement(job.element);
    frames.push({ host, img, imageName });
  }

  function flush() {
    scheduled = false;
    if (!running) return;
    const roots = [...pending];
    pending.clear();

    const candidates = new Set();
    collect(roots).forEach((el) => {
      candidates.add(el.matches(inlineSelector) ? outermost(el) : el);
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

  function setSet(name) {
    currentSet = name;
    frames.forEach(({ img, imageName }) => {
      img.src = getUrlForImage(imageName, name);
    });
  }

  // Cheap rescan: picks up slots whose layout settled after load.
  function rescan() {
    queue(document.documentElement);
  }

  return { start, stop, setSet, rescan };
}
