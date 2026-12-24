export const HIDDEN_ATTR = 'data-aa-hidden';

function viewport() {
  return {
    vw: window.innerWidth || document.documentElement.clientWidth,
    vh: window.innerHeight || document.documentElement.clientHeight,
  };
}

// Fixed/sticky element with a high z-index covering >40% of the viewport
// in both axes: a modal or interstitial, which we hide instead of replacing.
export function isModalOrPopup(element, style = window.getComputedStyle(element)) {
  if (style.position !== 'fixed' && style.position !== 'sticky') return false;
  const zIndex = parseInt(style.zIndex, 10);
  if (isNaN(zIndex) || zIndex <= 100) return false;
  const rect = element.getBoundingClientRect();
  const { vw, vh } = viewport();
  if (!vw || !vh || (rect.width === 0 && rect.height === 0)) return false;
  return rect.width / vw > 0.4 && rect.height / vh > 0.4;
}

// Fixed siblings covering >70% of the viewport (modal backdrops).
// Read-only: returns the elements so hiding can happen in the write phase.
export function findBackdrops(element) {
  const parent = element.parentElement;
  if (!parent) return [];
  const { vw, vh } = viewport();
  if (!vw || !vh) return [];
  return Array.from(parent.children).filter((sibling) => {
    if (sibling === element) return false;
    if (window.getComputedStyle(sibling).position !== 'fixed') return false;
    const r = sibling.getBoundingClientRect();
    return r.width / vw > 0.7 && r.height / vh > 0.7;
  });
}

// Hidden through an attribute matched by our stylesheet
// ([data-aa-hidden] { display: none !important }), so ad scripts that
// reset element.style.display cannot bring the ad back.
// Returns a function that puts the element back as it was.
export function hideElement(element) {
  if (element.hasAttribute(HIDDEN_ATTR)) return () => {};
  const value = element.style.getPropertyValue('display');
  const priority = element.style.getPropertyPriority('display');
  element.setAttribute(HIDDEN_ATTR, '');
  element.style.setProperty('display', 'none', 'important');
  return () => {
    element.removeAttribute(HIDDEN_ATTR);
    if (value) element.style.setProperty('display', value, priority);
    else element.style.removeProperty('display');
    if (!element.getAttribute('style')) element.removeAttribute('style');
  };
}
