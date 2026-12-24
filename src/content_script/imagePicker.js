// Not named manifest.json: the Web Store rejects packages with two manifests.
import manifest from '../../images/catalog.json';

const DEFAULT_SET = 'set_space';
// Up to this aspect mismatch the image is cropped to fill the slot
// (≤ ~23% of one side lost). Beyond it the whole image is shown over a
// blurred copy of itself, so there are never empty bars.
const COVER_LIMIT = Math.log(1.3);
// Images whose score is this close to the best one are equally good:
// pick among them for variety.
const SCORE_SLACK = 0.05;
// How much a low-resolution image is penalised, per e-fold of upscaling.
const LOW_RES_WEIGHT = 0.1;
// Sets with `anyResolution` skip that: small photos get picked as often as sharp ones.

const usage = new Map();

// Crops of one master (m3_r300x600, m3_r970x90) show the same picture, so they
// share a usage count: neighbouring slots get different pictures.
const pictureKey = (setName, file) =>
  `${setName}/${file.match(/^m\d+(?=_)/)?.[0] ?? file}`;

// The saved set may be gone (removed in an update): use the default one then.
const resolveSet = (setName) => (manifest[setName] ? setName : DEFAULT_SET);

// Choose the best image of the set for a slot of width×height CSS px.
// Returns { set, file, art, mode: 'cover' | 'fill', pixelated }.
export function pickImage(savedSet, width, height) {
  const setName = resolveSet(savedSet);
  const set = manifest[setName];
  const target = Math.log(width / height);
  const lowResWeight = set.anyResolution ? 0 : LOW_RES_WEIGHT;
  const neededWidth = width * (window.devicePixelRatio || 1);

  const scored = set.images.map((image) => {
    const distance = Math.abs(Math.log(image.w / image.h) - target);
    const upscale = Math.max(0, Math.log(neededWidth / image.w));
    return { image, distance, score: distance + lowResWeight * upscale };
  });
  const best = Math.min(...scored.map((s) => s.score));
  const pool = scored.filter((s) => s.score <= best + SCORE_SLACK);

  // Prefer images used least on this page, so neighbours differ.
  const useCount = (s) => usage.get(pictureKey(setName, s.image.file)) || 0;
  const minUse = Math.min(...pool.map(useCount));
  const fresh = pool.filter((s) => useCount(s) === minUse);
  const choice = fresh[Math.floor(Math.random() * fresh.length)];
  usage.set(pictureKey(setName, choice.image.file), minUse + 1);

  return {
    set: setName,
    file: choice.image.file,
    art: choice.image.art,
    mode: choice.distance <= COVER_LIMIT ? 'cover' : 'fill',
    pixelated: Boolean(set.pixelated),
  };
}
