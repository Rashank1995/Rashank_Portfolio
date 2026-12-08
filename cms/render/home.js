import { esc, inline, img, pad, join } from '../lib/html.js';
import { head, preloader, chrome, nav, menu, resume, contact, footer } from './layout.js';

const lns = (lines, indent) => lines.map((l) => `${indent}<span class="ln"><span>${inline(l)}</span></span>`).join('\n');
const tags = (list, cls = 'tag') => list.map((t) => `<span class="${cls}">${esc(t)}</span>`).join('');
const marqueeItems = (list) =>
  list.map((t) => `        <span class="marquee__item"><span>${esc(t)}</span><span class="marquee__dot"></span></span>`).join('\n');

function hero(site, h) {
  return `  <section class="hero">
    <div class="field" aria-hidden="true">
      <div class="field__blob field__blob--a"></div>
      <div class="field__blob field__blob--b"></div>
    </div>

    <div class="shell">
      <div class="hero__top">
        <p class="eyebrow" data-reveal>
          <span class="eyebrow__role">${esc(site.role)}</span>
          <span class="eyebrow__div" aria-hidden="true"></span>
          <span class="eyebrow__years num">${esc(h.years)}</span>
        </p>
        <p class="meta">${esc(site.location.city)}, ${esc(site.location.countryCode)} · <span data-clock class="clock">—</span></p>
      </div>

      <div class="hero__grid">
        <div>
          <h1 class="display hero__title lines" data-delay="0.1">
${lns(h.titleLines, '            ')}
          </h1>
          <p class="lead hero__blurb" data-reveal style="--d:.55s">
            ${inline(h.blurb)}
          </p>
          <div class="hero__cta" data-reveal style="--d:.68s">
            <a class="btn btn--solid" href="#work" data-magnetic="0.25">${esc(h.ctaPrimary)} <span class="btn__ico" aria-hidden="true">↓</span></a>
            <a class="btn btn--ghost" href="#contact" data-magnetic="0.25">${esc(h.ctaSecondary)} <span class="btn__ico" aria-hidden="true">↗</span></a>
          </div>
        </div>

        <figure class="portrait" data-reveal style="--d:.4s">
          <div class="portrait__frame">
            ${img('', site.portrait, { sizes: '(max-width:860px) 340px, 34vw', fetchpriority: 'high', indent: '            ' })}
          </div>
          <svg class="portrait__orbit" viewBox="0 0 104 104" aria-hidden="true">
            <defs><path id="orbitPath" d="M52,52 m-40,0 a40,40 0 1,1 80,0 a40,40 0 1,1 -80,0"></path></defs>
            <text><textPath href="#orbitPath" startOffset="0">${esc(h.orbitText)}</textPath></text>
          </svg>
          <figcaption class="portrait__caption">
            <span class="meta">${esc(site.name)}</span>
            <span class="meta">${esc(h.caption)}</span>
          </figcaption>
        </figure>
      </div>

      <a class="hero__scroll" href="#intro">Scroll to explore <span class="arw" aria-hidden="true">↓</span></a>
    </div>
  </section>`;
}

function intro(i) {
  return `  <section class="section statement" id="intro">
    <div class="shell">
      <p class="statement__big" data-tint>${inline(i.statement)}</p>

      <div class="statement__cols">
        <div class="sc-a" data-reveal>
          <h2 class="meta" style="margin-bottom:16px;font-weight:500">${esc(i.heading)}</h2>
          <p class="body-lg">
            ${inline(i.columnA)}
          </p>
        </div>
        <div class="sc-b" data-reveal style="--d:.12s">
          <p class="body-lg" style="margin-bottom:22px">
            ${inline(i.columnB)}
          </p>
          <div class="chips" data-stagger="0.04">
${i.chips.map((c) => `            <span class="chip">${esc(c)}</span>`).join('\n')}
          </div>
          <p style="margin-top:26px"><a class="tlink" href="about/">${esc(i.linkText)} <span class="btn__ico" aria-hidden="true">↗</span></a></p>
        </div>
      </div>

      <div class="stats" data-stagger="0.07">
${i.stats.map((s) => `        <div class="stat" data-reveal><p class="stat__n num">${esc(s.value)}</p><p class="stat__l meta">${esc(s.label)}</p></div>`).join('\n')}
      </div>
    </div>
  </section>`;
}

function marquee(list, { rev, speed, label }) {
  return `  <div class="marquee${rev ? ' marquee--rev' : ''}" data-speed="${speed}" aria-label="${esc(label)}">
    <div class="marquee__track">
      <div class="marquee__group">
${marqueeItems(list)}
      </div>
    </div>
  </div>`;
}

