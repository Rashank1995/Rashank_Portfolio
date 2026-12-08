// What every content document contains. The admin builds its forms from this,
// and the build/API validate against it before anything is published.
//
// Field kinds:
//   text      one line of plain text
//   inline    text with the light markup: *serif italic*, **bold**, [link](url)
//   paragraph like inline, but edited in a multi-line box
//   url       a link (https://, mailto:, or a site path)
//   file      a path to an uploaded file in assets/ (PDF)
//   image     { src, srcset, width, height, alt } — uploaded through the media library
//   bool      on/off
//   tags      list of short strings
//   lines     list of inline lines (display titles, one per line)
//   group     object with its own `fields`
//   list      list of objects, each shaped by `item`
//   blocks    list of typed objects, `types` maps type -> fields

const t = (label, extra = {}) => ({ kind: 'text', label, required: true, ...extra });
const opt = (kind, label, extra = {}) => ({ kind, label, ...extra });
const inl = (label, extra = {}) => ({ kind: 'inline', label, required: true, ...extra });
const para = (label, extra = {}) => ({ kind: 'paragraph', label, required: true, ...extra });
const group = (label, fields, extra = {}) => ({ kind: 'group', label, fields, ...extra });
const list = (label, item, extra = {}) => ({ kind: 'list', label, item, ...extra });
const tags = (label, extra = {}) => ({ kind: 'tags', label, ...extra });
const lines = (label, extra = {}) => ({ kind: 'lines', label, min: 1, ...extra });
const image = (label, extra = {}) => ({ kind: 'image', label, required: true, ...extra });

const seo = (share = true) =>
  group('Search & sharing', {
    title: t('Page title', { help: 'Shown in the browser tab and search results.' }),
    description: { kind: 'paragraph', label: 'Search description', required: true, max: 300 },
    ...(share ? { shareDescription: opt('paragraph', 'Social share description') } : {}),
  });

