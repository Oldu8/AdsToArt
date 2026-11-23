import { getUrlForImage } from './functions.js';

export const REPLACED_ATTR = 'data-aa-replaced';
// Custom tag: site rules like `div { ... }` or `img { ... }` never match it,
// and the image lives in a closed shadow root, isolated from page CSS.
const FRAME_TAG = 'adstoart-frame';

const FRAME_CSS = `
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
    -webkit-user-drag: none;
  }
  button {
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
  :host(:hover) button, button:focus-visible { opacity: 1; }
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

// Build the art frame that is inserted in place of an ad.
// Returns the host element (to insert) and the <img> (to swap sets later).
export function createArtFrame({ width, height, imageName, setName }) {
  const host = document.createElement(FRAME_TAG);
  host.setAttribute(REPLACED_ATTR, '');
  host.style.cssText = hostStyle(width, height);

  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = FRAME_CSS;

  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.loading = 'lazy';
  img.draggable = false;
  img.src = getUrlForImage(imageName, setName);

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Hide image');
  close.addEventListener('click', () => host.remove());

  // The frame can end up inside an ad's <a href>; never let a click
  // on the art navigate to the advertiser or trigger site handlers.
  host.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  shadow.append(style, img, close);
  return { host, img };
}
