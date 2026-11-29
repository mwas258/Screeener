// Runs before first paint so the page never flashes the wrong theme.
      (function () {
        try {
          var pref = localStorage.getItem('af-theme');
          if (pref !== 'light' && pref !== 'dark' && pref !== 'system') pref = 'system';
          var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
          var t = dark ? 'dark' : 'light';
          var r = document.documentElement;
          r.setAttribute('data-theme', t);
          r.style.colorScheme = t;
        } catch (e) {}
      })();
(function () {
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
})();
