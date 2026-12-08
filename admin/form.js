// Builds editing forms from cms/schema.js. Every control edits the content
// object in place and calls ctx.onChange(); structural edits (add, remove,
// reorder) call ctx.rerender() so the form is rebuilt around the new shape.
//
// ctx = { onChange, rerender, errors: Map(path -> message), open: Set(path),
//         images: { upload(field) -> Promise<image>, choose() -> Promise<image>, url(path) },
//         files:  { upload(field, current) -> Promise<path> },
//         projects: [{ slug, title }] }

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
};
export { h };

let uid = 0;
const nextId = () => `f${++uid}`;

/** An empty value for a field, used when adding items. */
export function blank(field) {
  switch (field.kind) {
    case 'bool':
      return false;
    case 'tags':
    case 'lines':
    case 'strings':
    case 'list':
    case 'blocks':
    case 'order':
      return field.kind === 'lines' ? [''] : [];
    case 'group':
      return blankObject(field.fields);
    case 'image':
      return null;
    case 'select':
      return field.options[0];
    default:
      return '';
  }
}
export const blankObject = (fields) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, blank(f)]));

const labelOf = (field) => [field.label, !field.required && !['group', 'list', 'blocks', 'bool', 'tags', 'order'].includes(field.kind) ? h('span', { class: 'opt', text: ' (optional)' }) : null];

function wrap(field, path, ctx, control, id) {
  const err = ctx.errors.get(path);
  return h(
    'div',
    { class: `field${err ? ' has-error' : ''}`, 'data-path': path },
    h('label', { class: 'field__label', for: id }, labelOf(field)),
    field.help ? h('p', { class: 'field__help', text: field.help }) : null,
    control,
    err ? h('p', { class: 'field__error', text: err }) : null,
  );
}

