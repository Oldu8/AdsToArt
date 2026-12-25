// Selectors for inline/flow ads — replaced with artwork images.
// Keep them specific: every selector is also hidden by CSS at document_start,
// so a broad one (e.g. iframe[src*='ads'] matched "uploads") hides real content.
export const inlineAdSelectors = [
  // by id
  '[id^="dclk-studio-creative"]',
  '[id^="ad_unit"]',
  '[id^="google_ads_iframe_"]',
  '[id^="yandex_rtb"]',
  '[id^="aswift_"]',

  // by class
  '[class^="AdsBanner-module__item"]',
  '.adsbygoogle',
  '.advertisement-block',
  '.top_banner_yand',
  '.side_banner_yand',
  '.content-ad-block',
  '.adv',
  '.ad-header',
  '.bannerAd',
  '.adsonSidebar',
  '.ad--inview',
  '.GoogleActiveViewElement',
  '.adv-slot_adtag',
  '.AdsBanner-module',
  '.SidebarAds_main',

  // by data attribute
  '[data-google-query-id]',
  '[data-ad-client]',
  '[data-ad-id]',
  '[data-confiant-id*="CONFIANT_AD"]',

  // img tags
  "img[src*='googlesyndication.com']",
  "img[src*='trafmag']",
  "img[src*='cummerata.link']",
  "img[src*='oritoee']",
  "img[alt='ads']",
  "img[alt='Advertisement']",

  // iframe tags
  "iframe[src*='googlesyndication.com']",
  "iframe[src*='googleads']",
  "iframe[src*='adtelligent.com']",
  'iframe[id*="google_ads_iframe_"]',
  'iframe[id*="google_ad"]',
  'iframe[id*="aswift_"]',
  'iframe[id*="phathome_"]',
  'iframe[id*="ad_iframe"]',
  'iframe[title*="advertisement"]',
  'iframe[name*="aswift"]',
  "iframe[src*='doubleclick.net']",
  "iframe[src*='/ads/']",
  "iframe[src*='mobtrafmag']",

  // a tags
  "a[href*='trafmag.com']",
  "a[href*='redirect.trackerado.com'] .thumbBlock",
  "a[href*='smartadserver']",
  "a[href*='/AVServe/']",
  "a[href*='adclick']",
  "a[id*='aw0']",

  // other tags
  "article[class='Advertisement']",
  "aside[aria-label='advertisement']",
  'ins.adsbygoogle',

  // div tags
  "div[data-name='adaptiveConstructorAd']",
  "div[data-name='data-google-av-adk']",
  "div[data-name='data-google-av-flags']",
  "div[data-name='data-google-query-id']",
  "div[data-name='adWrapper']",
  'div[data-freestar-ad]',
  "div[data-name='ad wrapper']",
  "div[data-bidder='direct']",
  'div[data-ad-id]',
  "div[data-confiant-id*='CONFIANT_AD']",
  "div[id*='MarketGid']",
  "div[id*='div-mps-ad']",
  'div.adsbygoogle',
  'div[id*="google_ad"]',
  'div[id*="_fs-ad-iframe-container"]',
  'div[id*="sidebar-ad"]',
  'div[id^="yandex_rtb"]',
  'div[class*="AdsBanner-module"]',
  'div[class*="TagAd_main"]',
  'div[id*="div-gpt-ad"]',
  'div.promo-block',
];

// Common class names for ad slots. Broader than the list above, so they are
// not hidden by CSS up front, and a match is replaced only when it takes up
// space on the page and holds no real content (see adProcessor.js).
export const genericAdSelectors = [
  '.ad-slot', // CNN, ESPN
  '.ad-slot-header',
  '.ad-slot-container', // The Guardian
  '.js-ad-slot',
  '[class*="AdSlotContainer"]', // BBC
  '.stack__ads',
  '.ad-container',
  '.ad-wrapper',
  '.ad-banner',
  '.ad-unit',
  '.ad-placeholder',
  '.nts-ad', // Focus, Gordon
  'ins[class*="staticpubads"]',
  '.unit-side-banner', // Korrespondent
  '.newsfeed__banner', // UNIAN
  '[data-prebid]', // Speedtest
  '[data-freestar-ad]',
];

// Slots that are not a place on the page: page skins, bottom stickers,
// full-screen ads. While empty they have no height; never draw art for them.
export const outOfPageSelector = [
  '[data-out-of-page="true"]',
  ...['catfish', 'branding', 'takeover', 'interstitial', 'wallpaper', 'out-of-page', 'outofpage', 'overlay'].flatMap(
    (word) => [`[id*="${word}" i]`, `[class*="${word}" i]`]
  ),
].join(',');

// Selectors for overlay/modal/popup ads — hidden silently (display:none), no artwork replacement.
export const overlayAdSelectors = [
  '.videoAdUiClickElement',
  '.cm-vpaid-iframe',
  '._cm-ad-active',
  '.ym-video--player',
  '._cm-native-ad',
  '.trc-content-sponsored',
  '.inart-ad',
  '.promotedlink',
  "a[rel*='sponsored'] .thumbBlock",
];

// ^= selects elements with attribute values that start with the specified string.
// $= selects elements with attribute values that end with the specified string.
// *= selects elements with attribute values that contain the specified string.
