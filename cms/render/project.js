// A case-study page. Its body is an ordered list of blocks:
//   { type: 'section', label, heading, content: [...], process: bool }
//   { type: 'figure', image, ratio, caption }
//   { type: 'metrics', label, heading, items: [{ value, label, from }] }
// A section's `content` is a list of parts:
//   { type: 'text', text } | { type: 'findings', items: [{ label, title, body }] }
//   { type: 'note', label, text } | { type: 'button', label, url }

import { esc, inline, img, pad, join, safeUrl, smallest } from '../lib/html.js';
import { head, chrome, nav, menu, footer } from './layout.js';

const R = '../../';

function part(p, prev) {
  switch (p.type) {
    case 'text':
      return `          <p>${inline(p.text)}</p>`;
    case 'findings':
      return `          <div class="findings">
${p.items
  .map(
    (f) => `            <div class="finding"><span class="meta finding__n num">${esc(f.label)}</span>
              <h3>${inline(f.title)}</h3>
              <p>${inline(f.body)}</p>
            </div>`,
  )
  .join('\n')}
          </div>`;
    case 'note':
      return `          <div class="note">
            <span class="meta">${esc(p.label)}</span>
            <p>${inline(p.text)}</p>
          </div>`;
    case 'button': {
      // A button straight after a note needs a little air above it.
      const style = prev?.type === 'note' ? ' style="margin-top:22px"' : '';
      return `          <p${style}><a class="btn btn--ghost" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener" data-magnetic="0.25" data-cursor="Open">${esc(p.label)} <span class="btn__ico" aria-hidden="true">↗</span></a></p>`;
    }
    default:
      return '';
  }
}

function processStrip(steps) {
  const items = steps.map((s) => `<li>${esc(s.title)}</li>`);
  const rows = [];
  for (let i = 0; i < items.length; i += 2) rows.push(`        ${items.slice(i, i + 2).join('')}`);
  return `      <div class="note" style="margin-top:30px">
        <span class="meta">Process applied</span>
        <p>This project followed my standard ${steps.length === 8 ? 'eight' : steps.length}-phase practice, sized to the engagement.
        <a class="tlink" href="${R}#process">See the full process <span class="btn__ico" aria-hidden="true">↗</span></a></p>
      </div>
      <ul class="pstrip">
${rows.join('\n')}
      </ul>`;
}

function block(b, ctx) {
  switch (b.type) {
    case 'section':
      return `  <section class="section" style="padding-block:clamp(48px,7vw,110px)">
    <div class="shell">
      <div class="cs-split">
        <div class="cs-split__sticky">
          <p class="meta" style="margin-bottom:16px">${esc(b.label)}</p>
          <h2 class="h2">${inline(b.heading)}</h2>
        </div>
        <div class="cs-body" data-reveal>
${b.content.map((p, i) => part(p, b.content[i - 1])).join('\n')}
        </div>
      </div>
${b.process ? processStrip(ctx.steps) : ''}
    </div>
  </section>`;
    case 'figure':
      return `  <div class="shell">
    <figure class="cs-fig">
      <div class="media media--reveal" style="aspect-ratio:${esc(b.ratio || '16/10')}">
        ${img(R, b.image, { sizes: '(max-width:860px) 92vw, 90vw', loading: 'lazy', indent: '        ' })}
      </div>
${b.caption ? `      <figcaption class="meta">${inline(b.caption)}</figcaption>\n` : ''}    </figure>
  </div>`;
    case 'metrics':
      return `  <section class="section metrics">
    <div class="shell">
      <div class="sec-label">
        <p class="meta sec-label__idx num">${esc(b.label)}</p>
        <h2 class="meta sec-label__txt" style="font-weight:500">${inline(b.heading)}</h2>
      </div>
      <div class="metrics__grid" data-n="${b.items.length}" data-stagger="0.07">
${b.items
  .map(
    (m) =>
      `        <div class="metric" data-reveal><p class="metric__n num">${esc(m.value)}</p><p class="metric__l">${inline(m.label)}</p>${
        m.from ? `<p class="metric__from num">${inline(m.from)}</p>` : ''
      }</div>`,
  )
  .join('\n')}
      </div>
    </div>
  </section>`;
    default:
      return '';
  }
}

