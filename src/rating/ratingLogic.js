// Pure rating rules: one score per picture and install.
// `ratings` is chrome.storage.local.ratings: { "<picture id>": 1..5 }.
// `sent` has the same shape: the scores the stats already know about.

export const MAX_SCORE = 5;

// All crops of one master are the same picture and share one rating.
export const pictureId = ({ set, file, art }) =>
  `${set}/${art ?? file.replace(/\.\w+$/, '')}`;

function withScore(scores, picture, score) {
  const { [picture]: _old, ...rest } = scores;
  return score ? { ...rest, [picture]: score } : rest;
}

// A new score replaces the old one; the same score again takes it back.
export const withRating = (ratings, picture, score) =>
  withScore(ratings, picture, ratings[picture] === score ? 0 : score);

export const withSent = (sent, { picture, score }) => withScore(sent, picture, score);

// Changes the stats have not seen yet. `previous` is the last score that was
// really sent (0 = none), so in a report
//   votes for N = events with score N − events with previous N
// counts every install once, however often it changed its mind.
export function pendingRatings(ratings, sent) {
  return [...new Set([...Object.keys(ratings), ...Object.keys(sent)])]
    .map((picture) => ({
      picture,
      score: ratings[picture] ?? 0,
      previous: sent[picture] ?? 0,
    }))
    .filter(({ score, previous }) => score !== previous);
}
