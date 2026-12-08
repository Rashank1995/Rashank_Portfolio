import { esc, inline, img, pad, join } from '../lib/html.js';
import { head, chrome, nav, menu, resume, contact, footer } from './layout.js';

export function renderAbout(c) {
  const { site, about: a } = c;
  const r = '../';
  // Each paragraph reveals a little after the one before: .08s, .14s, .2s …
  const delay = (i) => String(+(0.08 + 0.06 * i).toFixed(2)).replace(/^0/, '');
  const paragraphs = a.paragraphs
    .map((p, i) => `          <p data-reveal style="--d:${delay(i)}s">\n            ${inline(p)}\n          </p>`)
    .join('\n');
  const principles = a.principles.items
    .map(
      (p, i) => `        <article class="principle" data-reveal>
          <p class="meta principle__n num">${pad(i + 1)}</p>
          <div><h3>${inline(p.title)}</h3><p>${inline(p.body)}</p></div>
        </article>`,
    )
    .join('\n');
  const main = `<main id="main" class="page">

  <section class="about-hero">
    <div class="shell">
      <p class="meta" style="margin-bottom:26px">${esc(a.eyebrow)}</p>
      <h1 class="display lines" data-delay="0.05" style="max-width:15ch">
${a.titleLines.map((l) => `        <span class="ln"><span>${inline(l)}</span></span>`).join('\n')}
      </h1>

      <div class="about__grid">
        <div class="cs-body">
          <p class="lead" data-reveal style="color:var(--ink)">
            ${inline(a.lead)}
          </p>
${paragraphs}

          <div class="chips" style="margin-top:32px" data-stagger="0.04">
            ${a.chips.map((ch) => `<span class="chip">${esc(ch)}</span>`).join('')}
          </div>
        </div>

        <figure class="portrait" data-reveal style="--d:.1s">
          <div class="portrait__frame">
            ${img(r, site.portrait, { sizes: '(max-width:860px) 340px, 32vw', indent: '            ' })}
          </div>
          <figcaption class="portrait__caption">
            <span class="meta">${esc(site.location.city)}, ${esc(site.location.countryCode)}</span>
            <span class="meta clock" data-clock>—</span>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="shell">
      <div class="sec-label">
        <p class="meta sec-label__idx num">001</p>
        <h2 class="meta sec-label__txt" style="font-weight:500">${esc(a.principles.label)}</h2>
      </div>

      <div class="principles">
${principles}
      </div>
    </div>
  </section>

${resume(site, r)}

${contact(site, { index: 2, titleLines: a.contactTitle, whatsapp: false, availability: false })}
</main>`;

  return join([
    head(site, r, {
      path: 'about/',
      title: a.seo.title,
      description: a.seo.description,
      ogDescription: a.seo.shareDescription,
      ogType: 'profile',
      image: site.portrait.src,
    }),
    '',
    chrome(),
    '',
    nav(site, r, 'about'),
    '',
    menu(site, r, 'about'),
    '',
    main,
    '',
    footer(site, r, 'about'),
  ]);
}
