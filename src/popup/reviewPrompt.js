// When the popup asks for a Web Store review. Pure rules, no chrome API.
//
// chrome.storage.local:
//   activeDays  days the extension was used while switched on (counted in analytics.js)
//   review      { shown: popups that had the request, done: true after a click or ✕ }

export const REVIEW_URL =
  'https://chromewebstore.google.com/detail/alpohojajpjbipfojbinjjpgnbcfccce/reviews';

const MIN_DAYS = 5;
const MAX_SHOWN = 3;

// Never on a page where the art is off or paused: that is the wrong moment.
export function shouldAsk({ activeDays = 0, review = {}, working }) {
  return Boolean(working) && !review.done && activeDays >= MIN_DAYS && (review.shown ?? 0) < MAX_SHOWN;
}

export const afterShown = (review = {}) => ({ ...review, shown: (review.shown ?? 0) + 1 });
export const afterAnswer = (review = {}) => ({ ...review, done: true });
