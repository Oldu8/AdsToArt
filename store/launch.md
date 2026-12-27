# Launch posts: Reddit and Product Hunt

Post by hand, from a personal account, after the current version is live in the Web Store.
Files come from `npm run demo` → `dist/launch/`.

- Store: https://chromewebstore.google.com/detail/adstoart/alpohojajpjbipfojbinjjpgnbcfccce
- Code: https://github.com/Oldu8/AdsToArt

These are drafts: say it in your own words. r/webdev and r/opensource are reported to remove or dislike AI-written
posts, and the same text in several subreddits gets caught as spam. Never ask for upvotes, on either site.

## Order

Reddit's own rule pages could not be opened, so the rules below are secondhand (December 2026). Read the sidebar first.

| # | Where | Reported rules |
|---|---|---|
| 1 | r/chrome_extensions | Extensions welcome; no bare links |
| 2 | r/SideProject | Allowed any day; title `Name - short description` |
| 3 | r/coolgithubprojects | Link to the GitHub repo |
| 4 | r/webdev | Saturdays only, flair "Showoff Saturday" |
| 5 | r/opensource | "Promotional" flair; most of your activity should not be promotion |
| 6 | Product Hunt | See below |

Do not post in r/chrome and r/InternetIsBeautiful: both are reported to ban extension promotion.
One subreddit every day or two; stay around for the first hours and answer every comment.

## Reddit

### r/chrome_extensions (video)

**Title:** I made an extension that replaces ads with paintings instead of leaving empty boxes

> Ad blockers leave holes in pages, so I tried filling them. AdsToArt finds the ad slots and puts a picture there, cut to the size of the banner.
>
> There are eight sets: paintings, space, animals, night city, pixel art, cats, dark flowers and a mix. On the paintings you can tap "?" and guess the artist.
>
> It's free, with no account. All pictures ship inside the extension, so it's a big download (about 39 MB). It sends a few anonymous usage counts, never the sites you visit, and you can switch that off.
>
> It can't replace ads inside videos. If you find a site where it breaks the layout, please tell me which one.
>
> [store link]

### r/SideProject (video)

**Title:** AdsToArt - a Chrome extension that turns ads into art

> I got tired of "MEGA SALE −70%" between paragraphs, and I like museums more than banners. So now the banner is the Great Wave.
>
> The hardest part was fitting. Ads come in odd shapes like 970×90 or 300×600, and most paintings look terrible cut like that. I ended up making a separate crop of each picture for every common ad size and checking them by eye.
>
> It's free and the code is open. I'd like to know which theme you'd add next.
>
> [store link] · [GitHub link]

### r/coolgithubprojects (link to the repo)

**Title:** AdsToArt - Chrome extension that replaces ads with paintings, space photos and pixel art

First comment:

> Manifest V3, plain JavaScript, no framework. A build script cuts every original into 12 ad sizes, and the extension picks the crop closest to each slot. Issues with broken sites are very welcome.

### r/webdev (Saturday, flair Showoff Saturday)

**Title:** [Showoff Saturday] Replacing ads with art without wrecking the page layout

> A Chrome extension that swaps ad slots for pictures. Some things I learned on the way:
>
> - Measure all slots first, then write to the DOM. Mixing the two made pages stutter.
> - Many ad slots have no height once the request is blocked, so you have to guess it from context.
> - Class names like `.banner` or `.ad-container` also hold real content. Those get checked for headings, forms and long text before anything is touched.
> - A closed shadow root keeps the site's CSS away from the picture.
>
> Code: [GitHub link]. I'm interested in how you'd handle slots that load late.

### r/opensource (flair Promotional)

**Title:** AdsToArt: an MIT-licensed extension that puts art where ads were

> I made a Chrome extension that replaces ads with pictures: public-domain paintings, NASA space photos, pixel art and more. The code is MIT.
>
> It has no server of its own. It does send anonymous usage counts to Google Analytics (which theme, how many ads replaced), never sites or pages. There is a switch to turn it off, and PRIVACY.md lists every event.
>
> Help I'd appreciate: reports of sites where ads are missed or the layout breaks.
>
> [GitHub link]

## Product Hunt

Submit from a personal account; a new account has to wait a week. The day starts at 12:01 AM Pacific (10:01 in Kyiv in winter)
and a launch can be scheduled up to 30 days ahead.

- **Name:** AdsToArt
- **Tagline** (60 max): `Turn web ads into paintings, galaxies and pixel art`
- **Link:** the store link
- **Thumbnail:** `thumbnail-240.png`
- **Gallery:** `gallery-1…5`, 1270×760
- **Video:** by an older help page only YouTube links work, so upload `adstoart-demo.mp4` to YouTube (public or unlisted) first

**Description** (500 max):

```
AdsToArt replaces the ads on web pages with art. Pick a theme: famous paintings, space, animals, night city, pixel art, cats, dark flowers or a mix. Every picture is cut to the size of the banner, so pages keep their layout. Tap "?" on a painting to guess the artist and learn a fact about it. Want to support a site? Pause AdsToArt there and its ads come back. Free, open source, no account.
```

**First comment:**

> Hi! I'm Oleh, and I made AdsToArt.
>
> Ad blockers clean pages up but leave empty holes. I wanted something nice to be there instead, so every banner becomes a picture: the Great Wave, a galaxy, an ostrich that seems to be laughing at you.
>
> The part I enjoy most is the quiz. Tap "?" on a painting and guess who made it. There are 20 paintings and 120 questions.
>
> To be clear about privacy: it never collects the sites you visit. It sends a few anonymous counts, like the chosen theme, and you can turn that off.
>
> It doesn't replace ads inside videos, and some sites will surely surprise me. If you find one, tell me here and I'll look at it.
>
> Which theme should I add next?

## Answers to likely questions

- **Why not just an ad blocker?** If you like empty space, a blocker is better. This is for people who'd rather see a painting.
- **Does it work next to uBlock Origin?** If the blocker removes the slot first, there is nothing left to replace, so you'll see less art.
- **Doesn't it hurt sites?** Like any ad blocker, it does stop ads. You can pause it on any site you want to support.
- **Why does it need access to all sites?** It has to look at a page to find the ads. Nothing about the page leaves the browser.
- **Where are the pictures from?** Public-domain paintings, NASA and free photo sites; most sources are in `assets/sets/CREDITS.md`.
  (Not all: some of the older cat pictures have no recorded source. Don't claim every picture is cleared.)
- **Firefox, Safari?** Chrome only for now.
