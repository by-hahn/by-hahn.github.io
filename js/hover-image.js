/* Inline photo links: hover shows a small preview card, click opens the photo viewer.
   Usage: <a class="hover-image" href="https://assets.by-hahn.com/awards/x.webp" data-hover-image data-caption="...">Grand Prize</a>
   - One photo per link. Without JS the link simply opens the image.
   - The card shows "x-preview.webp" (480px, from tools/make_images.py) when it exists, else the photo.
   - Mouse: preview after a short pause; it stays while the pointer is on the link or the card.
   - Keyboard focus shows it too; Esc hides it. Touch has no hover, so a tap opens the viewer.
   Requires js/viewer.js for the click-to-enlarge step. */
(function () {
  'use strict';

  const { el, safeUrl } = window.SiteRender;
  const SHOW_DELAY = 200; // skip previews while the pointer just passes over
  const HIDE_DELAY = 150; // time to move from the link onto the card
  const GAP = 8;

  let card, cardImg, active, showTimer, hideTimer, returning;

  const viewerOpen = () => Boolean(document.querySelector('.viewer[open]'));

  function build() {
    card = el('div', 'hover-image__card');
    card.setAttribute('aria-hidden', 'true'); // visual preview only; the link leads to the same photo
    cardImg = el('img');
    cardImg.alt = '';
    card.append(cardImg);
    card.hidden = true;
    document.body.append(card);

    card.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    card.addEventListener('pointerleave', scheduleHide);
    card.addEventListener('click', () => active && openViewer(active));
  }

  /** Place the card below the link (above if there is no room), inside the viewport. */
  function position(link) {
    const rect = link.getClientRects()[0] || link.getBoundingClientRect();
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const maxLeft = document.documentElement.clientWidth - width - GAP;
    const left = Math.max(GAP, Math.min(rect.left, maxLeft));
    const below = rect.bottom + GAP;
    const top = below + height > window.innerHeight && rect.top - GAP - height > 0
      ? rect.top - GAP - height
      : below;
    // Document coordinates, so the card scrolls with the link
    card.style.left = `${left + window.scrollX}px`;
    card.style.top = `${top + window.scrollY}px`;
  }

  /** Small preview made by tools/make_images.py: "name.webp" -> "name-preview.webp". */
  function previewOf(href) {
    return href.replace(/\.webp$/i, '-preview.webp');
  }

  // Start loading on pointer arrival, so the card is usually ready when SHOW_DELAY ends
  function prime(link) {
    if (!card) build();
    if (cardImg.dataset.for === link.href) return;
    cardImg.dataset.for = link.href;
    cardImg.src = previewOf(link.href);
  }

  async function show(link) {
    prime(link);
    clearTimeout(hideTimer);
    active = link;
    // Always wait: a second call during loading must not show a card that has no height yet
    try {
      await cardImg.decode();
    } catch (e) {
      // No preview file (or it failed): fall back to the photo itself
      if (active === link && cardImg.src !== link.href) {
        cardImg.src = link.href;
        try {
          await cardImg.decode();
        } catch (e2) {
          // checked below
        }
      }
    }
    // Moved on while loading, or the image failed (the link still works on click)
    if (active !== link || !cardImg.naturalWidth) return;
    card.hidden = false;
    position(link);
    // A visible preview signals intent; fetch the full photo so a click opens it at once
    if (window.SiteViewer) window.SiteViewer.preload(link.href);
  }

  function hide() {
    clearTimeout(showTimer);
    active = null;
    if (card) card.hidden = true;
  }

  function scheduleHide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, HIDE_DELAY);
  }

  function openViewer(link) {
    hide();
    if (!window.SiteViewer) {
      window.location.href = link.href;
      return;
    }
    // On close the viewer hands focus back here with the pointer often still on the link;
    // don't re-show the card until the pointer leaves or focus moves on
    returning = link;
    window.SiteViewer.open([{ src: link.href, alt: '', caption: link.dataset.caption || '' }], link);
  }

  document.querySelectorAll('[data-hover-image]').forEach((link) => {
    if (!safeUrl(link.getAttribute('href'))) return;
    link.setAttribute('aria-haspopup', 'dialog');
    link.append(el('span', 'visually-hidden', ' (view photo)'));

    link.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || returning === link) return;
      prime(link);
      clearTimeout(hideTimer);
      clearTimeout(showTimer);
      showTimer = setTimeout(() => show(link), SHOW_DELAY);
    });
    // Opening the viewer also fires leave/blur on the link; those don't count
    link.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      if (returning === link && !viewerOpen()) returning = null;
      scheduleHide();
    });
    link.addEventListener('focus', () => {
      if (returning !== link && link.matches(':focus-visible')) show(link);
    });
    link.addEventListener('blur', () => {
      if (returning === link && !viewerOpen()) returning = null;
      hide();
    });
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openViewer(link);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) hide();
  });
  window.addEventListener('resize', hide);
})();
