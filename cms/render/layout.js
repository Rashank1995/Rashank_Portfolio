// Page chrome shared by every page: <head>, nav, mobile menu, resume band,
// contact section and footer. `r` is the relative prefix back to the site
// root for the page being rendered ('' | '../' | '../../').

import { esc, inline, join, pad, safeUrl } from '../lib/html.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@300..700&family=Instrument+Serif:ital@1&display=swap';
const THEME_BOOT = '<script>(function(){var d=document.documentElement;d.className+=" js";try{var t=localStorage.getItem("rr:theme");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);}catch(e){}})();</script>';

export const phone = (site) => ({
  tel: `+${site.phone.countryCode}${site.phone.number}`,
  schema: `+${site.phone.countryCode}-${site.phone.number}`,
  wa: `${site.phone.countryCode}${site.phone.number}`,
});

/**
 * <head> for a page. `page` = { path, title, description, ogType, ogTitle,
 * ogDescription, image, twitterText, home }
 */
export function head(site, r, page) {
  const url = site.url + page.path;
  const image = site.url + page.image;
  const ogTitle = page.ogTitle ?? page.title;
  const ogDesc = page.ogDescription ?? page.description;
  const lines = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="theme-color" content="${esc(site.seo.themeColor)}">`,
    page.home && `<meta name="author" content="${esc(site.name)}">`,
    `<meta property="og:type" content="${page.ogType}">`,
    `<meta property="og:site_name" content="${esc(site.name)}">`,
    `<meta property="og:title" content="${esc(ogTitle)}">`,
    `<meta property="og:description" content="${esc(ogDesc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    page.twitterText && `<meta name="twitter:title" content="${esc(ogTitle)}">`,
    page.twitterText && `<meta name="twitter:description" content="${esc(ogDesc)}">`,
    page.twitterText && `<meta name="twitter:image" content="${esc(image)}">`,
    `<link rel="icon" href="${r}favicon.svg" type="image/svg+xml">`,
    page.home && `<link rel="apple-touch-icon" href="${r}favicon.svg">`,
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    page.home && `<link rel="preload" as="style" href="${FONTS}">`,
    `<link rel="stylesheet" href="${FONTS}">`,
    `<link rel="stylesheet" href="${r}assets/css/main.css">`,
    THEME_BOOT,
    page.home && personLd(site),
    '</head>',
    '<body>',
  ];
  return join(lines);
}

function personLd(site) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    jobTitle: site.role,
    email: `mailto:${site.email}`,
    telephone: phone(site).schema,
    address: { '@type': 'PostalAddress', addressLocality: site.location.city, addressCountry: site.location.countryCode },
    url: site.url,
    sameAs: site.socials.map((s) => s.url),
    knowsAbout: site.seo.knowsAbout,
  };
  // Keep "</" out of the inline script so content can never close the tag.
  return `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2).replace(/<\//g, '<\\/')}\n</script>`;
}

const NAV = [
  ['work', 'Work'],
  ['about', 'About'],
  ['experience', 'Experience'],
  ['contact', 'Contact'],
];

/** Where each nav item points, from the current page. `current` = 'home' | 'about' | 'work'. */
function navHref(id, r, current) {
  if (id === 'about') return current === 'home' ? 'about/' : `${r}about/`;
  return current === 'home' ? `#${id}` : `${r}#${id}`;
}

const avail = (site, extra = '') =>
  site.availability.show
    ? `<p class="avail"${extra}><span class="avail__dot" aria-hidden="true"></span>${esc(site.availability.text)}</p>`
    : '';

export function preloader(site) {
  return `<div class="preloader" aria-hidden="true">
  <div class="preloader__inner">
    <span class="preloader__name">${esc(site.name)}</span>
    <span class="preloader__role">${esc(site.role)}</span>
    <div class="preloader__bar"></div>
  </div>
</div>`;
}

export function chrome() {
  return `<div class="progress" aria-hidden="true"><div class="progress__fill"></div></div>
<div class="cursor" aria-hidden="true">
  <div class="cursor__ring"><span class="cursor__label"></span></div>
  <div class="cursor__dot"></div>
</div>
<a class="skip" href="#main">Skip to content</a>`;
}

export function nav(site, r, current) {
  const links = NAV.map(([id, label]) => {
    const cur = (current === 'about' && id === 'about') || (current === 'work' && id === 'work') ? ' aria-current="page"' : '';
    return `      <a class="nav__link" href="${navHref(id, r, current)}"${cur}>${label}</a>`;
  }).join('\n');
  const brandHref = current === 'home' ? './' : r;
  return `<header class="nav">
  <div class="shell nav__in">
    <a class="brand" href="${brandHref}" aria-label="${esc(site.name)} — home">
      <span class="brand__mark" aria-hidden="true">${esc(site.name.charAt(0))}</span><span>${esc(site.name).replace(/ /g, '&nbsp;')}</span>
    </a>
    <nav class="nav__links" aria-label="Primary">
${links}
    </nav>
    <div class="nav__right">
      <button class="theme" type="button" data-theme-toggle aria-label="Switch to dark theme" title="Switch to dark theme">
        <svg class="theme__moon" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <path d="M15 11.1A6.2 6.2 0 0 1 6.9 3a6.4 6.4 0 1 0 8.1 8.1Z"/>
        </svg>
        <svg class="theme__sun" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <circle cx="9" cy="9" r="3.4"/>
          <path d="M9 1.2V3M9 15v1.8M1.2 9H3M15 9h1.8M3.5 3.5l1.3 1.3M13.2 13.2l1.3 1.3M14.5 3.5l-1.3 1.3M4.8 13.2l-1.3 1.3"/>
        </svg>
      </button>
      ${avail(site)}
      <a class="btn btn--ghost" href="${navHref('contact', r, current)}" data-magnetic="0.22">${esc(site.contact.cta)} <span class="btn__ico" aria-hidden="true">↗</span></a>
      <button class="burger" type="button" aria-expanded="false" aria-controls="menu" aria-label="Open menu"><span></span><span></span></button>
    </div>
  </div>
</header>`;
}

