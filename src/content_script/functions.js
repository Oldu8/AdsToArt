export function getUrlForImage(name, setName) {
  return chrome.runtime.getURL(`images/${setName}/${name}.png`);
}

export function getRandomImageName(baseName, count = 4) {
  const randomIndex = Math.floor(Math.random() * count) + 1;
  return `${baseName}_v${randomIndex}`;
}
