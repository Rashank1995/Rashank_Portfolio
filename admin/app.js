// Portfolio admin dashboard.
import { schemas, validateDoc, validateContent, SLUG } from '../cms/schema.js';
import { renderSite } from '../cms/site.js';
import { renderFields, blankObject, h } from './form.js';

const $ = (s) => document.querySelector(s);
const clone = (o) => structuredClone(o);
const SITE = new URL('../', location.href); // the site root, relative to /admin/
const DRAFT_KEY = 'cms:draft:v2';

const state = {
  mode: null, // 'local' | 'github'
  repo: null,
  content: null, // working copy being edited
  saved: null, // what is live (last loaded or published)
  versions: {}, // content path -> blob sha, for conflict checks
  deleted: new Set(), // case studies removed since the last publish
  showErrors: false,
  open: new Set(),
  blobs: new Map(), // asset path -> object URL for files uploaded this session
  busy: false,
};

// ---------------------------------------------------------------- API

async function api(action, { method = 'GET', body } = {}) {
  const res = await fetch(`../api/cms?action=${action}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json', 'X-CMS': '1' } : { 'X-CMS': '1' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON */
  }
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

// ---------------------------------------------------------------- UI helpers

let toastTimer;
function toast(msg, { error = false, html = false, ms = 4000 } = {}) {
  const t = $('#toast');
  t.className = `toast${error ? ' toast--err' : ''}`;
  if (html) t.innerHTML = msg;
  else t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

/** Small modal. fields = [{ name, label, value, help }] -> resolves to values or null. */
function ask({ title, text, fields = [], confirm = 'OK', danger = false, cancel = 'Cancel', alt = null }) {
  const dlg = $('#dialog');
  return new Promise((resolve) => {
    const inputs = fields.map((f) => {
      const input = h('input', { type: 'text', name: f.name, value: f.value ?? '', required: f.required !== false });
      if (f.oninput) input.addEventListener('input', () => f.oninput(input, form));
      return h('label', { class: 'field' }, h('span', { class: 'field__label', text: f.label }), f.help ? h('span', { class: 'field__help', text: f.help }) : null, input);
    });
    const form = h(
      'form',
      { method: 'dialog' },
      h('h2', { text: title }),
      text ? h('p', { class: 'muted', text }) : null,
      ...inputs,
      h('p', { class: 'form-error', hidden: true }),
      h('div', { class: 'dialog__actions' },
        h('button', { class: 'btn btn--ghost', type: 'button', value: 'cancel', text: cancel, onclick: () => dlg.close('cancel') }),
        alt ? h('button', { class: 'btn', type: 'button', value: 'alt', text: alt, onclick: () => dlg.close('alt') }) : null,
        h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, type: 'submit', value: 'ok', text: confirm }),
      ),
    );
    dlg.replaceChildren(form);
    dlg.onclose = () => {
      if (dlg.returnValue === 'alt') return resolve('alt');
      if (dlg.returnValue !== 'ok') return resolve(null);
      resolve(Object.fromEntries(fields.map((f, i) => [f.name, inputs[i].querySelector('input').value.trim()])));
    };
    dlg.returnValue = '';
    dlg.showModal();
    inputs[0]?.querySelector('input').select();
  });
}

// ---------------------------------------------------------------- documents

/** Every editable document: key -> { kind, title, get(content) }. */
function docs(content = state.content) {
  const list = {
    site: { kind: 'site', title: 'Site settings' },
    home: { kind: 'home', title: 'Home page' },
    about: { kind: 'about', title: 'About page' },
  };
  for (const slug of Object.keys(content.projects)) list[`project:${slug}`] = { kind: 'project', title: content.projects[slug].card?.title || slug, slug };
  return list;
}
const getDoc = (key, content = state.content) => (key.startsWith('project:') ? content.projects[key.slice(8)] : content[key]);
const isDirty = (key) => JSON.stringify(getDoc(key)) !== JSON.stringify(getDoc(key, state.saved));
const dirtyKeys = () => Object.keys(docs()).filter(isDirty);
const hasChanges = () => dirtyKeys().length > 0 || state.deleted.size > 0;

const keyPath = (key) => (key.startsWith('project:') ? `content/projects/${key.slice(8)}.json` : `content/${key}.json`);
function setDoc(content, key, value) {
  if (key.startsWith('project:')) {
    if (value === undefined) delete content.projects[key.slice(8)];
    else content.projects[key.slice(8)] = value;
  } else content[key] = value;
}

/** Move onto the latest saved content. Untouched docs take the latest copy; edited docs keep
 *  their edits unless listed in `drop`, in which case they take the latest copy too. */
function rebase(latest, drop = []) {
  const keys = new Set([...Object.keys(docs(latest.content)), ...Object.keys(docs())]);
  for (const key of keys) {
    const theirs = getDoc(key, latest.content);
    if (!isDirty(key) || drop.includes(key)) setDoc(state.content, key, theirs === undefined ? undefined : clone(theirs));
  }
  state.saved = clone(latest.content);
  state.versions = latest.versions;
}
const projectList = () =>
  Object.entries(state.content.projects).map(([slug, p]) => ({ slug, title: p.card?.title || slug, published: state.content.home.work.projects.includes(slug) }));

function saveDraft() {
  try {
    if (!hasChanges()) return localStorage.removeItem(DRAFT_KEY);
    // Only edited pages, each with the version it was edited from, so a draft can be
    // restored page by page even after other pages were published elsewhere.
    const edits = Object.fromEntries(dirtyKeys().map((k) => [k, getDoc(k)]));
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ edits, deleted: [...state.deleted], versions: state.versions, at: Date.now() }));
  } catch {
    /* storage full or blocked: the draft just isn't kept */
  }
}

function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return d && d.edits && d.versions ? d : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- status bar

function updateStatus() {
  const n = dirtyKeys().length + state.deleted.size;
  const s = $('#status');
  s.className = `status${n ? ' status--dirty' : ''}`;
  s.textContent = state.busy ? 'Publishing…' : n ? `${n} unpublished change${n > 1 ? 's' : ''}` : 'All changes published';
  $('#publish').disabled = !n || state.busy;
  $('#discard').disabled = !n || state.busy;
  $('#publish').textContent = state.mode === 'local' ? 'Save' : 'Publish';
  for (const a of document.querySelectorAll('.sidebar a[data-doc]')) {
    a.querySelector('.dot')?.remove();
    if (isDirty(a.dataset.doc)) a.append(h('span', { class: 'dot', title: 'Unpublished changes' }));
  }
}

function renderProjectNav() {
  const nav = $('#project-nav');
  nav.replaceChildren(
    ...projectList().map((p) =>
      h('a', { href: `#/project/${p.slug}`, 'data-nav': `project:${p.slug}`, 'data-doc': `project:${p.slug}` }, p.title, p.published ? null : h('span', { class: 'draft', text: 'draft' })),
    ),
  );
  for (const k of ['site', 'home', 'about']) document.querySelector(`.sidebar a[data-nav="${k}"]`).dataset.doc = k;
  highlightNav();
  updateStatus();
}

