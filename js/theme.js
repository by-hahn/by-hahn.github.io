/* Theme toggle. The initial theme is applied by an inline script in <head>. */
(function () {
  'use strict';

  const root = document.documentElement;
  const button = document.querySelector('[data-theme-toggle]');
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const themeColors = { light: '#fdfcf9', dark: '#100f0d' };

  const currentTheme = () => root.dataset.theme || (systemDark.matches ? 'dark' : 'light');

  function sync() {
    const theme = currentTheme();
    if (button) {
      button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    // Keep the browser UI color in step when the choice differs from the OS
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', themeColors[theme]);
    });
  }

  if (button) {
    button.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem('theme', next);
      } catch (e) {
        // Storage unavailable (private mode); the choice lasts for this page only
      }
      sync();
    });
  }

  systemDark.addEventListener('change', sync);
  sync();
})();