export function menu(site, r, current) {
  const items = NAV.map(
    ([id, label], i) => `        <li><a href="${navHref(id, r, current)}"><span class="idx">${pad(i + 1)}</span>${label}</a></li>`,
  ).join('\n');
  const social = site.socials
    .map((s) => `      <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.label)} ↗</a>`)
    .join('\n');
  return `<div class="menu" id="menu" aria-hidden="true">
  <div class="shell">
    <nav aria-label="Mobile">
      <ul class="menu__nav">
${items}
      </ul>
    </nav>
    <div class="menu__foot">
      <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>
${social}
      <a href="${r}${esc(site.resume.file)}" target="_blank" rel="noopener">Resume ↗</a>
    </div>
  </div>
</div>`;
}

export function resume(site, r) {
  return `  <section class="resume">
    <div class="shell resume__in">
      <div>
        <p class="meta" style="margin-bottom:12px">${esc(site.resume.eyebrow)}</p>
        <h2 class="h3">${esc(site.resume.heading)}</h2>
      </div>
      <a class="btn btn--ghost btn--lg" href="${r}${esc(site.resume.file)}" target="_blank" rel="noopener" data-magnetic="0.3" data-cursor="Open">
        ${esc(site.resume.button)} <span class="btn__ico" aria-hidden="true">↗</span>
      </a>
    </div>
  </section>`;
}

/** Contact section. `opts` = { index, titleLines, whatsapp, availability } */
export function contact(site, opts) {
  const lines = opts.titleLines.map((l) => `            <span class="ln"><span>${inline(l)}</span></span>`).join('\n');
  const row = (href, key, value, ext) =>
    `          <a class="crow" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>\n            <span class="crow__k">${esc(key)}</span><span class="crow__v">${esc(value)} <span class="btn__ico" aria-hidden="true">↗</span></span>\n          </a>`;
  const p = phone(site);
  const rows = [
    row(`mailto:${site.email}`, 'Email', site.email),
    row(`tel:${p.tel}`, 'Phone', site.phone.display),
    opts.whatsapp && site.whatsapp.show && row(`https://wa.me/${p.wa}`, 'WhatsApp', site.whatsapp.label, true),
    ...site.socials.map((s) => row(safeUrl(s.url), s.label, s.handle, true)),
  ];
  return `  <section class="section contact" id="contact">
    <div class="shell">
      <div class="sec-label">
        <p class="meta sec-label__idx num">${pad(opts.index, 3)}</p>
        <p class="meta sec-label__txt">Contact</p>
      </div>

      <div class="contact__grid">
        <div>
          <h2 class="h1 contact__title lines">
${lines}
          </h2>
          <p class="lead contact__blurb" data-reveal>
            ${esc(site.contact.blurb)}
          </p>
          <div class="contact__cta" data-reveal style="--d:.1s">
            <a class="btn btn--onDark btn--lg" href="mailto:${esc(site.email)}" data-magnetic="0.3" data-cursor="Open">${esc(site.contact.cta)} <span class="btn__ico" aria-hidden="true">↗</span></a>
          </div>
${opts.availability ? `          ${avail(site, ' style="margin-top:26px;color:var(--on-dark-2)"')}\n` : ''}        </div>

        <div class="contact__links" data-reveal>
${join(rows)}
        </div>
      </div>
    </div>
  </section>`;
}

export function footer(site, r, current) {
  const navItems = NAV.map(([id, label]) => `          <li><a href="${navHref(id, r, current)}">${label}</a></li>`).join('\n');
  const social = site.socials
    .map((s) => `          <li><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.label)} ↗</a></li>`)
    .join('\n');
  const year = new Date().getFullYear();
  return `<footer class="footer">
  <div class="shell">
    <div class="footer__top">
      <div class="footer__brand">
        <h2>${esc(site.name)}</h2>
        <p class="footer__role">${esc(site.role)}</p>
        <p class="footer__role" style="margin-top:14px">${esc(site.location.city)}, ${esc(site.location.country)} · <span data-clock class="clock">—</span></p>
      </div>
      <div class="footer__col">
        <h3>Navigate</h3>
        <ul>
${navItems}
        </ul>
      </div>
      <div class="footer__col">
        <h3>Elsewhere</h3>
        <ul>
          <li><a href="${r}${esc(site.resume.file)}" target="_blank" rel="noopener">Resume ↗</a></li>
${social}
          <li><a href="mailto:${esc(site.email)}">Email ↗</a></li>
        </ul>
      </div>
      <div class="footer__col">
        <h3>Say hello</h3>
        <ul>
          <li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>
          <li><a href="tel:${phone(site).tel}">${esc(site.phone.display)}</a></li>
        </ul>
      </div>
    </div>
    <div class="footer__bottom">
      <p class="meta">© <span data-year>${year}</span> ${esc(site.name)} — All rights reserved</p>
      <a class="totop" href="#main">Back to top <span class="arw" aria-hidden="true">↑</span></a>
    </div>
  </div>
</footer>

<script src="${r}assets/js/main.js" defer></script>
</body>
</html>
`;
}
