import { getRandomImageName } from './functions.js';

// Real pixel sizes of the files in every images/set_* folder.
// Note: the names are historical — "ratio_2_1" is actually a tall 1:2 image
// and "ratio_4_3" is 6:5. Selection works from these sizes, not from names.
const IMAGE_SIZES = {
  ratio_10_1: [970, 90],
  ratio_8_1: [728, 90],
  ratio_6_5: [338, 280],
  ratio_4_3: [300, 250],
  ratio_1_1: [300, 300],
  ratio_2_1: [300, 600],
  ratio_1_3: [160, 600],
};

const VARIANTS = 4;

// Pick the image group whose aspect ratio is closest to the slot's.
// Distance is measured in log space so 2:1 vs 1:1 and 1:2 vs 1:1 are equal.
export function getRatio(width, height) {
  if (!(width > 0) || !(height > 0)) return 'default';
  const target = Math.log(width / height);
  let best = 'default';
  let bestDistance = Infinity;
  for (const [name, [w, h]] of Object.entries(IMAGE_SIZES)) {
    const distance = Math.abs(Math.log(w / h) - target);
    if (distance < bestDistance) {
      best = name;
      bestDistance = distance;
    }
  }
  return best;
}

export function getImageName(width, height) {
  const ratio = getRatio(width, height);
  // Square slots can use both square groups ("ratio_1_1" and "default"),
  // which doubles the variety.
  if (ratio === 'ratio_1_1' && Math.random() < 0.5) {
    return getRandomImageName('default', VARIANTS);
  }
  return getRandomImageName(ratio, VARIANTS);
}
