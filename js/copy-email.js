/* Copy-to-clipboard for the obfuscated email address.
   The real address is assembled only on click, so it never appears in the HTML.
   Usage: <button data-copy-email data-user="name" data-domain="example.com" hidden> */
(function () {
  'use strict';

  const RESET_MS = 2000;

  document.querySelectorAll('[data-copy-email]').forEach((button) => {
    const status = button.parentElement.querySelector('[data-copy-status]');
    let timer = null;

    function show(message, copied) {
      button.toggleAttribute('data-copied', copied);
      if (status) status.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.removeAttribute('data-copied');
        if (status) status.textContent = '';
      }, RESET_MS);
    }

    button.addEventListener('click', async () => {
      const address = `${button.dataset.user}@${button.dataset.domain}`;
      try {
        await navigator.clipboard.writeText(address);
        show('Copied', true);
      } catch (e) {
        show('Couldn’t copy. Select the address instead.', false);
      }
    });

    // Clipboard API needs a secure context; leave the button hidden otherwise
    if (navigator.clipboard && window.isSecureContext) button.hidden = false;
  });
})();