export function renderProject(c, index) {
  const { site } = c;
  const p = c.projects[index];
  const next = c.projects[(index + 1) % c.projects.length];
  const steps = c.home.process.steps;
  const pdf = p.pdf
    ? `\n      <p style="margin-top:30px"><a class="tlink" href="${esc(safeUrl(p.pdf.startsWith('assets/') ? R + p.pdf : p.pdf))}" target="_blank" rel="noopener" data-cursor="Open">Explore the full story (PDF) <span class="btn__ico" aria-hidden="true">↗</span></a></p>`
    : '';
  const thumb = smallest(next.card.cover);
  const nextLink =
    c.projects.length > 1
      ? `  <a class="next-proj" href="${R}work/${esc(next.slug)}/" data-cursor="View case">
    <div class="shell next-proj__in">
      <div>
        <p class="meta" style="margin-bottom:14px">Next project</p>
        <h2 class="h1">${esc(next.card.title)} <span aria-hidden="true">→</span></h2>
      </div>
      <div class="next-proj__thumb media">
        <img src="${R}${esc(thumb.src)}" width="${thumb.width}" height="${thumb.height}" loading="lazy" decoding="async" alt="">
      </div>
    </div>
  </a>`
      : '';

  const main = `<main id="main" class="page">

  <section class="cs-hero">
    <div class="shell">
      <p class="meta" style="margin-bottom:22px"><a class="tlink" href="${R}#work"><span class="btn__ico" aria-hidden="true">←</span> All work</a></p>
      <p class="meta">${pad(index + 1)} — ${esc(p.kicker)}</p>
      <h1 class="display cs-hero__title lines" data-delay="0.05">
${p.titleLines.map((l) => `        <span class="ln"><span>${inline(l)}</span></span>`).join('\n')}
      </h1>
      <p class="lead cs-hero__sum" data-reveal style="--d:.4s">${inline(p.summary)}</p>

      <dl class="cs-meta" data-stagger="0.06">
        <div data-reveal><dt class="meta">Client</dt><dd>${esc(p.client)}</dd></div>
        <div data-reveal><dt class="meta">Role</dt><dd>${esc(p.role)}</dd></div>
        <div data-reveal><dt class="meta">Platform</dt><dd>${esc(p.platform)}</dd></div>
        <div data-reveal><dt class="meta">Year</dt><dd class="num">${esc(p.year)}</dd></div>
      </dl>
${pdf}
    </div>
  </section>

  <figure class="cs-fig cs-fig--bleed" style="margin-top:clamp(28px,4vw,56px)">
    <div class="media media--reveal" style="aspect-ratio:16/9">
      ${img(R, p.heroImage, { sizes: '100vw', parallax: '5', indent: '      ' })}
    </div>
  </figure>

  <section class="cs-statement">
    <div class="shell">
      <p class="lines" data-delay="0.05">
${p.statementLines.map((l) => `        <span class="ln"><span>${inline(l)}</span></span>`).join('\n')}</p>
    </div>
  </section>

${p.blocks.map((b) => block(b, { steps })).join('\n\n')}

${nextLink}

</main>`;

  return join([
    head(site, R, {
      path: `work/${p.slug}/`,
      title: p.seo.title,
      description: p.seo.description,
      ogType: 'article',
      image: p.card.cover.src,
      twitterText: true,
    }),
    '',
    chrome(),
    '',
    nav(site, R, 'work'),
    '',
    menu(site, R, 'work'),
    '',
    main,
    '',
    footer(site, R, 'work'),
  ]);
}
