// Applies the saved theme (Light / Dark / System) to the static info pages before first paint. Same storage key as the app.
(function () {
  try {
    var p = localStorage.getItem('af-theme');
    if (p !== 'light' && p !== 'dark') p = 'system';
    var dark = p === 'dark' || (p === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement;
    r.setAttribute('data-theme', dark ? 'dark' : 'light');
    r.style.colorScheme = dark ? 'dark' : 'light';
    if (p === 'system' && window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
        r.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        r.style.colorScheme = e.matches ? 'dark' : 'light';
      });
    }
  } catch (e) {}
})();
