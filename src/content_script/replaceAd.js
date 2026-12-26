import { getUrlForImage } from './functions.js';
import { pickImage } from './imagePicker.js';
import { createQuiz, QUIZ_CSS } from './quizPanel.js';
import { createRating, RATING_CSS } from './ratingPanel.js';
import { pictureId } from '../rating/ratingLogic.js';

export const REPLACED_ATTR = 'data-aa-replaced';
// Custom tag: site rules like `div { ... }` or `img { ... }` never match it,
// and the image lives in a closed shadow root, isolated from page CSS.
const FRAME_TAG = 'adstoart-frame';

const FRAME_CSS = `
  .frame {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: rgba(128, 128, 128, 0.12);
  }
  img {
    position: absolute;
    display: block;
    user-select: none;
    -webkit-user-drag: none;
  }
  /* "cover": the image fills the slot, cropped slightly at the edges. */
  .fg {
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.25s ease-out;
  }
  .fg.loaded { opacity: 1; }
  /* "fill": the whole image over a blurred, darkened copy of itself. */
  .bg { display: none; }
  .fill .bg {
    display: block;
    inset: -10%;
    width: 120%;
    height: 120%;
    object-fit: cover;
    filter: blur(16px) saturate(1.15) brightness(0.7);
  }
  .fill .fg {
    object-fit: contain;
    filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.35));
  }
  .pixelated img.fg { image-rendering: pixelated; }
  .close {
    all: initial;
    position: absolute;
    top: 6px;
    right: 6px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    font: 12px/20px system-ui, sans-serif;
    text-align: center;
    cursor: pointer;
    opacity: 0.55;
    transition: opacity 0.15s;
  }
  :host(:hover) .close, .close:focus-visible { opacity: 1; }
`;

function hostStyle(width, height) {
  return [
    'display:block',
    'position:relative',
    `width:${Math.round(width)}px`,
    'max-width:100%',
    `height:${Math.round(height)}px`,
    'margin:0 auto',
    'padding:0',
    'border:0',
    'float:none',
    'box-sizing:border-box',
    'overflow:hidden',
    'visibility:visible',
    'opacity:1',
    'transform:none',
  ]
    .map((rule) => `${rule} !important`)
    .join(';');
}

function makeImage(className) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  // Not 'async': Chrome then sometimes never paints the 2x files (blank frame).
  img.decoding = 'sync';
  img.loading = 'lazy';
  img.draggable = false;
  return img;
}

// Build the art frame that is inserted in place of an ad.
// `show(setName)` (re)picks the image for the frame size — also used when
// the user switches sets.
export function createArtFrame({ width, height }) {
  const host = document.createElement(FRAME_TAG);
  host.setAttribute(REPLACED_ATTR, '');
  host.style.cssText = hostStyle(width, height);

  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = FRAME_CSS + QUIZ_CSS + RATING_CSS;

  const frame = document.createElement('div');
  frame.className = 'frame';
  const bg = makeImage('bg');
  const fg = makeImage('fg');
  fg.addEventListener('load', () => fg.classList.add('loaded'));
  frame.append(bg, fg);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Hide image');
  close.addEventListener('click', () => host.remove());

  // The frame can end up inside an ad's <a href>; never let a click
  // on the art navigate to the advertiser or trigger site handlers.
  host.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  shadow.append(style, frame, close);

  const quiz = createQuiz(shadow, { width, height });
  const rating = createRating(shadow, { width, height });

  function show(setName) {
    const { set, file, art, mode, pixelated } = pickImage(setName, width, height);
    const src = getUrlForImage(file, set);
    frame.classList.toggle('fill', mode === 'fill');
    frame.classList.toggle('pixelated', pixelated);
    fg.classList.remove('loaded');
    fg.src = src;
    // Same URL: the browser fetches and decodes it once for both.
    if (mode === 'fill') bg.src = src;
    else bg.removeAttribute('src');
    quiz.setArt(art);
    rating.setPicture(pictureId({ set, file, art }));
  }

  return { host, show };
}