function autosize(ta) {
  const fit = () => {
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight + 2}px`;
  };
  requestAnimationFrame(fit);
  ta.addEventListener('input', fit);
}

function textInput(field, value, onInput, id) {
  if (field.kind === 'paragraph') {
    const ta = h('textarea', { id, rows: 3, spellcheck: 'true' });
    ta.value = value ?? '';
    ta.addEventListener('input', () => onInput(ta.value));
    autosize(ta);
    return ta;
  }
  const input = h('input', { id, type: field.kind === 'url' ? 'url' : 'text', spellcheck: field.kind === 'url' ? 'false' : 'true', placeholder: field.kind === 'url' ? 'https://' : null });
  input.value = value ?? '';
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

/** Text, inline, paragraph, url and select fields. */
function scalar(field, obj, key, path, ctx) {
  const id = nextId();
  if (field.kind === 'select') {
    const sel = h('select', { id }, field.options.map((o) => h('option', { value: o, text: o })));
    sel.value = obj[key] ?? field.options[0];
    sel.addEventListener('change', () => {
      obj[key] = sel.value;
      ctx.onChange();
    });
    return wrap(field, path, ctx, sel, id);
  }
  if (field.kind === 'bool') {
    const cb = h('input', { id, type: 'checkbox' });
    cb.checked = !!obj[key];
    cb.addEventListener('change', () => {
      obj[key] = cb.checked;
      ctx.onChange();
    });
    return h('div', { class: 'field', 'data-path': path }, h('label', { class: 'check' }, cb, field.label));
  }
  if (field.kind === 'file') {
    const p = h('p', { class: 'image-field__path', text: obj[key] || 'No file' });
    const link = h('a', { class: 'btn btn--sm btn--ghost', href: obj[key] ? ctx.images.url(obj[key]) : '#', target: '_blank', rel: 'noopener', text: 'Open' });
    const up = h('button', {
      class: 'btn btn--sm',
      type: 'button',
      text: 'Upload a new version',
      onclick: async () => {
        const path2 = await ctx.files.upload(field, obj[key]);
        if (path2) {
          obj[key] = path2;
          ctx.onChange();
          ctx.rerender();
        }
      },
    });
    return wrap(field, path, ctx, h('div', { class: 'image-field__side' }, p, h('div', { class: 'add-row' }, link, up)), nextId());
  }
  const control = textInput(field, obj[key], (v) => {
    obj[key] = v;
    ctx.onChange();
  }, id);
  return wrap(field, path, ctx, control, id);
}

/** Chips: Enter or comma adds, × removes. */
function tagsField(field, obj, key, path, ctx) {
  if (!Array.isArray(obj[key])) obj[key] = [];
  const list = obj[key];
  const id = nextId();
  const box = h('div', { class: 'tags' });
  const input = h('input', { id, type: 'text', placeholder: 'Type and press Enter' });
  const draw = () => {
    box.replaceChildren(
      ...list.map((t, i) =>
        h('span', { class: 'tag' }, t, h('button', { type: 'button', 'aria-label': `Remove ${t}`, text: '×', onclick: () => { list.splice(i, 1); ctx.onChange(); draw(); input.focus(); } })),
      ),
      input,
    );
  };
  const add = () => {
    const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    list.push(...parts);
    input.value = '';
    ctx.onChange();
    draw();
    input.focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !input.value && list.length) {
      list.pop();
      ctx.onChange();
      draw();
      input.focus();
    }
  });
  input.addEventListener('blur', add);
  draw();
  return wrap(field, path, ctx, box, id);
}

const moveButtons = (arr, i, ctx) => [
  h('button', { class: 'icon-btn', type: 'button', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, text: '↑', onclick: (e) => { e.stopPropagation(); [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; ctx.onChange(); ctx.rerender(); } }),
  h('button', { class: 'icon-btn', type: 'button', title: 'Move down', 'aria-label': 'Move down', disabled: i === arr.length - 1, text: '↓', onclick: (e) => { e.stopPropagation(); [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; ctx.onChange(); ctx.rerender(); } }),
];
const removeButton = (arr, i, ctx, what = 'item') =>
  h('button', { class: 'icon-btn', type: 'button', title: `Remove ${what}`, 'aria-label': `Remove ${what}`, text: '✕', onclick: (e) => { e.stopPropagation(); arr.splice(i, 1); ctx.onChange(); ctx.rerender(); } });

/** Headline lines and lists of paragraphs: one input per entry. */
function stringsField(field, obj, key, path, ctx) {
  if (!Array.isArray(obj[key])) obj[key] = [];
  const arr = obj[key];
  const asPara = field.kind === 'strings' && field.item === 'paragraph';
  const rows = arr.map((v, i) => {
    const input = textInput({ kind: asPara ? 'paragraph' : 'inline' }, v, (val) => { arr[i] = val; ctx.onChange(); }, i === 0 ? `${path}-0` : nextId());
    input.setAttribute('aria-label', `${field.label || 'Entry'}, ${field.kind === 'lines' ? 'line' : 'entry'} ${i + 1}`);
    return h('div', { class: 'str-row' }, input, ...moveButtons(arr, i, ctx), removeButton(arr, i, ctx, field.kind === 'lines' ? 'line' : 'entry'));
  });
  const add = h('button', { class: 'btn btn--sm', type: 'button', text: field.kind === 'lines' ? '+ Add line' : '+ Add', onclick: () => { arr.push(''); ctx.onChange(); ctx.rerender(); } });
  return wrap(field, path, ctx, h('div', { class: 'items' }, rows, h('div', { class: 'add-row' }, add)), `${path}-0`);
}

function imageField(field, obj, key, path, ctx) {
  const img = obj[key];
  const thumb = h('div', { class: 'image-field__thumb', role: 'img', 'aria-label': img?.alt || 'No image' });
  if (img?.src) thumb.style.backgroundImage = `url("${ctx.images.url(smallestSrc(img))}")`;
  const set = (next) => {
    if (!next) return;
    obj[key] = { ...next, alt: obj[key]?.alt || next.alt || '' };
    ctx.onChange();
    ctx.rerender();
  };
  const altId = nextId();
  const alt = h('input', { id: altId, type: 'text', placeholder: 'Describe the image for people who can’t see it' });
  alt.value = img?.alt ?? '';
  alt.disabled = !img;
  alt.addEventListener('input', () => {
    if (obj[key]) obj[key].alt = alt.value;
    ctx.onChange();
  });
  const side = h(
    'div',
    { class: 'image-field__side' },
    h('div', { class: 'add-row' },
      h('button', { class: 'btn btn--sm', type: 'button', text: img ? 'Replace — upload' : 'Upload image', onclick: async () => set(await ctx.images.upload(field)) }),
      h('button', { class: 'btn btn--sm btn--ghost', type: 'button', text: 'Choose from media', onclick: async () => set(await ctx.images.choose(field)) }),
    ),
    h('label', { class: 'field__label', for: altId, text: 'Alt text' }),
    alt,
    img?.src ? h('p', { class: 'image-field__path', text: `${img.src} · ${img.width}×${img.height}` }) : null,
  );
  return wrap(field, path, ctx, h('div', { class: 'image-field' }, thumb, side), altId);
}
const smallestSrc = (img) => ([...(img.srcset || [])].sort((a, b) => a[1] - b[1])[0]?.[0] ?? img.src);

/** Which case studies are published, and in what order. */
function orderField(field, obj, key, path, ctx) {
  const arr = obj[key];
  const all = ctx.projects;
  const published = arr.filter((s) => all.some((p) => p.slug === s));
  const drafts = all.filter((p) => !arr.includes(p.slug));
  const title = (slug) => all.find((p) => p.slug === slug)?.title || slug;
  const rows = [
    ...published.map((slug) => {
      const i = arr.indexOf(slug);
      const cb = h('input', { type: 'checkbox', checked: true, 'aria-label': `Publish ${title(slug)}` });
      cb.addEventListener('change', () => { arr.splice(arr.indexOf(slug), 1); ctx.onChange(); ctx.rerender(); });
      return h('div', { class: 'order__row' }, cb, h('span', { text: title(slug) }), h('span', { class: 'pill pill--live', text: 'Published' }), ...moveButtons(arr, i, ctx));
    }),
    ...drafts.map((p) => {
      const cb = h('input', { type: 'checkbox', 'aria-label': `Publish ${p.title}` });
      cb.addEventListener('change', () => { arr.push(p.slug); ctx.onChange(); ctx.rerender(); });
      return h('div', { class: 'order__row is-off' }, cb, h('span', { text: p.title }), h('span', { class: 'pill', text: 'Draft' }));
    }),
  ];
  return wrap(field, path, ctx, h('div', { class: 'order' }, rows), nextId());
}

const summaryOf = (item, fields, fallback) => {
  for (const [k, f] of Object.entries(fields)) {
    const v = item?.[k];
    if (typeof v === 'string' && v.trim() && ['text', 'inline', 'paragraph'].includes(f.kind)) return v.replace(/\*+/g, '').slice(0, 80);
    if (Array.isArray(v) && f.kind === 'lines' && v[0]) return v.join(' ').replace(/\*+/g, '');
  }
  return fallback;
};

function itemCard(arr, i, fields, path, ctx, typeLabel) {
  const item = arr[i];
  const open = ctx.open.has(path);
  const body = h('div', { class: 'item__body' }, renderFields(fields, item, ctx, path));
  const card = h('div', { class: `item${open ? ' is-open' : ''}`, 'data-path': path });
  const toggle = () => {
    card.classList.toggle('is-open');
    if (card.classList.contains('is-open')) ctx.open.add(path);
    else ctx.open.delete(path);
  };
  const hasError = [...ctx.errors.keys()].some((k) => k.startsWith(path));
  card.append(
    h('div', { class: 'item__head', role: 'button', tabindex: '0', 'aria-expanded': String(open), onclick: toggle, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } } },
      typeLabel ? h('span', { class: 'item__type', text: typeLabel }) : null,
      h('span', { class: 'item__title', text: summaryOf(item, fields, `Item ${i + 1}`) + (hasError ? '  ⚠︎' : '') }),
      ...moveButtons(arr, i, ctx),
      removeButton(arr, i, ctx),
    ),
    body,
  );
  if (hasError && !open) {
    card.classList.add('is-open');
    ctx.open.add(path);
  }
  return card;
}

function listField(field, obj, key, path, ctx) {
  if (!Array.isArray(obj[key])) obj[key] = [];
  const arr = obj[key];
  const items = arr.map((_, i) => itemCard(arr, i, field.item, `${path}[${i + 1}]`, ctx));
  const add = h('button', {
    class: 'btn btn--sm',
    type: 'button',
    text: '+ Add',
    disabled: field.max && arr.length >= field.max,
    onclick: () => { arr.push(blankObject(field.item)); ctx.open.add(`${path}[${arr.length}]`); ctx.onChange(); ctx.rerender(); },
  });
  return wrap(field, path, ctx, h('div', { class: 'items' }, items, h('div', { class: 'add-row' }, add)), nextId());
}

function blocksField(field, obj, key, path, ctx) {
  if (!Array.isArray(obj[key])) obj[key] = [];
  const arr = obj[key];
  const items = arr.map((b, i) => {
    const type = field.types[b.type];
    return type ? itemCard(arr, i, type.fields, `${path}[${i + 1}]`, ctx, type.label) : h('p', { text: `Unknown block ${b.type}` });
  });
  const adds = Object.entries(field.types).map(([type, def]) =>
    h('button', {
      class: 'btn btn--sm',
      type: 'button',
      text: `+ ${def.label}`,
      onclick: () => { arr.push({ type, ...blankObject(def.fields) }); ctx.open.add(`${path}[${arr.length}]`); ctx.onChange(); ctx.rerender(); },
    }),
  );
  return wrap(field, path, ctx, h('div', { class: 'items' }, items, h('div', { class: 'add-row' }, adds)), nextId());
}

function groupField(field, obj, key, path, ctx, top) {
  if (!obj[key] || typeof obj[key] !== 'object') obj[key] = blankObject(field.fields);
  const hasError = [...ctx.errors.keys()].some((k) => k.startsWith(path + '.') || k === path);
  // Top-level sections start folded; groups nested inside an item are always open.
  const open = !top || ctx.open.has(path) || hasError;
  const d = h('details', { class: 'group', 'data-path': path, open }, h('summary', {}, field.label + (hasError ? '  ⚠︎' : '')), h('div', { class: 'group__body' }, renderFields(field.fields, obj[key], ctx, path)));
  d.addEventListener('toggle', () => (d.open ? ctx.open.add(path) : ctx.open.delete(path)));
  return d;
}

export function renderFields(fields, obj, ctx, base, top = false) {
  const frag = document.createDocumentFragment();
  for (const [key, field] of Object.entries(fields)) {
    const path = `${base}.${key}`;
    let el;
    switch (field.kind) {
      case 'group': el = groupField(field, obj, key, path, ctx, top); break;
      case 'tags': el = tagsField(field, obj, key, path, ctx); break;
      case 'lines':
      case 'strings': el = stringsField(field, obj, key, path, ctx); break;
      case 'list': el = listField(field, obj, key, path, ctx); break;
      case 'blocks': el = blocksField(field, obj, key, path, ctx); break;
      case 'image': el = imageField(field, obj, key, path, ctx); break;
      case 'order': el = orderField(field, obj, key, path, ctx); break;
      default: el = scalar(field, obj, key, path, ctx);
    }
    frag.append(el);
  }
  return frag;
}
