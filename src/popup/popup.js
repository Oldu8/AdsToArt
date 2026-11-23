const DEFAULT_SET = 'set_space';

const toggle = document.getElementById('toggle');
const imageOptions = document.querySelectorAll('input[name="image-set"]');

toggle.addEventListener('change', () => {
  chrome.storage.sync.set({ enabled: toggle.checked });
});

imageOptions.forEach((option) => {
  option.addEventListener('change', () => {
    chrome.storage.sync.set({ selectedSet: option.value });
  });
});

chrome.storage.sync.get(['enabled', 'selectedSet'], (result) => {
  toggle.checked = result.enabled ?? true;
  const selectedSet = result.selectedSet || DEFAULT_SET;
  const selectedOption = document.querySelector(
    `input[name="image-set"][value="${selectedSet}"]`
  );
  if (selectedOption) selectedOption.checked = true;
});

const tabs = [
  ['select-set-tab', 'select-set-screen'],
  ['whitelist-tab', 'whitelist-screen'],
];

tabs.forEach(([tabId]) => {
  document.getElementById(tabId).addEventListener('click', () => {
    tabs.forEach(([otherTab, otherScreen]) => {
      const active = otherTab === tabId;
      document.getElementById(otherTab).classList.toggle('active', active);
      document.getElementById(otherScreen).classList.toggle('active', active);
    });
  });
});
