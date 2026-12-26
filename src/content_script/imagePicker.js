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

// Not a folder of pictures: every slot gets a picture from another set.
const MIX = 'set_mix';
const mixUsage = new Map();

// The saved set may be gone (removed in an update): use the default one then.
const resolveSet = (setName) => (manifest[setName] ? setName : DEFAULT_SET);

const randomOf = (list) => list[Math.floor(Math.random() * list.length)];

// The items with the lowest count, so neighbouring slots differ.
function leastUsed(list, count) {
  const min = Math.min(...list.map(count));
  return list.filter((item) => count(item) === min);
}

// Images of one set that fit the slot (nearly) equally well.
function bestImages(setName, width, height) {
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
  return scored.filter((s) => s.score <= best + SCORE_SLACK);
}

// Mix: the set used least on this page, among those with a picture that fills
// the slot. Odd sizes no set covers may use any of them.
function pickMixedSet(width, height) {
  const names = Object.keys(manifest);
  const fitting = names.filter((name) =>
    bestImages(name, width, height).some((s) => s.distance <= COVER_LIMIT)
  );
  const count = (name) => mixUsage.get(name) || 0;
  const name = randomOf(leastUsed(fitting.length ? fitting : names, count));
  mixUsage.set(name, count(name) + 1);
  return name;
}

// Choose the best image of the set for a slot of width×height CSS px.
// Returns { set, file, art, mode: 'cover' | 'fill', pixelated }.
export function pickImage(savedSet, width, height) {
  const setName =
    savedSet === MIX ? pickMixedSet(width, height) : resolveSet(savedSet);
  const count = (s) => usage.get(pictureKey(setName, s.image.file)) || 0;
  const choice = randomOf(leastUsed(bestImages(setName, width, height), count));
  usage.set(pictureKey(setName, choice.image.file), count(choice) + 1);

  return {
    set: setName,
    file: choice.image.file,
    art: choice.image.art,
    mode: choice.distance <= COVER_LIMIT ? 'cover' : 'fill',
    pixelated: Boolean(manifest[setName].pixelated),
  };
}
