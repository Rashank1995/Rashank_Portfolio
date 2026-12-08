// Escaping and inline-text helpers shared by every template.
// Runs in Node (build, API) and in the browser (admin live preview), so it
// must not import anything platform-specific.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', ' ': '&nbsp;' };

/** Escape a plain-text value for use in HTML text or a double-quoted attribute. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>" ]/g, (c) => ESC[c]);
}

/** Only http(s), mailto, tel, relative and in-page URLs survive; anything else becomes "#". */
export function safeUrl(url) {
  const u = String(url ?? '').trim();
  if (/^(https?:|mailto:|tel:)/i.test(u) || /^(#|\.{0,2}\/|[\w.-]+(\/|$|#|\?))/.test(u)) return u;
  return '#';
}

/**
 * Inline text with a tiny markup, escaped first so nothing else can inject HTML:
 *   *word*          -> <em class="em">word</em>   (the serif italic accent)
 *   **word**        -> <strong>word</strong>
 *   [label](url)    -> <a href="url">label</a>   (external links open in a new tab)
 */
export function inline(value) {
  let s = esc(value);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const href = safeUrl(url.replace(/&amp;/g, '&'));
    const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '';
    return `<a class="tlink" href="${esc(href)}"${ext}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em class="em">$1</em>');
  return s;
}

/** Join rendered fragments, dropping empty ones. */
export const join = (parts, sep = '\n') => parts.filter((p) => p !== '' && p != null && p !== false).join(sep);

/** Zero-pad an index: pad(4) -> "04", pad(4, 3) -> "004". */
export const pad = (n, width = 2) => String(n).padStart(width, '0');

/** Build a responsive <img>. `img` = { src, srcset: [[path, width]...], width, height, alt }. */
export function img(prefix, image, { sizes, loading, fetchpriority, parallax, alt, indent = '' } = {}) {
  const src = prefix + image.src;
  const set = (image.srcset || []).map(([p, w]) => `${prefix}${p} ${w}w`).join(', ');
  const attrs = [
    `src="${esc(src)}"`,
    set && `srcset="${esc(set)}"`,
    sizes && `sizes="${esc(sizes)}"`,
    `width="${image.width}" height="${image.height}"`,
    loading && `loading="${loading}"`,
    'decoding="async"',
    fetchpriority && `fetchpriority="${fetchpriority}"`,
    parallax && `data-parallax="${parallax}"`,
    `alt="${esc(alt ?? image.alt ?? '')}"`,
  ].filter(Boolean);
  return `<img ${attrs.join(`\n${indent}     `)}>`;
}

/** The smallest variant of an image, scaled — used for the "next project" thumbnail. */
export function smallest(image) {
  const list = [...(image.srcset || [])].sort((a, b) => a[1] - b[1]);
  if (!list.length) return { src: image.src, width: image.width, height: image.height };
  const [src, w] = list[0];
  return { src, width: w, height: Math.round((image.height * w) / image.width) };
}
