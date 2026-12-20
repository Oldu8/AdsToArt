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
    imagePicker.js               # Picks best image + fit mode for a slot (uses images/catalog.json)
    functions.js                 # URL builder
    defaultWhiteList.js          # Hard-coded domains always excluded
  popup/
    popup.html                   # Extension popup UI
    popup.js                     # Status, switch, sets, paused sites
    index.css                    # Popup styles (silver / graphite / yellow, Archivo + Doto)

assets/sets/set_*/               # Image sources (PNG, optional masters/, set.json)
images/                          # GENERATED WebP sets + catalog.json (npm run images)
scripts/build-images.mjs         # Asset pipeline (sharp)
scripts/package.sh               # Zip for Chrome Web Store (npm run package → dist/)
test/harness.html                # Runs the bundle with a fake chrome API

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
- **Image choice**: see Image Sets below.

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

## Image Sets (asset pipeline)

```
assets/sets/<set>/*.png            ready-made images (sources, not shipped)
assets/sets/<set>/masters/*.jpg    optional large originals → cut into 13 slot
                                   shapes (970x90 … 120x600) at up to 2x with
                                   saliency crop (sharp attention strategy)
assets/sets/<set>/set.json         optional: { "webp": {sharp opts}, "pixelated": true }
        │  npm run images  (scripts/build-images.mjs)
        ▼
images/<set>/*.webp                shipped, committed
images/catalog.json                { set: { pixelated, images: [{file,w,h}] } }
                                   imported into content.bundle.js at build time
```

Runtime ([imagePicker.js](src/content_script/imagePicker.js)) scores every image of the set by
aspect distance (log space) + low-resolution penalty, picks randomly among near-best,
preferring images used least on the page. Mismatch ≤ 1.3× → `cover` (slight crop);
larger → `fill` (whole image over a blurred copy, never empty bars).
File names don't matter any more — sizes come from catalog.json. (Never name any file manifest.json inside the package — the Web Store rejects it.)

New set: add `assets/sets/set_<name>/` (+ `thumbnail.png` for the popup), `npm run images`,
add it to `SETS` in popup.js, add `images/set_<name>/*` to `web_accessible_resources`.

---

## Popup UI

[src/popup/](src/popup/) — one bundled module `popup.js` (imports `defaultWhiteList.js`), `popup.html`, `index.css`.
Design: space-age instrument. Palette graphite #2B2D31 (text, display) / silver #D9DADC (shell) /
yellow #FFC93C (anything on or pressed); orange = paused. Mockups that led here: `design/*.html`.
Fonts: Archivo variable (wdth 62–125%) for UI, Doto (dot matrix) for the display; both copied from
`@fontsource-variable/*` into `build/popup/fonts/` by webpack.
Chrome caps popups at 800×600 — keep total height under ~580px (now ~508).

- **Hero**: porthole with the selected set's preview + dot-matrix display (set number, name, current site)
  + O/I rocker (`storage.sync.enabled`). Status chip in the top bar: Active / Paused / Off.
- **Art sets**: keycaps radiogroup, list of sets in `SETS` in popup.js.
- **Paused sites**: pause/resume the current tab's domain, add manually, list with Resume → `storage.local.whitelist`.

All settings apply to open tabs immediately (content script listens to `storage.onChanged`).
Preview without the extension: `test/popup.html` (see HOW_TO_TEST.md).

---

## Build System

```bash
npm run build         # development build (source maps)
npm run build:prod    # production build (minified)
npm run images        # regenerate images/ from assets/sets/
npm run package       # prod build + dist/adstoart-<version>.zip for the Web Store
npm run release       # bump patch (or `-- minor`), zip, submit to Web Store, commit + tag
npm run release:dry   # build + zip, only checks Web Store credentials (.env.submit, git-ignored)
```

Webpack entries: content, background and both popup scripts are bundled (they share `defaultWhiteList.js`).  
popup.html, CSS, fonts and dnr_rules.json are copied by `CopyWebpackPlugin`.

Load unpacked from the **repo root** in `chrome://extensions` (manifest points into `build/`).

---

## Key Invariants to Preserve

1. **Selectors must be specific** — every inline selector is also hidden by CSS at document_start.
2. **`data-aa-replaced`** marks our frames (observer ignores them); **`data-aa-hidden`** marks hidden ads (CSS keeps them hidden).
3. **Never edit `images/` by hand** — it's generated from `assets/sets/` by `npm run images`.
4. **`web_accessible_resources`** in `manifest.json` must include every image folder — otherwise `chrome.runtime.getURL` returns a blocked URL.
5. **`chrome.storage.sync`** is for settings; **`chrome.storage.local`** is for the whitelist. Don't cross these.

---

## Known Issues / Tech Debt

| Issue | Location | Notes |
|---|---|---|
| Built-in sets are 1x and only 7 ratios | `assets/sets/` | Add masters/ per set for full 2x coverage of all slot shapes |
| Turning the extension off doesn't restore already-replaced ads | `content.js` | Needs a page reload |
| Twitch whitelisted by default | `defaultWhiteList.js` | Video-ad replacement breaks player; intentional |

---

## Common Tasks

**Add a new ad selector**: append to the array in [src/content_script/adSelectors.js](src/content_script/adSelectors.js).

**Add a new image set**:
1. Create `assets/sets/set_<name>/` (images and/or `masters/`), run `npm run images`.
2. Add it to `SETS` in [src/popup/popup.js](src/popup/popup.js).
3. Add the folder to `web_accessible_resources` in `manifest.json`.

**Adjust thresholds** (duplicate distance, size caps, min size): constants at the top of [src/content_script/adProcessor.js](src/content_script/adProcessor.js).