/** One project card. Odd rows put text first (layout a), even rows image first (layout b). */
function card(p, i) {
  const a = i % 2 === 0;
  const c = p.card;
  const media = `          <div class="proj__media media media--reveal">
            ${img('', c.cover, { sizes: `(max-width:860px) 92vw, ${a ? 52 : 62}vw`, loading: 'lazy', indent: '            ' })}
          </div>`;
  const txt = `          <div class="proj__txt">
            <h3 class="h3 proj__title">${esc(c.title)} <span class="arw" aria-hidden="true">↗</span></h3>
            <p class="meta proj__client">${esc(c.client)}</p>
            <p class="proj__desc muted">${inline(c.description)}</p>
            <div class="proj__tags">
              ${tags(c.tags)}
            </div>
            <div class="proj__meta">
              <dl>
                <div><dt class="meta">Role</dt><dd>${esc(p.role)}</dd></div>
                <div><dt class="meta">Platform</dt><dd>${esc(p.platform)}</dd></div>
                <div><dt class="meta">Year</dt><dd class="num">${esc(p.year)}</dd></div>
              </dl>
            </div>
          </div>`;
  return `      <a class="proj proj--${a ? 'a' : 'b'}" href="work/${esc(p.slug)}/" data-cursor="View case">
        <p class="meta proj__idx num">${pad(i + 1)}</p>
        <div class="proj__body">
${a ? `${txt}\n${media}` : `${media}\n${txt}`}
        </div>
      </a>`;
}

function work(w, projects, idx) {
  const n = projects.length;
  const further = w.further.length
    ? `
      <div class="further">
        <div class="sec-label">
          <p class="meta sec-label__idx num">${pad(idx.further, 3)}</p>
          <p class="meta sec-label__txt">${esc(w.furtherLabel)}</p>
        </div>

        <ul class="wlist" data-stagger="0.06" aria-label="Further work">
${w.further
  .map(
    (f, i) => `          <li class="wrow" data-reveal>
            <span class="meta wrow__n num">${pad(i + 1)}</span>
            <div class="wrow__id">
              <h3 class="wrow__t">${esc(f.title)}</h3>
              <span class="meta wrow__c">${esc(f.company)}</span>
            </div>
            <p class="wrow__d">${inline(f.description)}</p>
            <div class="wrow__end">
              <span class="tag">${esc(f.tag)}</span>
              <span class="meta wrow__y num">${esc(f.years)}</span>
            </div>
          </li>`,
  )
  .join('\n')}
        </ul>
${w.furtherLink ? `\n        <p style="margin-top:clamp(44px,5.5vw,80px)"><a class="tlink" href="#contact">${esc(w.furtherLink)} <span class="btn__ico" aria-hidden="true">↗</span></a></p>\n` : ''}      </div>`
    : '';
  return `  <section class="section" id="work">
    <div class="shell">
      <div class="work__head">
        <div>
          <p class="meta" data-reveal>${esc(w.eyebrow)} — ${pad(1, 3)} / ${pad(n, 3)}</p>
          <h2 class="h2" data-reveal style="--d:.06s;margin-top:14px">${esc(w.heading)}</h2>
        </div>
        <p class="lead" style="max-width:34ch" data-reveal>${inline(w.intro)}</p>
      </div>

${projects.map(card).join('\n\n')}
${further}
    </div>
  </section>`;
}

const secLabel = (n, text, h2 = false) =>
  h2
    ? `      <div class="sec-label">
        <p class="meta sec-label__idx num">${pad(n, 3)}</p>
        <h2 class="meta sec-label__txt" style="font-weight:500">${esc(text)}</h2>
      </div>`
    : `      <div class="sec-label">
        <p class="meta sec-label__idx num">${pad(n, 3)}</p>
        <p class="meta sec-label__txt">${esc(text)}</p>
      </div>`;

function experience(x, n) {
  const items = x.items
    .map(
      (it, i) => `        <div class="xp__item">
          <button class="xp__btn" type="button" aria-expanded="false" aria-controls="xp-${i + 1}">
            <span class="meta xp__when num">${esc(it.when)}</span>
            <span class="xp__role">${esc(it.role)}</span>
            <span class="xp__co">${esc(it.company)}</span>
            <span class="xp__plus" aria-hidden="true"></span>
          </button>
          <div class="xp__panel" id="xp-${i + 1}" role="region">
            <div class="xp__panel-in">
              <div></div>
              <div>
                <ul class="xp__list">
${it.points.map((p) => `                  <li>${inline(p)}</li>`).join('\n')}
                </ul>
                <div class="xp__proj">${tags(it.tags)}</div>
              </div>
            </div>
          </div>
        </div>`,
    )
    .join('\n\n');
  return `  <section class="section" id="experience">
    <div class="shell">
${secLabel(n, x.label)}
      <h2 class="h2" data-reveal style="max-width:18ch;margin-bottom:clamp(36px,5vw,64px)">${inline(x.heading)}</h2>

      <div class="xp">
${items}
      </div>
    </div>
  </section>`;
}

