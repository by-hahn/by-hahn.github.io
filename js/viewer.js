/* Photo viewer shared by Home, Projects, and Life: a modal <dialog> with swipeable slides.
   Usage: window.SiteViewer.open([{ src, alt, caption, meta, preview, w, h }], opener, startIndex)
   - meta (optional): a muted second caption line, e.g., "Oct 2026 · Place".
   - preview (optional): a smaller copy that is likely cached already (e.g., the Life gallery image).
     It shows at once, and the full photo replaces it once decoded.
   - w, h (optional): the photo's shape. The photo then fits the screen at that ratio whatever
     the loaded file's size, so the preview and the full photo appear at the same size.
   - Closes on the dimmed backdrop, Esc, or the close button; focus returns to the opener.
   - Arrow keys, the side buttons, or a swipe move between photos (CSS scroll snap).
   - Page scroll is locked while open (css: html:has(.viewer[open]), --scrollbar-gap). */
(function () {
  'use strict';

  const { el } = window.SiteRender;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Static markup only; photo data is added with textContent and properties below
  const TEMPLATE = `
    <div class="viewer__track"></div>
    <p class="viewer__count" aria-live="polite"></p>
    <button class="viewer__btn viewer__close" type="button" aria-label="Close photo viewer" autofocus>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>
    <button class="viewer__btn viewer__prev" type="button" aria-label="Previous photo">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <button class="viewer__btn viewer__next" type="button" aria-label="Next photo">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>`;

  let dialog, track, count, prev, next, observer, opener;
  let slides = [];
  let current = 0;

  /** Start loading slide `index` if it hasn't started yet. */
  function load(index) {
    const img = slides[index] && slides[index].querySelector('img');
    if (!img || img.src) return;
    const { src, preview } = img.dataset;
    if (!preview) {
      img.src = src;
      return;
    }
    // Show the preview now; switch only once the full photo is decoded, so there is no blank frame
    img.src = preview;
    const full = new Image();
    full.src = src;
    full.decode().then(() => { img.src = src; }, () => {}); // on failure, the preview stays
  }

  // Only the current photo and its neighbors load, so opening stays light on mobile;
  // each move fetches one step ahead, so the next photo is usually ready in time
  function setCurrent(index) {
    current = index;
    load(index);
    load(index + 1);
    load(index - 1);
    slides.forEach((slide, i) => slide.toggleAttribute('data-active', i === index));
    count.textContent = `${index + 1} / ${slides.length}`;
    prev.disabled = index === 0;
    next.disabled = index === slides.length - 1;
  }

  /** Scroll so that slide `index` sits in the center; scroll snap keeps it there. */
  function go(index, instant) {
    const slide = slides[index];
    if (!slide) return;
    track.scrollTo({
      left: slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2,
      behavior: instant || reduceMotion.matches ? 'auto' : 'smooth',
    });
  }

  function build() {
    dialog = el('dialog', 'viewer');
    dialog.setAttribute('aria-label', 'Photo viewer');
    dialog.innerHTML = TEMPLATE;
    document.body.append(dialog);

    track = dialog.querySelector('.viewer__track');
    count = dialog.querySelector('.viewer__count');
    prev = dialog.querySelector('.viewer__prev');
    next = dialog.querySelector('.viewer__next');

    dialog.querySelector('.viewer__close').addEventListener('click', () => dialog.close());
    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));

    // Anywhere outside the photo, its caption, and the buttons counts as the backdrop
    dialog.addEventListener('click', (event) => {
      if (!event.target.closest('img, figcaption, button')) dialog.close();
    });

    dialog.addEventListener('keydown', (event) => {
      const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      go(target);
    });

    // The slide most in view is the current one (covers swipes as well as buttons)
    observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setCurrent(slides.indexOf(entry.target));
      });
    }, { root: track, threshold: 0.6 });

    dialog.addEventListener('close', () => {
      observer.disconnect();
      track.replaceChildren();
      slides = [];
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    });
  }

  function open(photos, from, start = 0) {
    if (!photos.length) return;
    if (!dialog) build();
    opener = from;

    slides = photos.map((photo) => {
      const figure = el('figure', 'viewer__slide');
      const img = el('img');
      img.dataset.src = photo.src; // loaded by setCurrent()
      if (photo.preview && photo.preview !== photo.src) img.dataset.preview = photo.preview;
      img.alt = photo.alt || '';
      img.decoding = 'async';
      img.addEventListener('load', () => img.toggleAttribute('data-loaded', true), { once: true });

      const w = Number(photo.w);
      const h = Number(photo.h);
      if (w > 0 && h > 0) {
        figure.dataset.ratio = '';
        figure.style.setProperty('--ratio', w / h);
      }

      // The frame is the space above the caption; a known-ratio photo is sized to fit it (css)
      const frame = el('div', 'viewer__frame');
      frame.append(img);
      figure.append(frame);
      if (photo.caption || photo.meta) {
        const caption = el('figcaption', null, photo.caption);
        if (photo.meta) caption.append(el('span', 'viewer__meta', photo.meta));
        figure.append(caption);
      }
      return figure;
    });
    track.replaceChildren(...slides);
    dialog.toggleAttribute('data-single', slides.length < 2);

    // Measure the scrollbar before the scroll lock hides it (css: --scrollbar-gap)
    const root = document.documentElement;
    root.style.setProperty('--scrollbar-gap', `${window.innerWidth - root.clientWidth}px`);
    dialog.showModal();
    setCurrent(start);
    go(start, true);
    slides.forEach((slide) => observer.observe(slide));
  }

  /** Warm the cache for a photo before the viewer opens (e.g., on thumbnail hover). */
  function preload(src) {
    if (src) new Image().src = src;
  }

  window.SiteViewer = { open, preload };
})();
