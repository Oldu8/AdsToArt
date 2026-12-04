export function getUrlForImage(file, setName) {
  return chrome.runtime.getURL(`images/${setName}/${file}`);
}
