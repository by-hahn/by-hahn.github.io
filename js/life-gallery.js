/* Render the Life photo gallery from data/life-photos.json (newest first).
   Usage: <ul class="life-gallery" data-photos-src="../data/life-photos.json">
   - Rows of equal height; each photo keeps its own aspect ratio ("w" and "h", any units).
   - The grid shows photos only. A click opens js/viewer.js, which shows the caption
     and "Mon YYYY · Place"; the viewer then moves through every photo on the page.
     It shows the gallery image at once and swaps in the full file when that is ready.
   Each photo: src (grid image, long edge ~800px), full (optional larger file), w, h,
   caption, date ("YYYY-MM"), place, alt — all optional except src.
   URLs are full URLs on the asset host (https://assets.by-hahn.com/life/...);
   paths written from the site root work too. */
(function () {
  'use strict';

  const { el, safeUrl, siteRootOf, monthLabel } = window.SiteRender;

  /** Positive number or null, for the aspect ratio. */
  function dimension(value) {
    const number = Number(value);
    return number > 0 ? number : null;
  }

  function item(photo, index, photos) {
    // Without a known size, assume 4:3 (the most common camera ratio)
    const known = dimension(photo.w) && dimension(photo.h);
    const w = known ? Number(photo.w) : 4;
    const h = known ? Number(photo.h) : 3;

    const li = el('li');
    li.style.setProperty('--w', w);
    li.style.setProperty('--h', h);

    const img = el('img');
    img.src = photo.thumb;
    img.alt = photo.alt;
    img.width = w;
    img.height = h;
    img.loading = 'lazy';
    img.decoding = 'async';

    // The caption is not visible in the grid, so the link carries it as its name
    const anchor = el('a', 'life-gallery__link');
    anchor.href = photo.src;
    anchor.setAttribute('aria-label', [photo.caption || 'Photo', photo.meta].filter(Boolean).join(', '));
    anchor.append(img);

    const warm = () => window.SiteViewer && window.SiteViewer.preload(photo.src);
    anchor.addEventListener('pointerenter', warm, { once: true });
    anchor.addEventListener('focus', warm, { once: true });
    anchor.addEventListener('click', (event) => {
      if (!window.SiteViewer) return; // without the viewer, the link opens the image
      event.preventDefault();
      window.SiteViewer.open(photos, anchor, index); // focus returns here on close
    });

    li.append(anchor);
    return li;
  }

  async function render(list) {
    const status = list.parentElement.querySelector('[data-list-status]');
    if (status) {
      status.textContent = 'Loading photos…';
      status.hidden = false;
    }
    list.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(list.dataset.photosSrc);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const root = siteRootOf(list.dataset.photosSrc);

      // One entry per photo, in the shape the viewer takes; photos without a usable src are skipped
      const photos = (Array.isArray(data.photos) ? data.photos : [])
        .map((photo) => {
          const thumb = safeUrl(photo.src, root);
          if (!thumb) return null;
          const date = monthLabel(photo.date);
          const full = safeUrl(photo.full, root);
          return {
            thumb,
            src: full || thumb,
            preview: thumb, // already loaded in the grid, so the viewer shows it until the full file is ready
            w: photo.w,
            h: photo.h,
            alt: photo.alt || '',
            caption: photo.caption || '',
            meta: [date ? date.label : '', photo.place].filter(Boolean).join(' · '),
          };
        })
        .filter(Boolean);

      list.replaceChildren(...photos.map((photo, i) => item(photo, i, photos)));
      if (status) {
        status.hidden = photos.length > 0;
        if (!photos.length) status.textContent = 'No photos yet.';
      }
    } catch (error) {
      if (status) status.textContent = 'Photos couldn’t load. Refresh the page to try again.';
    } finally {
      list.removeAttribute('aria-busy');
    }
  }

  document.querySelectorAll('[data-photos-src]').forEach(render);
})();