export const schemas = {
  site: {
    label: 'Site settings',
    fields: {
      name: t('Your name'),
      role: t('Role / title'),
      url: { kind: 'url', label: 'Live site address', required: true, help: 'Used for search engines and share links. Must end with /' },
      email: t('Email'),
      phone: group('Phone', {
        display: t('As shown on the site'),
        countryCode: t('Country code (digits only)', { pattern: '^\\d{1,4}$' }),
        number: t('Number (digits only)', { pattern: '^\\d{5,14}$' }),
      }),
      whatsapp: group('WhatsApp', { show: opt('bool', 'Show on home page contact'), label: opt('text', 'Label') }),
      socials: list('Social links', { label: t('Name'), url: { kind: 'url', label: 'Link', required: true }, handle: t('Handle shown') }),
      location: group('Location', { city: t('City'), country: t('Country'), countryCode: t('Country code (2 letters)', { pattern: '^[A-Z]{2}$' }) }),
      availability: group('Availability badge', { show: opt('bool', 'Show badge'), text: t('Text') }),
      contact: group('Contact', { cta: t('Button label'), blurb: para('Blurb') }),
      resume: group('Resume', {
        file: { kind: 'file', label: 'Resume PDF', required: true, accept: 'application/pdf' },
        eyebrow: t('Small label'),
        heading: t('Heading'),
        button: t('Button label'),
      }),
      portrait: image('Portrait photo', { widths: [480, 900] }),
      seo: group('Search', { themeColor: t('Browser theme colour', { pattern: '^#[0-9a-fA-F]{6}$' }), knowsAbout: tags('Topics you know (for search engines)') }),
    },
  },

  home: {
    label: 'Home page',
    fields: {
      seo: seo(),
      hero: group('Hero', {
        years: t('Experience badge'),
        titleLines: lines('Headline', { help: 'One line per row. Wrap a word in *asterisks* for the serif italic.' }),
        blurb: para('Intro paragraph'),
        ctaPrimary: t('Main button'),
        ctaSecondary: t('Second button'),
        orbitText: t('Text circling the portrait'),
        caption: t('Portrait caption'),
      }),
      intro: group('About in short', {
        statement: para('Big statement'),
        heading: t('Label'),
        columnA: para('First column'),
        columnB: para('Second column'),
        chips: tags('Skill chips'),
        linkText: t('Link to About page'),
        stats: list('Stats', { value: t('Number'), label: t('Label') }, { max: 6 }),
      }),
      industries: group('Industries ticker', { label: t('Description for screen readers'), items: tags('Industries') }),
      work: group('Selected work', {
        eyebrow: t('Small label'),
        heading: t('Heading'),
        intro: para('Intro'),
        projects: { kind: 'order', label: 'Published case studies, in order', help: 'Case studies not listed here stay as drafts.' },
        furtherLabel: t('"Further work" label'),
        further: list('Further work', { title: t('Project'), company: t('Company'), description: inl('One-line description'), tag: t('Tag'), years: t('Years') }),
        furtherLink: opt('text', 'Link under further work'),
      }),
      experience: group('Experience', {
        label: t('Section label'),
        heading: inl('Heading'),
        items: list('Roles', { when: t('Dates'), role: t('Role'), company: t('Company'), points: { kind: 'strings', label: 'Highlights', item: 'paragraph' }, tags: tags('Tags') }),
      }),
      process: group('How I work', {
        label: t('Section label'),
        heading: inl('Heading'),
        intro: para('Intro'),
        steps: list('Steps', { title: t('Step name'), body: para('Description'), tools: tags('Tools') }, { help: 'Step names also appear as the "Process applied" strip on case studies.' }),
      }),
      toolkit: group('Toolkit', { label: t('Section label'), groups: list('Groups', { name: t('Group name'), tools: tags('Tools') }) }),
      skills: group('Skills ticker', { label: t('Description for screen readers'), items: tags('Skills') }),
      teams: group('Working across teams', { label: t('Section label'), heading: inl('Heading'), items: list('Teams', { title: t('Team'), body: para('How you work with them') }) }),
      contactTitle: lines('Contact headline'),
    },
  },

  about: {
    label: 'About page',
    fields: {
      seo: seo(),
      eyebrow: t('Small label'),
      titleLines: lines('Headline'),
      lead: para('Opening paragraph'),
      paragraphs: { kind: 'strings', label: 'Paragraphs', item: 'paragraph' },
      chips: tags('Skill chips'),
      principles: group('Principles', { label: t('Section label'), items: list('Principles', { title: inl('Principle'), body: para('Explanation') }) }),
      contactTitle: lines('Contact headline'),
    },
  },

  project: {
    label: 'Case study',
    fields: {
      seo: seo(false),
      card: group('Card on the home page', {
        title: t('Project name'),
        client: t('Client line'),
        description: para('Short description'),
        tags: tags('Tags'),
        cover: image('Cover image', { widths: [800, 1600] }),
      }),
      kicker: t('Discipline line', { help: 'e.g. "UI/UX Design · Healthcare · Mobile". The number is added automatically.' }),
      titleLines: lines('Headline'),
      summary: para('Summary'),
      client: t('Client'),
      role: t('Your role'),
      platform: t('Platform'),
      year: t('Year'),
      pdf: { kind: 'url', label: 'Full story PDF', help: 'A link, or upload a PDF in Media and paste its path.' },
      heroImage: image('Hero image', { widths: [800, 1600] }),
      statementLines: lines('Statement'),
      blocks: {
        kind: 'blocks',
        label: 'Page sections',
        types: {
          section: {
            label: 'Text section',
            fields: {
              label: t('Number label', { help: 'e.g. "02" or "04 — 05"' }),
              heading: inl('Heading'),
              content: {
                kind: 'blocks',
                label: 'Content',
                types: {
                  text: { label: 'Paragraph', fields: { text: para('Text') } },
                  findings: { label: 'Findings', fields: { items: list('Findings', { label: t('Label'), title: inl('Title'), body: para('Text') }) } },
                  note: { label: 'Note', fields: { label: t('Label'), text: para('Text') } },
                  button: { label: 'Button', fields: { label: t('Label'), url: { kind: 'url', label: 'Link', required: true } } },
                },
              },
              process: opt('bool', 'Show the "Process applied" strip'),
            },
          },
          figure: {
            label: 'Image',
            fields: {
              image: image('Image', { widths: [800, 1600] }),
              ratio: { kind: 'select', label: 'Frame', options: ['16/10', '16/9', '4/3', '1/1'], required: true },
              caption: opt('inline', 'Caption'),
            },
          },
          metrics: {
            label: 'Impact metrics',
            fields: {
              label: t('Number label'),
              heading: inl('Heading'),
              items: list('Metrics', { value: t('Value'), label: inl('What it measures'), from: opt('inline', 'Compared with') }, { min: 1 }),
            },
          },
        },
      },
    },
  },
};

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Validate a value against a field. Returns a list of "path: problem" strings. */
function check(field, value, at, out) {
  const empty = value == null || value === '' || (Array.isArray(value) && !value.length);
  if (empty) {
    if (field.required || (field.min && field.kind !== 'tags')) out.push(`${at}: required`);
    return;
  }
  switch (field.kind) {
    case 'text':
    case 'inline':
    case 'paragraph':
    case 'url':
    case 'file':
    case 'select':
      if (typeof value !== 'string') return out.push(`${at}: should be text`);
      if (field.pattern && !new RegExp(field.pattern).test(value)) out.push(`${at}: wrong format`);
      if (field.max && value.length > field.max) out.push(`${at}: longer than ${field.max} characters`);
      if (field.kind === 'url' && !/^(https?:\/\/|mailto:|tel:|assets\/|#)/.test(value)) out.push(`${at}: should start with https://`);
      if (field.kind === 'file' && !/^assets\/[\w./-]+$/.test(value)) out.push(`${at}: should be a file in assets/`);
      if (field.kind === 'select' && !field.options.includes(value)) out.push(`${at}: not one of ${field.options.join(', ')}`);
      break;
    case 'bool':
      if (typeof value !== 'boolean') out.push(`${at}: should be on or off`);
      break;
    case 'tags':
    case 'lines':
    case 'strings':
    case 'order':
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) out.push(`${at}: should be a list of text`);
      else if (field.min && value.length < field.min) out.push(`${at}: needs at least ${field.min}`);
      break;
    case 'image':
      if (typeof value !== 'object' || !/^assets\/img\/[\w.-]+$/.test(value.src || '') || !(value.width > 0) || !(value.height > 0))
        out.push(`${at}: incomplete image`);
      else if (!value.alt) out.push(`${at}.alt: describe the image for screen readers`);
      break;
    case 'group':
      if (typeof value !== 'object' || Array.isArray(value)) return out.push(`${at}: should be a group`);
      for (const [k, f] of Object.entries(field.fields)) check(f, value[k], `${at}.${k}`, out);
      break;
    case 'list':
      if (!Array.isArray(value)) return out.push(`${at}: should be a list`);
      if (field.min && value.length < field.min) out.push(`${at}: needs at least ${field.min}`);
      if (field.max && value.length > field.max) out.push(`${at}: at most ${field.max}`);
      value.forEach((v, i) => check({ kind: 'group', fields: field.item }, v, `${at}[${i + 1}]`, out));
      break;
    case 'blocks':
      if (!Array.isArray(value)) return out.push(`${at}: should be a list`);
      value.forEach((v, i) => {
        const type = field.types[v?.type];
        if (!type) return out.push(`${at}[${i + 1}]: unknown block "${v?.type}"`);
        check({ kind: 'group', fields: type.fields }, v, `${at}[${i + 1}]`, out);
      });
      break;
  }
}

export function validateDoc(kind, doc) {
  const out = [];
  check({ kind: 'group', fields: schemas[kind].fields }, doc, kind, out);
  return out;
}

export function validateContent(content) {
  const out = [...validateDoc('site', content.site), ...validateDoc('home', content.home), ...validateDoc('about', content.about)];
  for (const [slug, p] of Object.entries(content.projects)) {
    if (!SLUG.test(slug)) out.push(`project "${slug}": address may only use a-z, 0-9 and hyphens`);
    out.push(...validateDoc('project', p).map((e) => e.replace(/^project/, `project:${slug}`)));
  }
  for (const slug of content.home.work.projects) if (!content.projects[slug]) out.push(`home.work.projects: no case study "${slug}"`);
  if (!content.home.work.projects.length) out.push('home.work.projects: publish at least one case study');
  if (!/\/$/.test(content.site.url)) out.push('site.url: must end with /');
  return out;
}