function highlightNav() {
  const r = route();
  const key = r.view === 'project' ? `project:${r.slug}` : r.view;
  for (const a of document.querySelectorAll('.sidebar a')) {
    if (a.dataset.nav === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// ---------------------------------------------------------------- preview

let previewTimer;
const previewPath = () => {
  const r = route();
  if (r.view === 'about') return { file: 'about/index.html', dir: 'about/' };
  if (r.view === 'project' && state.content.projects[r.slug]) return { file: `work/${r.slug}/index.html`, dir: `work/${r.slug}/`, slug: r.slug };
  return { file: 'index.html', dir: '' };
};

function schedulePreview(delay = 350) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, delay);
}

function renderPreview() {
  if (document.querySelector('.app').classList.contains('no-preview')) return;
  const { file, dir, slug } = previewPath();
  let content = state.content;
  // Drafts aren't on the site yet; preview them as if published.
  if (slug && !content.home.work.projects.includes(slug)) {
    content = { ...content, home: { ...content.home, work: { ...content.home.work, projects: [...content.home.work.projects, slug] } } };
  }
  let html;
  try {
    html = renderSite(content)[file];
  } catch (e) {
    html = `<p style="font:15px system-ui;padding:24px;color:#b42318">Can’t preview yet: ${String(e.message).replace(/</g, '&lt;')}</p>`;
  }
  // Files uploaded this session may not be deployed yet: show the local copy.
  for (const [p, url] of state.blobs) html = html.split(new RegExp(`(?:\\.\\./)*${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g')).join(url);
  const base = new URL(dir, SITE).href;
  const extra = `<base href="${base}"><style>.preloader{display:none!important}</style>`;
  html = html.replace('<head>', `<head>${extra}`);
  const frame = $('#preview');
  let y = 0;
  try {
    y = frame.dataset.file === file ? frame.contentWindow.scrollY : 0;
  } catch {
    /* not loaded */
  }
  frame.dataset.file = file;
  frame.onload = () => {
    try {
      frame.contentWindow.scrollTo(0, y);
      // Show everything that would normally animate in on scroll.
      frame.contentDocument.querySelectorAll('[data-reveal], .lines, .media--reveal').forEach((el) => el.classList.add('is-in'));
    } catch {
      /* ignore */
    }
  };
  frame.srcdoc = html;
  $('#preview-label').textContent = `Preview — /${dir}`;
}

// ---------------------------------------------------------------- media helpers

const assetUrl = (p) => state.blobs.get(p) || new URL(p, SITE).href;

const fileToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

const cleanName = (name) =>
  name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'image';

function pickFile(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept });
    input.addEventListener('change', () => resolve(input.files[0] || null));
    input.click();
  });
}

/** Resize an image in the browser to each width (never upscaling) and upload all sizes in one commit. */
async function uploadImage(file, widths = [800, 1600]) {
  const bitmap = await createImageBitmap(file);
  const base = `${cleanName(file.name)}-${Date.now().toString(36).slice(-4)}`;
  const sizes = [...new Set(widths.map((w) => Math.min(w, bitmap.width)))].sort((a, b) => a - b);
  const out = [];
  for (const w of sizes) {
    const hgt = Math.round((bitmap.height * w) / bitmap.width);
    const canvas = new OffscreenCanvas(w, hgt);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, w, hgt);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    out.push({ path: `assets/img/${base}-${w}.jpg`, blob, w, h: hgt });
  }
  toast('Uploading image…', { ms: 60000 });
  await api('upload', { method: 'POST', body: { files: await Promise.all(out.map(async (o) => ({ path: o.path, data: await fileToBase64(o.blob) }))) } });
  for (const o of out) state.blobs.set(o.path, URL.createObjectURL(o.blob));
  const big = out[out.length - 1];
  toast(state.mode === 'github' ? 'Image uploaded. It appears on the live site after the next deploy.' : 'Image saved.');
  return { src: big.path, srcset: out.map((o) => [o.path, o.w]), width: big.w, height: big.h, alt: '' };
}

async function uploadPdf(file, path) {
  if (file.size > 3 * 1024 * 1024) throw new Error('PDFs must be under 3 MB to upload here.');
  toast('Uploading PDF…', { ms: 60000 });
  await api('upload', { method: 'POST', body: { files: [{ path, data: await fileToBase64(file) }] } });
  state.blobs.set(path, URL.createObjectURL(file));
  toast('PDF uploaded.');
  return path;
}

/** Shown by "Choose from media": pick an existing image group. */
async function chooseImage() {
  const { files } = await api('media');
  const groups = imageGroups(files);
  const dlg = $('#dialog');
  return new Promise((resolve) => {
    const grid = h(
      'div',
      { class: 'media-grid', style: 'max-height:60vh;overflow:auto' },
      groups.map((g) =>
        h('button', { type: 'button', class: 'media-tile', style: 'cursor:pointer;text-align:left;padding:0;font:inherit;color:inherit', onclick: () => pick(g) },
          h('div', { class: 'media-tile__img', style: `background-image:url("${assetUrl(g.smallest)}")` }),
          h('div', { class: 'media-tile__meta' }, h('span', { class: 'media-tile__name', text: g.name })),
        ),
      ),
    );
    const pick = async (g) => {
      dlg.close('ok');
      const dims = await new Promise((res) => {
        const im = new Image();
        im.onload = () => res([im.naturalWidth, im.naturalHeight]);
        im.onerror = () => res([g.largestWidth || 1600, Math.round((g.largestWidth || 1600) * 0.75)]);
        im.src = assetUrl(g.largest);
      });
      resolve({ src: g.largest, srcset: g.variants.map((v) => [v.path, v.width]).filter((v) => v[1]), width: dims[0], height: dims[1], alt: '' });
    };
    dlg.replaceChildren(h('div', { style: 'display:grid;gap:14px' }, h('h2', { text: 'Choose an image' }), grid, h('div', { class: 'dialog__actions' }, h('button', { class: 'btn btn--ghost', type: 'button', text: 'Cancel', onclick: () => dlg.close('cancel') }))));
    dlg.onclose = () => dlg.returnValue !== 'ok' && resolve(null);
    dlg.returnValue = '';
    dlg.style.width = 'min(760px, calc(100% - 32px))';
    dlg.showModal();
  }).finally(() => (dlg.style.width = ''));
}

/** Group "name-800.jpg" + "name-1600.jpg" into one image with variants. */
function imageGroups(files) {
  const groups = new Map();
  for (const f of files) {
    if (!/\.(jpe?g|png|webp)$/i.test(f.path)) continue;
    const m = /^(.*)-(\d{2,4})\.(jpe?g|png|webp)$/i.exec(f.path);
    const key = m ? m[1] : f.path;
    const g = groups.get(key) || { name: key.replace(/^assets\/img\//, ''), variants: [], size: 0 };
    g.variants.push({ path: f.path, width: m ? Number(m[2]) : 0 });
    g.size += f.size;
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => {
    g.variants.sort((a, b) => a.width - b.width);
    g.smallest = g.variants[0].path;
    g.largest = g.variants[g.variants.length - 1].path;
    g.largestWidth = g.variants[g.variants.length - 1].width;
    return g;
  });
}

// ---------------------------------------------------------------- routes

function route() {
  const [, view = 'site', slug] = location.hash.replace(/^#\/?/, '#/').split('/');
  return { view, slug };
}

function render() {
  const r = route();
  const ed = $('#editor');
  highlightNav();
  if (r.view === 'site' || r.view === 'home' || r.view === 'about') renderDoc(r.view);
  else if (r.view === 'project' && state.content.projects[r.slug]) renderDoc(`project:${r.slug}`);
  else if (r.view === 'projects') renderProjects();
  else if (r.view === 'media') renderMedia();
  else if (r.view === 'history') renderHistory();
  else if (r.view === 'help') renderHelp();
  else location.hash = '#/site';
  schedulePreview(0);
  ed.scrollTop = 0;
}

function head(title, sub, ...actions) {
  return h('div', { class: 'editor__head' }, h('div', {}, h('h1', { text: title }), sub ? h('p', { class: 'muted', text: sub }) : null), h('div', { class: 'add-row' }, actions));
}

/** Errors for one document, keyed by form path. */
function errorsFor(key) {
  if (!state.showErrors) return new Map();
  const kind = docs()[key].kind;
  const out = new Map();
  for (const e of validateDoc(kind, getDoc(key))) {
    const i = e.indexOf(': ');
    out.set(e.slice(0, i), e.slice(i + 2));
  }
  return out;
}

function renderDoc(key) {
  const ed = $('#editor');
  const meta = docs()[key];
  const schema = schemas[meta.kind];
  const doc = getDoc(key);
  const errors = errorsFor(key);
  const ctx = {
    errors,
    open: state.open,
    projects: projectList(),
    onChange: () => {
      updateStatus();
      saveDraft();
      schedulePreview();
      if (state.showErrors) clearTimeout(ctx.t), (ctx.t = setTimeout(() => refreshErrors(key), 600));
    },
    rerender: () => {
      const y = ed.scrollTop;
      renderDoc(key);
      ed.scrollTop = y;
      if (key.startsWith('project:')) renderProjectNav();
    },
    images: {
      url: assetUrl,
      upload: async (field) => {
        const file = await pickFile('image/jpeg,image/png,image/webp');
        if (!file) return null;
        try {
          return await uploadImage(file, field.widths);
        } catch (e) {
          toast(e.message, { error: true });
          return null;
        }
      },
      choose: () => chooseImage().catch((e) => (toast(e.message, { error: true }), null)),
    },
    files: {
      upload: async (field, current) => {
        const file = await pickFile('application/pdf');
        if (!file) return null;
        try {
          // Replace the file in place so links to it keep working.
          return await uploadPdf(file, current && /\.pdf$/.test(current) ? current : `assets/docs/${cleanName(file.name)}.pdf`);
        } catch (e) {
          toast(e.message, { error: true });
          return null;
        }
      },
    },
  };

  const actions = [];
  if (meta.kind === 'project') {
    const slug = meta.slug;
    const live = state.content.home.work.projects.includes(slug);
    actions.push(
      h('span', { class: `pill${live ? ' pill--live' : ''}`, text: live ? 'Published' : 'Draft' }),
      h('button', { class: 'btn btn--sm btn--ghost', type: 'button', text: live ? 'Unpublish' : 'Publish on home page', onclick: () => togglePublished(slug) }),
      h('a', { class: 'btn btn--sm btn--ghost', href: new URL(`work/${slug}/`, SITE).href, target: '_blank', rel: 'noopener', text: 'Open ↗' }),
    );
  }
  const sub =
    meta.kind === 'site' ? 'Your details, links and resume — used on every page.' : meta.kind === 'project' ? `/work/${meta.slug}/` : null;
  const problems = errors.size
    ? h('div', { class: 'problems', role: 'alert' }, h('strong', { text: `${errors.size} thing${errors.size > 1 ? 's' : ''} to fix before publishing` }), h('ul', {}, [...errors].slice(0, 8).map(([p, m]) => h('li', { text: `${humanPath(schema, p)}: ${m}` }))))
    : null;
  ed.replaceChildren(head(meta.kind === 'project' ? meta.title : schema.label, sub, ...actions), problems || '', renderFields(schema.fields, doc, ctx, meta.kind, true));
}

function refreshErrors(key) {
  const r = route();
  const current = r.view === 'project' ? `project:${r.slug}` : r.view;
  if (current !== key) return;
  const ed = $('#editor');
  const y = ed.scrollTop;
  const focused = document.activeElement?.id;
  renderDoc(key);
  ed.scrollTop = y;
  if (focused) document.getElementById(focused)?.focus();
}

/** "home.hero.titleLines" -> "Hero › Headline" */
function humanPath(schema, path) {
  const parts = path.split('.').slice(1);
  const names = [];
  let fields = schema.fields;
  for (const raw of parts) {
    const m = /^([^[]+)(?:\[(\d+)\])?$/.exec(raw);
    if (!m || !fields) break;
    const f = fields[m[1]];
    if (!f) break;
    names.push(m[2] ? `${f.label} ${m[2]}` : f.label);
    fields = f.fields || f.item || null;
    if (f.kind === 'blocks') fields = null;
  }
  return names.join(' › ') || path;
}

function togglePublished(slug) {
  const list = state.content.home.work.projects;
  const i = list.indexOf(slug);
  if (i >= 0) list.splice(i, 1);
  else list.push(slug);
  renderProjectNav();
  render();
  saveDraft();
}

// ---------------------------------------------------------------- case studies

function blankProject(title) {
  const p = blankObject(schemas.project.fields);
  p.card.title = title;
  p.titleLines = [title];
  p.statementLines = [''];
  p.seo.title = `${title} — Case study by ${state.content.site.name}`;
  p.blocks = [{ type: 'section', label: '02', heading: 'The challenge', content: [{ type: 'text', text: '' }], process: false }];
  return p;
}

async function newProject(copyFrom) {
  const source = copyFrom ? state.content.projects[copyFrom] : null;
  const vals = await ask({
    title: source ? 'Duplicate case study' : 'New case study',
    text: 'It starts as a draft. Publish it on the home page when it’s ready.',
    confirm: 'Create',
    fields: [
      {
        name: 'title',
        label: 'Project name',
        value: source ? `${source.card.title} copy` : '',
        oninput: (input, form) => {
          const slugIn = form.querySelector('input[name=slug]');
          if (!slugIn.dataset.touched) slugIn.value = cleanName(input.value);
        },
      },
      { name: 'slug', label: 'Web address', help: 'Lowercase letters, numbers and hyphens: /work/your-address/', value: source ? `${copyFrom}-copy` : '' },
    ],
  });
  if (!vals) return;
  const slug = vals.slug || cleanName(vals.title);
  if (!SLUG.test(slug)) return toast('The address can only use lowercase letters, numbers and hyphens.', { error: true });
  if (state.content.projects[slug]) return toast('A case study already uses that address.', { error: true });
  const p = source ? clone(source) : blankProject(vals.title);
  if (source) {
    p.card.title = vals.title;
    p.seo.title = `${vals.title} — Case study by ${state.content.site.name}`;
  }
  state.content.projects[slug] = p;
  state.deleted.delete(slug);
  saveDraft();
  renderProjectNav();
  location.hash = `#/project/${slug}`;
}

async function deleteProject(slug) {
  const title = state.content.projects[slug].card.title;
  const ok = await ask({ title: `Delete “${title}”?`, text: 'Its page is removed from the site when you publish. Uploaded images stay in Media.', confirm: 'Delete', danger: true });
  if (!ok) return;
  delete state.content.projects[slug];
  state.content.home.work.projects = state.content.home.work.projects.filter((s) => s !== slug);
  if (state.saved.projects[slug]) state.deleted.add(slug);
  saveDraft();
  renderProjectNav();
  renderProjects();
}

function renderProjects() {
  const ed = $('#editor');
  const list = projectList();
  ed.replaceChildren(
    head('Case studies', 'Drafts stay off the site until you publish them on the home page.', h('button', { class: 'btn btn--primary btn--sm', type: 'button', text: '+ New case study', onclick: () => newProject() })),
    h('div', { class: 'cards' },
      list.map((p) => {
        const cover = state.content.projects[p.slug].card.cover;
        return h('div', { class: 'card' },
          h('div', { class: 'card__thumb', style: cover?.src ? `background-image:url("${assetUrl(cover.srcset?.[0]?.[0] || cover.src)}")` : '' }),
          h('div', { class: 'card__body' }, h('div', { class: 'card__title', text: p.title }), h('div', { class: 'card__sub', text: `/work/${p.slug}/` })),
          h('span', { class: `pill${p.published ? ' pill--live' : ''}`, text: p.published ? 'Published' : 'Draft' }),
          h('a', { class: 'btn btn--sm', href: `#/project/${p.slug}`, text: 'Edit' }),
          h('button', { class: 'btn btn--sm btn--ghost', type: 'button', text: 'Duplicate', onclick: () => newProject(p.slug) }),
          h('button', { class: 'btn btn--sm btn--danger', type: 'button', text: 'Delete', onclick: () => deleteProject(p.slug) }),
        );
      }),
    ),
    h('p', { class: 'muted', style: 'margin-top:18px', text: 'Change the order they appear in on the home page under Home page › Selected work.' }),
  );
}

// ---------------------------------------------------------------- media page

async function renderMedia() {
  const ed = $('#editor');
  ed.replaceChildren(head('Media', 'Images are resized for you (800 and 1600 px wide). PDFs up to 3 MB.'), h('p', { class: 'muted', text: 'Loading…' }));
  let files;
  try {
    ({ files } = await api('media'));
  } catch (e) {
    return ed.replaceChildren(head('Media'), h('p', { class: 'form-error', text: e.message }));
  }
  if (route().view !== 'media') return;
  const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf', multiple: true, hidden: true });
  const drop = h('div', { class: 'dropzone' }, 'Drop images or PDFs here, or ', h('button', { class: 'btn btn--sm', type: 'button', text: 'choose files', onclick: () => input.click() }), input);
  const handleFiles = async (list) => {
    for (const f of list) {
      try {
        if (f.type === 'application/pdf') await uploadPdf(f, `assets/docs/${cleanName(f.name)}.pdf`);
        else if (/^image\/(jpeg|png|webp)$/.test(f.type)) await uploadImage(f);
        else toast(`${f.name}: only JPG, PNG, WebP and PDF`, { error: true });
      } catch (e) {
        toast(`${f.name}: ${e.message}`, { error: true });
      }
    }
    renderMedia();
  };
  input.addEventListener('change', () => handleFiles([...input.files]));
  drop.addEventListener('dragover', (e) => (e.preventDefault(), drop.classList.add('is-over')));
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', (e) => (e.preventDefault(), drop.classList.remove('is-over'), handleFiles([...e.dataTransfer.files])));

  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast(`Copied ${text}`));
  const del = async (paths, name) => {
    const ok = await ask({ title: `Delete ${name}?`, text: 'This removes it from the site. Files still used on a page can’t be deleted.', confirm: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api('delete-media', { method: 'POST', body: { paths } });
      toast('Deleted.');
      renderMedia();
    } catch (e) {
      toast(e.data?.inUse ? 'Still used on the site — remove it from the page first.' : e.message, { error: true });
    }
  };
  const groups = imageGroups(files);
  const pdfs = files.filter((f) => f.path.endsWith('.pdf'));
  ed.replaceChildren(
    head('Media', 'Images are resized for you (800 and 1600 px wide). PDFs up to 3 MB.'),
    drop,
    h('h2', { class: 'meta', style: 'margin:8px 0 10px', text: `Images · ${groups.length}` }),
    h('div', { class: 'media-grid' },
      groups.map((g) =>
        h('div', { class: 'media-tile' },
          h('div', { class: 'media-tile__img', style: `background-image:url("${assetUrl(g.smallest)}")` }),
          h('div', { class: 'media-tile__meta' },
            h('span', { class: 'media-tile__name', text: g.name }),
            h('span', { class: 'muted', text: `${g.variants.length} size${g.variants.length > 1 ? 's' : ''} · ${Math.round(g.size / 1024)} KB` }),
            h('div', { class: 'media-tile__actions' }, h('button', { class: 'btn btn--sm btn--danger', type: 'button', text: 'Delete', onclick: () => del(g.variants.map((v) => v.path), g.name) })),
          ),
        ),
      ),
    ),
    h('h2', { class: 'meta', style: 'margin:26px 0 10px', text: `Documents · ${pdfs.length}` }),
    h('div', { class: 'cards' },
      pdfs.map((f) =>
        h('div', { class: 'card' },
          h('div', { class: 'card__body' }, h('div', { class: 'card__title', text: f.path.split('/').pop() }), h('div', { class: 'card__sub', text: `${f.path} · ${Math.round(f.size / 1024)} KB` })),
          h('a', { class: 'btn btn--sm btn--ghost', href: assetUrl(f.path), target: '_blank', rel: 'noopener', text: 'Open' }),
          h('button', { class: 'btn btn--sm btn--ghost', type: 'button', text: 'Copy path', onclick: () => copy(f.path) }),
          h('button', { class: 'btn btn--sm btn--danger', type: 'button', text: 'Delete', onclick: () => del([f.path], f.path.split('/').pop()) }),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- history & help

async function renderHistory() {
  const ed = $('#editor');
  if (state.mode === 'local') {
    return ed.replaceChildren(head('Publish history'), h('p', { class: 'muted', text: 'You’re editing locally: saves go to this folder. Use git to see history, then commit and push to publish.' }));
  }
  ed.replaceChildren(head('Publish history', state.repo ? `Recent commits on ${state.repo}` : null), h('p', { class: 'muted', text: 'Loading…' }));
  try {
    const { commits } = await api('history');
    if (route().view !== 'history') return;
    ed.replaceChildren(
      head('Publish history', `Every publish is a commit on GitHub; Vercel deploys each one. To undo a change, revert its commit on GitHub.`),
      h('div', { class: 'cards' },
        commits.map((c) =>
          h('div', { class: 'card' },
            h('div', { class: 'card__body' }, h('div', { class: 'card__title', text: c.message }), h('div', { class: 'card__sub', text: `${new Date(c.date).toLocaleString()} · ${c.author || ''}` })),
            h('a', { class: 'btn btn--sm btn--ghost', href: c.url, target: '_blank', rel: 'noopener', text: 'View on GitHub ↗' }),
          ),
        ),
      ),
    );
  } catch (e) {
    ed.replaceChildren(head('Publish history'), h('p', { class: 'form-error', text: e.message }));
  }
}

function renderHelp() {
  const ed = $('#editor');
  const tip = (code, what) => h('li', {}, h('code', { text: code }), ` — ${what}`);
  ed.replaceChildren(
    head('Writing tips'),
    h('div', { class: 'prose' },
      h('p', { text: 'Text fields accept a little formatting:' }),
      h('ul', {},
        tip('*word*', 'the serif italic accent used in headlines (“feel *simple*.”)'),
        tip('**word**', 'bold'),
        tip('[label](https://…)', 'a link. Links can’t contain brackets.'),
      ),
      h('p', { text: 'Headlines are entered one line per row, so you control where they break.' }),
      h('p', { text: 'Section numbers on the home page, the “001 / 003” counter, “Next project” links and the “Process applied” strip all update themselves.' }),
      h('p', { text: 'Changes are kept in this browser until you publish, so closing the tab doesn’t lose them.' }),
      h('p', { text: state.mode === 'github' ? 'Publishing makes one commit on GitHub. Vercel then rebuilds the site — it’s live in about a minute.' : 'You’re editing locally: Save writes to this folder. Commit and push to put it live.' }),
    ),
  );
}

// ---------------------------------------------------------------- publish

async function publish() {
  const problems = validateContent(state.content);
  if (problems.length) {
    state.showErrors = true;
    // Jump to the first document with a problem.
    const first = problems[0];
    const key = first.startsWith('project:') ? first.slice(0, first.indexOf('.')) : first.split('.')[0];
    const target = key.startsWith('project:') ? `#/project/${key.slice(8)}` : `#/${key}`;
    if (location.hash !== target && docs()[key]) location.hash = target;
    else render();
    toast(`${problems.length} thing${problems.length > 1 ? 's' : ''} to fix before publishing`, { error: true });
    return;
  }
  state.busy = true;
  updateStatus();
  const body = {
    docs: Object.fromEntries(dirtyKeys().map((k) => [k, getDoc(k)])),
    versions: state.versions,
    deleteProjects: [...state.deleted],
  };
  let conflict = null;
  try {
    const r = await api('save', { method: 'POST', body });
    state.versions = r.versions;
    state.saved = clone(state.content);
    state.deleted.clear();
    state.showErrors = false;
    saveDraft();
    if (state.mode === 'github')
      toast(r.unchanged ? 'Nothing changed.' : `Published. Live in about a minute. ${r.url ? `<a href="${r.url}" target="_blank" rel="noopener">See commit ↗</a>` : ''}`, { html: true, ms: 8000 });
    else toast('Saved to this folder. Commit and push to put it live.', { ms: 6000 });
  } catch (e) {
    if (e.status === 422 && e.data?.problems) {
      toast(e.data.problems.slice(0, 3).join(' · '), { error: true, ms: 9000 });
    } else if (e.status === 409) {
      conflict = e.data?.conflicts || [];
    } else if (e.status === 401) {
      showLogin('Your session ended. Sign in again — your changes are kept.');
    } else toast(e.message, { error: true });
  } finally {
    state.busy = false;
    updateStatus();
    renderProjectNav();
    render();
  }
  if (conflict) await resolveConflict(conflict);
}

/** Someone (often you, in another tab) published since this tab loaded. */
async function resolveConflict(keys) {
  const names = keys.map((k) => docs()[k]?.title || k).join(', ');
  const choice = await ask({
    title: 'Changed somewhere else',
    text: `${names} ${keys.length > 1 ? 'were' : 'was'} published from somewhere else (maybe another tab) since you opened ${keys.length > 1 ? 'them' : 'it'}. Publish your version over it, or load the latest and drop your changes to ${keys.length > 1 ? 'those pages' : 'that page'}?`,
    confirm: 'Publish mine',
    alt: 'Load latest',
    cancel: 'Decide later',
  });
  if (!choice) return;
  let latest;
  try {
    latest = await api('content');
  } catch (e) {
    return toast(e.message, { error: true });
  }
  rebase(latest, choice === 'alt' ? keys : []);
  saveDraft();
  renderProjectNav();
  render();
  updateStatus();
  if (choice === 'alt') toast('Loaded the latest version.');
  else await publish();
}

async function discard() {
  const ok = await ask({ title: 'Discard all unpublished changes?', text: 'This can’t be undone.', confirm: 'Discard', danger: true });
  if (!ok) return;
  state.content = clone(state.saved);
  state.deleted.clear();
  state.showErrors = false;
  saveDraft();
  renderProjectNav();
  if (route().view === 'project' && !state.content.projects[route().slug]) location.hash = '#/projects';
  else render();
}

// ---------------------------------------------------------------- boot

function showLogin(message) {
  $('#app').hidden = true;
  $('#setup').hidden = true;
  $('#login').hidden = false;
  const err = $('#login-error');
  err.hidden = !message;
  err.textContent = message || '';
  $('#login-form [name=password]').focus();
}

async function loadApp() {
  const data = await api('content');
  state.mode = data.mode;
  state.repo = data.repo;
  state.saved = data.content;
  state.versions = data.versions;
  state.content = clone(data.content);
  const draft = loadDraft();
  if (draft) {
    // Restore each edited page whose saved copy hasn't changed since the draft was made.
    const same = (path) => draft.versions[path] === data.versions[path];
    const skipped = [];
    for (const [key, doc] of Object.entries(draft.edits)) {
      if (same(keyPath(key))) setDoc(state.content, key, doc);
      else skipped.push(key.startsWith('project:') ? doc.card?.title || key.slice(8) : docs()[key].title);
    }
    for (const slug of draft.deleted || []) {
      if (same(keyPath(`project:${slug}`)) && state.content.projects[slug]) {
        delete state.content.projects[slug];
        state.deleted.add(slug);
      }
    }
    if (skipped.length) {
      toast(`Restored your unpublished changes, except ${skipped.join(', ')}: ${skipped.length > 1 ? 'those were' : 'that was'} published from somewhere else since. Your old version is kept in this browser.`, { ms: 10000 });
      try {
        localStorage.setItem(`${DRAFT_KEY}:old`, JSON.stringify(draft));
      } catch {
        /* ignore */
      }
    } else if (hasChanges()) toast('Restored your unpublished changes from last time.');
    saveDraft();
  }
  $('#login').hidden = true;
  $('#setup').hidden = true;
  $('#app').hidden = false;
  $('#mode').textContent =
    state.mode === 'github'
      ? `Publishing to ${state.repo} · ${data.branch} — live about a minute after you publish`
      : 'Editing locally — Save writes to this folder; commit and push to publish';
  renderProjectNav();
  render();
}

async function boot() {
  let session;
  try {
    session = await api('session');
  } catch (e) {
    $('#setup').hidden = false;
    $('#setup-msg').textContent = e.status === 503 ? e.message : `Can’t reach the admin API (${e.message}).`;
    return;
  }
  if (!session.authenticated) return showLogin();
  try {
    await loadApp();
  } catch (e) {
    if (e.status === 401) showLogin();
    else {
      $('#setup').hidden = false;
      $('#setup-msg').textContent = e.message;
    }
  }
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  try {
    await api('login', { method: 'POST', body: { password: e.target.password.value } });
    e.target.password.value = '';
    if (state.content) {
      $('#login').hidden = true;
      $('#app').hidden = false;
    } else await loadApp();
  } catch (err) {
    showLogin(err.message);
  } finally {
    btn.disabled = false;
  }
});

$('#publish').addEventListener('click', publish);
$('#discard').addEventListener('click', discard);
$('#logout').addEventListener('click', async () => {
  if (hasChanges()) saveDraft();
  await api('logout', { method: 'POST' }).catch(() => {});
  location.reload();
});
$('#toggle-preview').addEventListener('click', (e) => {
  const app = $('.app');
  const wide = matchMedia('(min-width: 1101px)').matches;
  const on = wide ? app.classList.toggle('no-preview') === false : app.classList.toggle('preview-open');
  e.currentTarget.setAttribute('aria-pressed', String(on));
  if (on) schedulePreview(0);
});
for (const b of document.querySelectorAll('.seg button')) {
  b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('.seg button')) x.setAttribute('aria-pressed', String(x === b));
    $('#preview-pane').classList.toggle('is-mobile', b.dataset.width === 'mobile');
  });
}
window.addEventListener('hashchange', () => state.content && render());
window.addEventListener('beforeunload', (e) => {
  if (state.content && hasChanges()) {
    saveDraft();
    e.preventDefault();
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    if (!$('#publish').disabled) publish();
  }
});

boot();
