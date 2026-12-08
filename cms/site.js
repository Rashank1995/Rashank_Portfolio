// Render the whole site from content. Pure: no file or network access, so the
// build script, the API and the admin's live preview all produce identical pages.
//
// content = { site, home, about, projects: { [slug]: project } }
// Only projects listed in home.work.projects are published, in that order;
// any other project file is a draft.

import { renderHome } from './render/home.js';
import { renderAbout } from './render/about.js';
import { renderProject } from './render/project.js';
import { esc } from './lib/html.js';

export function published(content) {
  return content.home.work.projects.filter((slug) => content.projects[slug]).map((slug) => ({ slug, ...content.projects[slug] }));
}

function sitemap(site, projects) {
  const url = (path, freq, prio) => `  <url><loc>${esc(site.url + path)}</loc><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[url('', 'monthly', '1.0'), url('about/', 'monthly', '0.8'), ...projects.map((p) => url(`work/${p.slug}/`, 'yearly', '0.9'))].join('\n')}
</urlset>
`;
}

/** Returns { [path]: fileContents } for every generated file. */
export function renderSite(content) {
  const c = { ...content, projects: published(content) };
  const files = {
    'index.html': renderHome(c),
    'about/index.html': renderAbout(c),
    'sitemap.xml': sitemap(c.site, c.projects),
  };
  c.projects.forEach((p, i) => {
    files[`work/${p.slug}/index.html`] = renderProject(c, i);
  });
  return files;
}

/** Render one page by its path, for the live preview. */
export function renderPage(content, path) {
  return renderSite(content)[path];
}
