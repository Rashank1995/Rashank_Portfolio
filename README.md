# Rashank R — Portfolio

Static site: plain HTML, one stylesheet, one script, no framework. The pages are generated
from the JSON in `content/` and the generated HTML is committed, so Vercel serves files as
they are, with no build step. Edit content in the admin dashboard at **/admin** (see
[Editing content](#editing-content)).

To run it locally with the admin (Node 20 or newer):

```bash
npm run admin
```

That serves the site at http://localhost:4400/ and the admin at http://localhost:4400/admin/,
and prints a one-off password. Set `ADMIN_PASSWORD` to choose your own. Saving in local mode
writes to this folder; commit and push to put it live.

## Structure

```
content/site.json              Name, contact, socials, resume, portrait — used on every page
content/home.json              Home page sections, and which case studies are published, in order
content/about.json             About page
content/projects/<slug>.json   One per case study (published or draft)
index.html, about/, work/      GENERATED from content/ — don't edit by hand
sitemap.xml                    GENERATED
cms/                           Page templates, schema and validation, server code
api/cms.js                     The admin's API, as a Vercel function
admin/                         The admin dashboard
scripts/build.mjs              Regenerates the pages (npm run build:site, npm run check)
scripts/dev.mjs                Local server with the admin (npm run admin)
test/                          npm test
assets/css/main.css            Design tokens + every component (one file, numbered sections)
assets/js/main.js              All interactions (one file, numbered sections)
assets/img/                    Images at 800w and 1600w; portrait at 480w and 900w
favicon.svg  robots.txt
```

## Deploying

Live at **https://rashank.vercel.app/** — Vercel, auto-deploying from `main` on
`Rashank1995/Rashank_Portfolio`. Push to `main` (or publish from the admin) and it redeploys; there is no build step on Vercel.

Internal paths are **relative, not root-absolute** — `assets/…` from the home page,
`../assets/…` from `/about/`, `../../assets/…` from a case study. Vercel serves from a
domain root, so absolute paths would also work there, but relative keeps the site portable:
it runs unchanged from a subdirectory (a GitHub Pages project site, a staging folder) with
no rework. If you add or move a page, keep its paths relative to its own depth.

Moving to a custom domain later: change *Live site address* in the admin's Site settings
(every canonical, Open Graph URL and the sitemap follow it), then update the `Sitemap:` line
in `robots.txt`.

`.nojekyll` is present in case the site is ever served from GitHub Pages instead.

## Where the content came from

Every fact, figure, project, date and link is taken from **https://rashank.framer.website/**
(about, portfolio, the three case studies and contact pages). Nothing was invented.
Sentences were rewritten for clarity; facts were not changed.

Two places where the source was thin, both marked visibly on the page so they can't ship
by accident:

- **Design-system sections** on the BMW and Cipla case studies — the portfolio publishes no
  component/typography/colour boards for these, so each carries a tinted
  “Placeholder — ready for your assets” block.
- **Reflection (section 08)** on all three case studies — not present in the source at all.
  Same tinted block, with prompts to write against.

Fujifilm Instax has no documented quantitative outcome, so the Impact section says so
explicitly rather than showing numbers.

> The live Framer site's about page opens with a paragraph about "Stream AI" post-production
> workflows on the **Fujifilm Instax** case study — unrelated to Instax and almost certainly
> leftover template text. It was not carried over.

## Two things worth your decision

1. **Years of experience.** Resolved — the site says **7+ years**, matching your original
   portfolio (the earlier brief said 5+, which understated it). It appears in three places:
   the hero eyebrow and the stats row in `index.html`, and the meta description in its
   `<head>`.
2. **Process stages.** Your brief sketched five stages; your own about page documents **eight**,
   with tools per phase. The eight real ones are used — they're stronger and they're yours.
   They live in `index.html` under `<!-- ===== How I work ===== -->`.

## Editing content

Everything on the pages (text, images, case studies, contact details, the resume, the
availability line, SEO titles and descriptions) is edited in the admin. Don't edit
`index.html`, `about/` or `work/` by hand: the next save regenerates them from `content/`.
If you do edit `content/*.json` directly, run `npm run build:site` afterwards;
`npm run check` (and `npm test`) fail when the pages are out of date.

What the admin does:

- **Pages.** Forms for site settings, home and about, with a live preview beside them
  (desktop or phone width) that uses the same templates as the real site.
- **Case studies.** Create, duplicate, reorder, unpublish and delete. A case study is
  published when it's listed under Home page › Selected work. The rest are drafts and get
  no page. Numbering, next-project links, card layout and the sitemap update themselves.
- **Media.** Upload images (resized in the browser to 800 and 1600 px wide JPEGs) and PDFs
  (up to 3 MB). Files still used on a page can't be deleted.
- **Safety.** Unsaved edits are kept in the browser and restored on the next visit. Every
  save is validated first. If a page was published from somewhere else (another tab, say)
  since you opened it, you're asked whether to publish your version or load the latest.
- **History** (once deployed): recent publishes, each linking to its commit.

Text markup inside fields: `*word*` for the serif italic, `**word**` for bold,
`[label](https://…)` for a link. Links can't contain brackets. No raw HTML is stored;
everything is escaped when the page is generated.

Design changes are still code:

| What | Where |
| --- | --- |
| Accent colour | `--accent` in `assets/css/main.css` §1 for light, §1b for dark (plus `--accent-dark-surface`, the tint used on the inverted panels) |
| Theme palettes | `assets/css/main.css` §1 (light) and §1b (dark) |
| Card colour | `--card` in `assets/css/main.css` — §1 for light, §1b for dark (declared twice there, keep both in sync) |
| Typeface | `--sans` in `assets/css/main.css` §1, plus the Google Fonts `<link>` in `cms/render/layout.js` |
| Local time / timezone | `Asia/Kolkata` in `assets/js/main.js` §13 |
| Page structure | The templates in `cms/render/`; then `npm run build:site` |

Copyright year and the local clock update themselves.

## Setting up the admin on Vercel

The live admin publishes by committing to GitHub. Each publish is one commit on `main`,
and Vercel redeploys in about a minute. One-time setup:

1. **Create a GitHub token.** GitHub › Settings › Developer settings › Personal access
   tokens › Fine-grained tokens › Generate new token. Repository access: *Only select
   repositories* › `Rashank1995/Rashank_Portfolio`. Permissions › Repository › **Contents:
   Read and write** (nothing else). Pick an expiry and put a reminder in your calendar.
2. **Add environment variables** in Vercel › the project › Settings › Environment
   Variables (Production):

   | Name | Value |
   | --- | --- |
   | `ADMIN_PASSWORD` | the password you'll sign in with. Long and unique |
   | `SESSION_SECRET` | any long random string (`openssl rand -hex 32`). Changing it signs everyone out |
   | `GITHUB_TOKEN` | the token from step 1 |
   | `GITHUB_REPO` | `Rashank1995/Rashank_Portfolio` |
   | `GITHUB_BRANCH` | optional, defaults to `main` |

3. **Redeploy** (Deployments › ⋯ › Redeploy) so the function picks up the variables, then
   open https://rashank.vercel.app/admin/.

Until the variables are set, /admin shows a "not set up yet" message and changes nothing.

Security notes: one password, checked in constant time, with failed attempts rate-limited.
Sessions are signed, HttpOnly, SameSite=Strict cookies scoped to `/api`, lasting 7 days.
Every write needs the session and a custom header (CSRF). Uploads are limited to images and
PDFs under `assets/`, checked by their bytes, not their names. The token never reaches the
browser. If the token leaks, revoke it on GitHub and make a new one.

## Theme

Light and dark, with a toggle in the nav on every page (sun/moon, left of **Let's Talk**;
it stays visible on mobile next to the menu button).

How it resolves, in order:

1. An explicit choice, stored in `localStorage` under `rr:theme` — survives reloads and
   page navigation, and beats the OS setting in both directions.
2. Otherwise the OS setting, via `prefers-color-scheme` — and it keeps following the OS
   live, for as long as nobody has touched the toggle.

The stored choice is applied by a tiny inline script in `<head>`, before first paint, so
there's no white flash on a dark-mode load. The palettes are two token blocks in
`assets/css/main.css` — §1 light, §1b dark — and the dark one is written twice on purpose:
once in a `@media (prefers-color-scheme: dark)` query so the site still themes correctly
with JavaScript disabled, once on `[data-theme="dark"]` for the toggle. Keep the two in
sync when editing; there's a comment saying so.

A few details worth knowing:

- The dramatic black sections (contact, footer, case-study impact) don't become white in
  dark mode — they shift to a slightly raised near-black panel, so the inversion still
  reads as a deliberate break rather than a flashbang.
- `<meta name="theme-color">` is updated live, so mobile browser chrome matches.
- Switching cross-fades over 320ms; under `prefers-reduced-motion: reduce` it's instant.
- Project screenshots are bright; in dark mode they sit at `brightness(0.94)` and lift to
  full on hover, via `--img-dim`. Set it to `1` in §1b if you'd rather never touch them.

To go back to "follow my system", clear the key from the console:
`localStorage.removeItem('rr:theme')`.

## Type

**Host Grotesk** (variable, 300–700) for everything, with **Instrument Serif** italic used
sparingly for the emphasised word in display headlines (`.em`).

Host Grotesk sets noticeably narrower than a neutral grotesque, so the display scale is
tuned to it rather than to a generic ramp — `--fs-display` runs 2.9rem → 6.25rem, with a
separate step for the tablet band (561–860px, where the hero has stacked and the headline
gets the full column) and for phones. The hero's four headline lines are hard-coded breaks,
so those clamps are what keeps them from wrapping; the longest line sits at 82–96% of its
column across the whole range. If you change the typeface or the headline copy, re-check
that — it's the one place where type metrics and layout are coupled.

## Interaction notes

Page-load intro (once per browser session), line-by-line headline reveals, clip-path image
reveals, custom cursor with `View case` / `Open` states, magnetic CTAs, subtle parallax,
hover-to-pause marquees, sticky `01 → 08` process counter, expanding experience rows,
scroll progress bar, cross-page fade.

**Further work** is five full-width cards stacked vertically — number, title and client,
description, then tag and year, as one horizontal band each. Deliberately not a grid: five
comparable engagements, so nothing is featured and there is no remainder to compose around.
Cards are **borderless**, separated from the page by surface alone: `--card` is the page
colour carrying ~6% of the accent (`#efe7e1` light, `#181312` dark), so they read as warm
paper rather than outlined grey panels. The accent marker runs down the left edge (a top
rule reads oddly on a wide, short band), and `grid-auto-rows:1fr` keeps every card the same
height so a long title wrapping on one of them doesn't look like a bug. Bands collapse to a
stacked block below 860px. The cards aren't links — no case study exists yet — so hover is
the accent edge, the number and a 5px nudge; there is deliberately no hover surface change,
because in light mode every darker surface drops `--ink-3` and `--accent` under 4.5:1.

**Selected work** is three side-by-side compositions that alternate which side the image
sits on — text→image, image→text, text→image — rather than a uniform grid. Hover scales
the image slightly, shifts the title, and brings in the arrow.

**Working across teams** is five panels sharing one row: names stand vertically until a
panel is hovered or focused, then it takes ~40% of the row and its copy rises into place
while the others give way. It runs on CSS `:hover` / `:focus-within` alone — no JS — and the
first panel stays open while nothing is engaged, so the section never reads as a row of
unexplained labels. It only applies at `min-width: 1024px` **and** `hover: hover`, so touch
devices get a plain stacked list with every panel already open rather than depending on a
hover state they can't produce. Easing is `cubic-bezier(0.22, 1, 0.36, 1)` throughout.

Reveals are driven by `getBoundingClientRect` on a shared scroll tick rather than
`IntersectionObserver`, and the hidden-until-revealed CSS is gated behind `html.js`. Both
deliberate: content that is invisible by default must never depend on an observer firing or
on JS running at all.

## Accessibility

- Every text/background pair meets WCAG AA (`--ink-3` and `--accent` were darkened from the
  first draft to clear 4.5:1; the black sections use a lighter accent tint for the same reason).
- Semantic landmarks, one `h1` per page, no skipped heading levels, skip link, visible focus
  rings, real `<button>`/`<a>` elements, `aria-expanded` on the accordion and menu.
- `prefers-reduced-motion: reduce` disables the intro, every transition, the marquees, the
  custom cursor, parallax and the theme cross-fade, and forces all content visible.
- Both themes were contrast-checked; every text/background pair clears AA in light and dark.
- The theme toggle is a real `<button>` whose accessible name states the action it performs
  ("Switch to dark theme") and updates after each press.
- The collaboration panels carry `tabindex="0"` so keyboard users can open them, since
  there is no link or action to hang a real control on. All five bodies stay in the
  accessibility tree at every width (hidden with `opacity`, never `display:none`), so
  screen readers get the full text whether a panel is open or not.
- Works with JavaScript disabled.

## Performance

Two font families from Google Fonts, one stylesheet, one deferred script, no libraries.
All images are lazy-loaded below the fold with `srcset`/`sizes` and explicit dimensions;
total image weight is ~2.9 MB across 20 files.

If you want the last few points of Lighthouse: convert `assets/img/*.jpg` to WebP or AVIF
(this machine had no `cwebp`/ImageMagick/Pillow, so they're JPEG at quality 78) and
self-host Host Grotesk + Instrument Serif instead of calling Google Fonts.
