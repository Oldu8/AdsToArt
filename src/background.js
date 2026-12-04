import {
  WHITELIST,
  normalizeDomain,
} from './content_script/defaultWhiteList.js';

const AD_RULESET_ID = 'ad_blocking_rules';
// Dynamic rule that switches network blocking off on whitelisted sites.
const WHITELIST_RULE_ID = 1;

async function applyBlocking(enabled) {
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    enabled
      ? { enableRulesetIds: [AD_RULESET_ID] }
      : { disableRulesetIds: [AD_RULESET_ID] }
  );
}

// allowAllRequests on the whitelisted page's frame lets every request in
// that tab through, including ones made from nested ad iframes. Its higher
// priority beats the static block rules (priority 1).
async function applyWhitelist(userWhitelist = []) {
  const domains = [
    ...new Set([...WHITELIST, ...userWhitelist].map(normalizeDomain)),
  ].filter(Boolean);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [WHITELIST_RULE_ID],
    addRules: domains.length
      ? [
          {
            id: WHITELIST_RULE_ID,
            priority: 100,
            action: { type: 'allowAllRequests' },
            condition: {
              requestDomains: domains,
              resourceTypes: ['main_frame', 'sub_frame'],
            },
          },
        ]
      : [],
  });
}

async function syncAll() {
  const [{ enabled = true }, { whitelist = [] }] = await Promise.all([
    chrome.storage.sync.get(['enabled']),
    chrome.storage.local.get(['whitelist']),
  ]);
  await Promise.all([applyBlocking(enabled), applyWhitelist(whitelist)]);
}

chrome.runtime.onInstalled.addListener(syncAll);
chrome.runtime.onStartup.addListener(syncAll);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && 'enabled' in changes) {
    applyBlocking(changes.enabled.newValue ?? true);
  }
  if (area === 'local' && 'whitelist' in changes) {
    applyWhitelist(changes.whitelist.newValue || []);
  }
});
