# AdsToArt privacy policy

_Last updated: December 2026_

AdsToArt replaces ads on web pages with images that ship inside the extension.
Everything it does on a page happens locally in your browser.

## What stays on your device

- The pages you visit, their addresses and their content. AdsToArt reads a page
  only to find ad slots and never sends any of it anywhere.
- Your settings (chosen art set, on/off) in Chrome sync storage, and your list
  of paused sites in local storage. Chrome syncs settings between your own
  devices; AdsToArt has no server.
- Your quiz answers, in local storage. They are never sent anywhere.
- Your picture ratings, in local storage. They are also part of the anonymous
  stats below, unless you turn those off.

## Anonymous usage stats

To learn how many people use AdsToArt and which features matter, the extension
sends a few anonymous events to Google Analytics 4 (Measurement Protocol):

| Event | Sent with it |
|---|---|
| `install`, `update` | extension version, previous version |
| `daily_active` (at most once a day) | chosen art set, on or off, how many sites are paused, how many ads were replaced |
| `popup_open`, `set_select`, `toggle`, `site_pause`, `site_resume` | the art set or on/off state where relevant |
| `rate_picture` (when you rate a picture with stars) | which AdsToArt picture, your score, your previous score |

Every event carries a random install id created by the extension (not linked
to your Google account or any other identity) and the extension version.

Never sent: website addresses or domains, page content, the names of paused
sites, your Google account, or anything you type.

Google receives the request from your browser, as with any web request.
See [how Google Analytics handles data](https://support.google.com/analytics/answer/6004245).

**Turn it off**: open the AdsToArt popup, click ⓘ and untick
"Share anonymous usage stats". Nothing is sent after that.
Ratings you give meanwhile stay on your device; if you turn the stats on again,
your current ratings are sent.

## Contact

Questions: open an issue at https://github.com/Oldu8/AdsToArt/issues
