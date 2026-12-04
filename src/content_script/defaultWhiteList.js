// Domains where the extension never touches the page (and DNR blocking is off).
export const WHITELIST = [
  'docs.google.com',
  'adsmanager.facebook.com',
  'ads.google.com',
  // Video-ad replacement breaks the Twitch player.
  'twitch.tv',
];

// Turn user input ("https://www.Example.com/path", "example.com") into a bare
// lowercase hostname without "www.". Returns '' when the input is not a domain.
export function normalizeDomain(input) {
  if (typeof input !== 'string') return '';
  const raw = input.trim().toLowerCase();
  if (!raw) return '';
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return url.hostname.replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return '';
  }
}

// True when hostname equals a listed domain or is its subdomain.
// "dropbox.com" does NOT match "x.com"; "m.twitch.tv" matches "twitch.tv".
export function isHostWhitelisted(hostname, domains) {
  const host = normalizeDomain(hostname);
  if (!host) return false;
  return domains.some((entry) => {
    const domain = normalizeDomain(entry);
    return domain && (host === domain || host.endsWith(`.${domain}`));
  });
}
