/* Render project items from data/projects.json.
   Home:     <ol class="project-list" data-projects-src="data/projects.json" data-featured-only data-limit="4">
   Projects: <div data-projects-src="../data/projects.json" data-grouped data-show-highlights>
   - data-grouped: one section per entry in "groups" (in that order); projects without a known group go last.
   - data-show-highlights: show each project's "highlights" (max 3).
   - "photos" (max 8): the one marked "cover": true (else the first) becomes the thumbnail,
     which opens js/viewer.js at that photo; a "+N" badge shows for more than one.
     Make the files with tools/make_images.py.
   - "id" (optional, written by hand, e.g., "photomoa"): the item's anchor, so projects/#photomoa
     links straight to it. Lowercase letters, digits, and hyphens; unique within the file.
   Add or edit projects in the JSON file; this script needs no changes. */
(function () {
  'use strict';

  const { el, safeUrl, siteRootOf, link } = window.SiteRender;
  const MAX_TAGS = 4;
  const MAX_HIGHLIGHTS = 3;
  const MAX_PHOTOS = 8;
  const BUTTONS = [['github', 'GitHub'], ['report', 'Report'], ['demo', 'Demo']];
  const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

  /** Up to MAX_PHOTOS valid entries from "photos"; captionless photos get a fallback alt. */
  function photosOf(project, root) {
    return (project.photos || [])
      .map((photo) => photo || {})
      .filter((photo) => safeUrl(photo.src, root))
      .slice(0, MAX_PHOTOS)
      .map((photo, i) => ({
        src: safeUrl(photo.src, root),
        alt: photo.alt || (photo.caption ? '' : `${project.title}, photo ${i + 1}`),
        caption: photo.caption || '',
        cover: photo.cover === true,
      }));
  }

  /** 16:10 thumbnail files made from a photo by tools/make_images.py:
      "name.webp" -> "name-thumb-400.webp" (1x desktop) and "name-thumb-800.webp" (2x, mobile).
      A photo the script didn't make is used as is. */
  function thumbSources(photoSrc) {
    const match = /^(.*)\.webp$/i.exec(photoSrc);
    if (!match) return { src: photoSrc, srcset: '' };
    return {
      src: `${match[1]}-thumb-400.webp`,
      srcset: `${match[1]}-thumb-400.webp 400w, ${match[1]}-thumb-800.webp 800w`,
    };
  }

  // Photo URLs in the JSON are full URLs on the asset host (e.g., "https://assets.by-hahn.com/projects/x.webp");
  // paths written from the site root work too.
  // The thumbnail comes from the cover photo (else the first) and opens the viewer there;
  // without JS it links to that photo.
  // Returns null without photos, so the item renders text-only instead of an empty box.
  function thumbnail(project, root) {
    const photos = photosOf(project, root);
    if (!photos.length) return null;
    const start = Math.max(0, photos.findIndex((photo) => photo.cover));
    const cover = photos[start];

    const sources = thumbSources(cover.src);
    const img = el('img');
    img.src = sources.src;
    if (sources.srcset) {
      img.srcset = sources.srcset;
      img.sizes = '(max-width: 640px) 100vw, 200px'; // full width once the item stacks
    }
    img.alt = ''; // the link's label names it
    img.width = 200;
    img.height = 125;
    img.loading = 'lazy';
    img.decoding = 'async';

    const box = el('a', 'project__thumb');
    box.href = cover.src;
    box.setAttribute('aria-label', `${project.title}: view ${photos.length === 1 ? 'photo' : `${photos.length} photos`}`);
    box.append(img);
    if (photos.length > 1) {
      const badge = el('span', 'project__count', `+${photos.length - 1}`);
      badge.setAttribute('aria-hidden', 'true');
      box.append(badge);
    }
    // Start fetching the cover's full-size photo as soon as the visitor shows intent
    const warm = () => window.SiteViewer && window.SiteViewer.preload(cover.src);
    box.addEventListener('pointerenter', warm, { once: true });
    box.addEventListener('focus', warm, { once: true });
    box.addEventListener('click', (event) => {
      if (!window.SiteViewer) return;
      event.preventDefault();
      window.SiteViewer.open(photos, box, start);
    });
    return box;
  }

  function item(project, root, options) {
    const li = el('li', 'project');
    if (typeof project.id === 'string' && ID_PATTERN.test(project.id)) li.id = project.id;
    const body = el('div', 'project__body');

    const title = el('h3', 'project__title');
    const url = safeUrl(project.url, root);
    title.append(url ? link(url, project.title) : document.createTextNode(project.title || ''));
    body.append(title);

    if (project.description) body.append(el('p', 'project__desc', project.description));

    const highlights = options.showHighlights ? (project.highlights || []).slice(0, MAX_HIGHLIGHTS) : [];
    if (highlights.length) {
      const list = el('ul', 'project__highlights');
      highlights.forEach((text) => list.append(el('li', null, text)));
      body.append(list);
    }

    const meta = [project.role, project.team ? `Team of ${project.team}` : '', project.year].filter(Boolean);
    if (meta.length) body.append(el('p', 'meta', meta.join(' · ')));

    const tags = (project.tags || []).slice(0, MAX_TAGS);
    if (tags.length) {
      const list = el('ul', 'chips');
      list.setAttribute('aria-label', 'Technologies');
      tags.forEach((tag) => list.append(el('li', 'chip', tag)));
      body.append(list);
    }

    const buttons = BUTTONS
      .map(([key, label]) => [safeUrl(project.links && project.links[key], root), label])
      .filter(([href]) => href);
    if (buttons.length) {
      const list = el('ul', 'link-buttons');
      buttons.forEach(([href, label]) => {
        const entry = el('li');
        entry.append(link(href, label, 'btn-sm'));
        list.append(entry);
      });
      body.append(list);
    }

    const thumb = thumbnail(project, root);
    if (thumb) li.append(thumb);
    else li.classList.add('project--text-only');
    li.append(body);
    return li;
  }

  function projectList(projects, root, options) {
    const list = el('ol', 'project-list');
    list.append(...projects.map((project) => item(project, root, options)));
    return list;
  }

  /** One <section> per group, in the order the JSON lists the groups. */
  function groupedSections(projects, groups, root, options) {
    const known = new Set(groups.map((g) => g.id));
    const buckets = groups
      .map((group) => ({ ...group, projects: projects.filter((p) => p.group === group.id) }))
      .concat([{ id: 'other', label: 'Other', projects: projects.filter((p) => !known.has(p.group)) }])
      .filter((group) => group.projects.length);

    return buckets.map((group) => {
      const section = el('section', 'project-group');
      const heading = el('h2', 'section-heading', group.label);
      heading.id = `group-${group.id}`;
      section.setAttribute('aria-labelledby', heading.id);
      // The space keeps "University 2023 – Present" readable as one accessible name
      if (group.period) heading.append(' ', el('span', 'section-heading__aside', group.period));
      section.append(heading, projectList(group.projects, root, options));
      return section;
    });
  }

  /** The browser looked for the URL's #id before the list existed, so scroll to it once it does. */
  function revealHashTarget(container) {
    const id = location.hash.slice(1);
    if (!ID_PATTERN.test(id)) return;
    const target = document.getElementById(id);
    if (target && container.contains(target)) target.scrollIntoView(); // scroll-padding-top clears the sticky header
  }

  async function render(container) {
    let rendered = false;
    const status = container.parentElement.querySelector('[data-list-status]');
    if (status) {
      status.textContent = 'Loading projects…';
      status.hidden = false;
    }
    container.setAttribute('aria-busy', 'true');
    try {
      const src = container.dataset.projectsSrc;
      const response = await fetch(src);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      let projects = Array.isArray(data.projects) ? data.projects : [];
      if ('featuredOnly' in container.dataset) projects = projects.filter((p) => p.featured);
      if (container.dataset.limit) projects = projects.slice(0, Number(container.dataset.limit));

      const root = siteRootOf(src);
      const options = { showHighlights: 'showHighlights' in container.dataset };
      if ('grouped' in container.dataset) {
        const groups = Array.isArray(data.groups) ? data.groups : [];
        container.replaceChildren(...groupedSections(projects, groups, root, options));
      } else {
        container.replaceChildren(...projects.map((project) => item(project, root, options)));
      }

      if (status) {
        status.hidden = projects.length > 0;
        if (!projects.length) status.textContent = 'No projects yet.';
      }
      rendered = true;
    } catch (error) {
      if (status) status.textContent = 'Projects couldn’t load. Refresh the page to try again.';
    } finally {
      container.removeAttribute('aria-busy');
    }
    // After aria-busy is gone, so the reserved loading height no longer affects the position
    if (rendered) revealHashTarget(container);
  }

  document.querySelectorAll('[data-projects-src]').forEach(render);
})();
