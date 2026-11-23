# AdsToArt — Project Reference for AI Assistants

## What This Project Is

**AdsToArt** is a Chrome extension (Manifest v3) that replaces detected advertisement elements on web pages with curated artwork images. Users choose a visual theme (Space, Cats, Flowers, Pixel Art, Paintings, Movies, Animals, Night City) and can whitelist domains where ads should be left alone.

The extension operates entirely client-side. No external API calls. No telemetry. The only remote I/O is Chrome's built-in `storage.sync` (user settings across devices) and `storage.local` (whitelist).

---

## Repository Layout

```
src/
  content.js                     # Content script entry point — injected into every page
  background.js                  # Service worker (minimal; logs install event)
  content_script/
    adSelectors.js               # ~60 CSS selectors for detecting ad elements
    adProcessor.js               # Detection pipeline: batching, measuring, dedup, apply
    replaceAd.js                 # Builds the shadow-DOM art frame
    overlayUtils.js              # Modal detection + hide helpers
    getImageName.js              # Maps ad dimensions → image variant name
    functions.js                 # Small helpers: shadow DOM search, URL builder, random picker
    defaultWhiteList.js          # Hard-coded domains always excluded
  popup/
    popup.html                   # Extension popup UI
    popup.js                     # Toggle + set selection → chrome.storage.sync
    popupWhitelist.js            # Whitelist CRUD UI → chrome.storage.local
    index.css                    # Popup styles (Lora font, flexbox, #007acc palette)
  fonts/                         # Lora variable font files

images/
  set_animals/ set_cats/ set_city/ set_flower/
  set_movies/ set_painting/ set_pixel/ set_space/
                                 # Each set contains files named like ratio_4_3_v2.png

build/                           # Webpack output — DO NOT edit directly
manifest.json                    # Extension manifest (v3)
package.json                     # npm scripts and devDeps (keep version in sync with manifest)
webpack.config.js                # Bundles src/content.js → build/content.bundle.js
```

---

## How the Extension Executes on a Page

```
manifest.json
  └─ content_scripts: <all_urls>, run_at: document_start
       └─ build/content.bundle.js

src/content.js (entry)
  1. read storage.sync {enabled, selectedSet} + storage.local {whitelist}
  2. isHostWhitelisted(hostname)  — exact domain or subdomain match
  3. enabled && !whitelisted:
       a. inject <style> immediately: overlay selectors → display:none,
          inline selectors → visibility:hidden (no ad flash, size kept)
       b. on DOMContentLoaded → processor.start(); rescan on window load
  4. storage.onChanged: set switch swaps images live; toggle/whitelist apply live

src/background.js (bundled)
  - enables/disables the static DNR ruleset with `enabled`
  - dynamic rule id 1: allowAllRequests for default + user whitelist domains
```

## Core Algorithm: `createAdProcessor` ([src/content_script/adProcessor.js](src/content_script/adProcessor.js))

- **MutationObserver** only queues added nodes; work runs batched in `requestIdleCallback`.
  >200 queued subtrees → one full-document scan instead.
- **Outermost match**: nested matches (div-gpt-ad > iframe) are one slot.
- **Read phase then write phase** — all measuring first, all DOM writes after (no layout thrash).
- Per candidate (`seen` WeakSet → processed once):
  - overlay selector or fixed modal (>40% viewport, z>100) → hide (+ backdrops)
  - hidden by site (`display:none`) → ResizeObserver, processed when it gets a box
  - size: rect, width 0 → container width; height 0 → 250 (DNR-blocked slot); caps 970×600
  - < 40×20 → hide (tracking pixel); centre within 50px of another frame → hide (duplicate)
  - else → `createArtFrame` inserted **before** the ad; ad stays in DOM with `data-aa-hidden`
- **Frame** ([replaceAd.js](src/content_script/replaceAd.js)): `<adstoart-frame data-aa-replaced>` with closed
  shadow root (img + close button), so page CSS can't touch it; clicks never reach ad links.
- **Image choice** ([getImageName.js](src/content_script/getImageName.js)): nearest aspect ratio (log distance)
  among real file sizes. File names are historical: `ratio_2_1` is 300×600 (tall), `ratio_4_3` is 300×250.

