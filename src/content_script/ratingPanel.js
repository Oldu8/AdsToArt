import { MAX_SCORE, withRating } from '../rating/ratingLogic.js';

// Smaller slots (320x50 and the like) have no room for five stars.
const MIN_WIDTH = 120;
const MIN_HEIGHT = 90;
// A double click on the badge must not pick the star that appears under it.
const CLICK_GUARD_MS = 400;
// Time to see the chosen stars before the row folds back into the badge.
const DONE_MS = 900;

const SVG = 'http://www.w3.org/2000/svg';
const STAR =
  'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z';

export const RATING_CSS = `
  .rate-open, .rate {
    position: absolute;
    z-index: 1;
    right: 8px;
    bottom: 8px;
    box-sizing: border-box;
    height: 28px;
    border-radius: 14px;
    background: rgba(24, 25, 28, 0.6);
    color: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  }
  .rate { display: flex; max-width: calc(100% - 16px); padding: 0 4px; background: #18191c; }
  .rate-open, .rate button {
    border: 0;
    margin: 0;
    padding: 5px;
    cursor: pointer;
  }
  .rate-open { width: 28px; opacity: 0.75; transition: opacity 0.15s; }
  :host(:hover) .rate-open, .rate-open:focus-visible { opacity: 1; }
  .rate button { flex: 0 1 28px; min-width: 0; padding: 5px 2px; background: none; color: #fff; }
  .rate-open svg, .rate svg {
    display: block;
    width: 100%;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linejoin: round;
  }
  .rate-open.on, .rate button.on { color: #ffc93c; }
  .rate-open.on svg, .rate button.on svg { fill: currentColor; }
  .rate-open:focus-visible, .rate button:focus-visible {
    outline: 2px solid #fff;
    outline-offset: -2px;
    border-radius: 14px;
  }
`;

function starButton(className, label, onClick) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.setAttribute('aria-label', label);
  node.title = label;
  // Built by hand: pages with Trusted Types reject innerHTML.
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', STAR);
  svg.append(path);
  node.append(svg);
  node.addEventListener('click', onClick);
  return node;
}

const stars = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;

async function readRatings() {
  return (await chrome.storage.local.get(['ratings'])).ratings ?? {};
}

// The star badge of one art frame; a click unfolds it into five stars.
// `setPicture(id)` is called whenever the frame shows another picture.
export function createRating(shadow, { width, height }) {
  const fits = width >= MIN_WIDTH && height >= MIN_HEIGHT;
  let picture = null;
  let node = null;
  let timer = 0;

  function mount(next) {
    clearTimeout(timer);
    node?.remove();
    node = next;
    if (node) shadow.append(node);
  }

  // The extension was updated while this page stayed open: the star goes away.
  const guarded = (action) => () => action().catch(() => mount(null));

  async function showBadge({ focus = false } = {}) {
    const current = picture;
    const score = (await readRatings())[current];
    if (current !== picture) return;
    const label = score ? `Your rating: ${stars(score)}` : 'Rate this picture';
    const badge = starButton(score ? 'rate-open on' : 'rate-open', label, guarded(open));
    mount(badge);
    if (focus) badge.focus({ preventScroll: true });
  }

  async function open() {
    const current = picture;
    let score = (await readRatings())[current] ?? 0;
    if (current !== picture) return;

    const row = document.createElement('div');
    row.className = 'rate';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Rate this picture');
    const shownAt = performance.now();
    let saving = false;

    const buttons = Array.from({ length: MAX_SCORE }, (_, i) =>
      starButton('', stars(i + 1), guarded(async () => {
        if (saving || performance.now() - shownAt < CLICK_GUARD_MS) return;
        saving = true;
        // Read again: another tab may have saved a rating meanwhile.
        const ratings = withRating(await readRatings(), current, i + 1);
        await chrome.storage.local.set({ ratings });
        saving = false;
        if (row !== node) return;
        score = ratings[current] ?? 0;
        paint(score);
        fold(DONE_MS);
      }))
    );
    const paint = (count) =>
      buttons.forEach((star, i) => {
        star.classList.toggle('on', i < count);
        star.setAttribute('aria-pressed', String(i + 1 === score));
      });
    const fold = (delay, options) => {
      clearTimeout(timer);
      timer = setTimeout(guarded(() => showBadge(options)), delay);
    };

    // The row opens under the cursor: light stars up only once it moves,
    // or an unrated picture would look like five stars.
    buttons.forEach((star, i) =>
      star.addEventListener('pointermove', () => {
        if (performance.now() - shownAt >= CLICK_GUARD_MS) paint(i + 1);
      })
    );
    row.addEventListener('pointerenter', () => clearTimeout(timer));
    row.addEventListener('pointerleave', () => {
      paint(score);
      fold(DONE_MS);
    });
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      fold(0, { focus: true });
    });
    row.append(...buttons);
    paint(score);
    mount(row);
    buttons[Math.max(0, score - 1)].focus({ preventScroll: true });
  }

  return {
    setPicture(next) {
      picture = fits ? next : null;
      mount(null);
      if (picture) guarded(showBadge)();
    },
  };
}
