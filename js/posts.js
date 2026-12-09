/* Latest blog posts from the blog's public index (newest first).
   Usage: <ol class="dated-list" data-posts-src="https://blog.by-hahn.com/posts-index.json" data-limit="3"> */
(function () {
  'use strict';

  const { el, safeUrl, link, monthLabel } = window.SiteRender;

  function item(post) {
    const li = el('li');
    const date = monthLabel(post.date);
    const time = el('time', null, date ? date.label : '');
    if (date) time.dateTime = date.iso;

    const body = el('div', 'post');
    const heading = el('h3', 'post__title');
    const url = safeUrl(post.url);
    heading.append(url ? link(url, post.title) : document.createTextNode(post.title || ''));
    if (post.readingTime) heading.append(el('span', 'post__reading', `${post.readingTime} read`));
    body.append(heading);
    if (post.description) body.append(el('p', 'post__desc', post.description));

    li.append(time, body);
    return li;
  }

  async function render(list) {
    const status = list.parentElement.querySelector('[data-list-status]');
    if (status) {
      status.textContent = 'Loading posts…';
      status.hidden = false;
    }
    try {
      const response = await fetch(list.dataset.postsSrc);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const posts = (Array.isArray(data) ? data : [])
        .filter((post) => post && post.title)
        .slice(0, Number(list.dataset.limit) || 3);

      list.replaceChildren(...posts.map(item));
      if (status) {
        status.hidden = posts.length > 0;
        if (!posts.length) status.textContent = 'No posts yet.';
      }
    } catch (error) {
      if (status) {
        status.textContent = 'Posts couldn’t load. ';
        status.append(link('https://blog.by-hahn.com', 'Read them on the blog.'));
      }
    }
  }

  document.querySelectorAll('[data-posts-src]').forEach(render);
})();