### Testing without loading the extension

`test/harness.html` runs the built bundle with a fake `chrome` API and covers the main cases
(see HOW_TO_TEST.md).

---

## Ad Selector Strategy

[src/content_script/adSelectors.js](src/content_script/adSelectors.js) contains ~60 selectors:

- **ID prefixes**: `#dclk-studio-creative`, `[id^="google_ads_iframe_"]`, `[id^="yandex_rtb"]`
- **Class names**: `.adsbygoogle`, `.advertisement-block`, `.bannerAd`
- **Data attributes**: `[data-google-query-id]`, `[data-ad-client]`
- **Iframe src patterns**: `googlesyndication.com`, `trafmag`, `adtelligent.com`

Add new selectors to this array — the rest of the pipeline picks them up automatically.

---

## Image Sets

Each set lives in `images/set_<name>/` and must contain images named by ratio + variant:

```
ratio_1_1_v1.png … ratio_1_1_v4.png
ratio_4_3_v1.png … ratio_4_3_v4.png
ratio_6_5_v1.png … ratio_6_5_v4.png
ratio_1_3_v1.png … ratio_1_3_v4.png
ratio_2_1_v1.png … ratio_2_1_v4.png
ratio_10_1_v1.png … ratio_10_1_v4.png
ratio_8_1_v1.png … ratio_8_1_v4.png
default_v1.png … default_v4.png
```

`manifest.json` must list the set folder under `web_accessible_resources` for `chrome.runtime.getURL` to work.

---

## Popup UI

Two tabs managed entirely in memory with class toggling — no routing library.

- **Select Set tab**: `popup.js` reads/writes `chrome.storage.sync` for `enabled` (bool) and `selectedSet` (string).
- **Whitelist tab**: `popupWhitelist.js` reads/writes `chrome.storage.local` for `whitelist` (string array of domains).

Settings changes take effect on the **next page load** — the content script reads storage only once at injection time.

---

## Build System

```bash
npm run build         # development build (source maps)
npm run build:prod    # production build (minified)
npm run release:patch # bumps patch version + prod build
```

Webpack entries: content, background and both popup scripts are bundled (they share `defaultWhiteList.js`).  
popup.html, CSS, fonts and dnr_rules.json are copied by `CopyWebpackPlugin`.

Load unpacked from the **repo root** in `chrome://extensions` (manifest points into `build/`).

---

## Key Invariants to Preserve

1. **Selectors must be specific** — every inline selector is also hidden by CSS at document_start.
2. **`data-aa-replaced`** marks our frames (observer ignores them); **`data-aa-hidden`** marks hidden ads (CSS keeps them hidden).
3. **Image file naming** must follow `<ratio>_v<1-4>.png` exactly — `getImageName.js` generates names; the files must match.
4. **`web_accessible_resources`** in `manifest.json` must include every image folder — otherwise `chrome.runtime.getURL` returns a blocked URL.
5. **`chrome.storage.sync`** is for settings; **`chrome.storage.local`** is for the whitelist. Don't cross these.

---

## Known Issues / Tech Debt

| Issue | Location | Notes |
|---|---|---|
| Letterboxing on unusual slot ratios | `getImageName.js` | Only 7 image ratios at 1x; next step is an asset pipeline + cover/blur fill |
| Turning the extension off doesn't restore already-replaced ads | `content.js` | Needs a page reload |
| Twitch whitelisted by default | `defaultWhiteList.js` | Video-ad replacement breaks player; intentional |

---

## Common Tasks

**Add a new ad selector**: append to the array in [src/content_script/adSelectors.js](src/content_script/adSelectors.js).

**Add a new image set**:
1. Create `images/set_<name>/` with all ratio/variant files.
2. Add a radio button in [src/popup/popup.html](src/popup/popup.html).
3. Add the folder to `web_accessible_resources` in `manifest.json`.

**Adjust thresholds** (duplicate distance, size caps, min size): constants at the top of [src/content_script/adProcessor.js](src/content_script/adProcessor.js).