function process(p, n) {
  const steps = p.steps
    .map(
      (s, i) => `          <article class="pstep" data-step="${pad(i + 1)}" data-reveal>
            <div class="pstep__hd"><span class="meta pstep__n num">${pad(i + 1)}</span><h3 class="pstep__t">${esc(s.title)}</h3></div>
            <p>${inline(s.body)}</p>
            <div class="pstep__tools">${tags(s.tools)}</div>
          </article>`,
    )
    .join('\n\n');
  return `  <section class="section process" id="process">
    <div class="shell">
${secLabel(n, p.label)}

      <div class="process__wrap">
        <aside class="process__aside">
          <p class="process__count num" aria-hidden="true"><span>01</span></p>
          <h2 class="h3" style="margin-top:22px">${inline(p.heading)}</h2>
          <p class="muted">${inline(p.intro)}</p>
        </aside>

        <div class="process__steps">
${steps}
        </div>
      </div>
    </div>
  </section>`;
}

function toolkit(t, n) {
  const groups = t.groups
    .map(
      (g, i) => `        <div class="kit__group" data-reveal>
          <div class="kit__gh"><p class="meta">${pad(i + 1)} — ${esc(g.name)}</p></div>
          <div class="kit__tags">
            ${tags(g.tools, 'kit__tag')}
          </div>
        </div>`,
    )
    .join('\n');
  return `  <section class="section" id="toolkit">
    <div class="shell">
${secLabel(n, t.label, true)}

      <div class="kit">
${groups}
      </div>
    </div>
  </section>`;
}

function teams(t, n) {
  const items = t.items
    .map(
      (it, i) => `        <div class="collab__item" tabindex="0" data-reveal>
          <span class="meta collab__idx num">${pad(i + 1)}</span>
          <span class="collab__spine" aria-hidden="true">${esc(it.title)}</span>
          <div class="collab__panel">
            <h3>${esc(it.title)}</h3>
            <p>${inline(it.body)}</p>
          </div>
        </div>`,
    )
    .join('\n\n');
  return `  <section class="section" id="teams">
    <div class="shell">
${secLabel(n, t.label)}
      <h2 class="h2" data-reveal style="max-width:20ch;margin-bottom:clamp(30px,4vw,52px)">${inline(t.heading)}</h2>

      <div class="collab" data-stagger="0.07">
${items}
      </div>
    </div>
  </section>`;
}

/** Section numbers continue on from the project count, so adding a project renumbers the rest. */
export function homeIndexes(home, projectCount) {
  let n = projectCount;
  const idx = {};
  if (home.work.further.length) idx.further = ++n;
  idx.experience = ++n;
  idx.process = ++n;
  idx.toolkit = ++n;
  idx.teams = ++n;
  idx.contact = ++n;
  return idx;
}

export function renderHome(c) {
  const { site, home } = c;
  const r = '';
  const idx = homeIndexes(home, c.projects.length);
  return join([
    head(site, r, {
      path: '',
      title: home.seo.title,
      description: home.seo.description,
      ogDescription: home.seo.shareDescription,
      ogType: 'website',
      image: site.portrait.src,
      twitterText: true,
      home: true,
    }),
    '',
    preloader(site),
    '',
    chrome(),
    '',
    nav(site, r, 'home'),
    '',
    menu(site, r, 'home'),
    '',
    '<main id="main" class="page">',
    '',
    hero(site, home.hero),
    '',
    intro(home.intro),
    '',
    marquee(home.industries.items, { speed: 48, label: home.industries.label }),
    '',
    work(home.work, c.projects, idx),
    '',
    experience(home.experience, idx.experience),
    '',
    process(home.process, idx.process),
    '',
    toolkit(home.toolkit, idx.toolkit),
    '',
    marquee(home.skills.items, { rev: true, speed: 52, label: home.skills.label }),
    '',
    teams(home.teams, idx.teams),
    '',
    resume(site, r),
    '',
    contact(site, { index: idx.contact, titleLines: home.contactTitle, whatsapp: true, availability: true }),
    '</main>',
    '',
    footer(site, r, 'home'),
  ]);
}
