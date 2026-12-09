/* Shared helpers for the JSON-driven lists (projects, blog posts).
   Content is always inserted as text, never as HTML. */
(function () {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** Create an element with optional class and text content. */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null && text !== '') node.textContent = text;
    return node;
  }

  /** Resolve a URL against `base`; return it only if it is http(s), otherwise null. */
  function safeUrl(value, base = document.baseURI) {
    if (!value) return null;
    try {
      const url = new URL(value, base);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch (e) {
      return null;
    }
  }

  /** Site root for a data file in /data/, so paths inside JSON are written from the site root. */
  function siteRootOf(dataPath) {
    return new URL('../', new URL(dataPath, document.baseURI)).href;
  }

  /** True when the URL points to another origin. */
  function isExternal(value) {
    try {
      return new URL(value, document.baseURI).origin !== location.origin;
    } catch (e) {
      return false;
    }
  }

  /** Link that opens external targets in a new tab, announced to screen readers. */
  function link(href, text, className) {
    const a = el('a', className, text);
    a.href = href;
    if (isExternal(href)) {
      a.target = '_blank';
      a.rel = 'noopener';
      a.append(el('span', 'visually-hidden', ' (opens in a new tab)'));
    }
    return a;
  }

  /** "2026-05-05" -> { iso: "2026-05", label: "May 2026" } (column dates are month-level). */
  function monthLabel(isoDate) {
    const match = /^(\d{4})-(\d{2})/.exec(isoDate || '');
    if (!match) return null;
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    return { iso: `${match[1]}-${match[2]}`, label: `${MONTHS[month - 1]} ${match[1]}` };
  }

  window.SiteRender = { el, safeUrl, siteRootOf, link, monthLabel };
})();
