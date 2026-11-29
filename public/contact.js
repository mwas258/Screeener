(function () {
  var cats = ['Payment or subscription','Account or sign-in','Scanner or prices','Airdrops','Rewards','Bug or crash','Other'];
  var sel = document.getElementById('category');
  cats.forEach(function (c) { var o = document.createElement('option'); o.textContent = c; sel.appendChild(o); });
  var q = new URLSearchParams(location.search); if (q.get('category')) sel.value = q.get('category');
  var msg = document.getElementById('message'), n = document.getElementById('n');
  msg.addEventListener('input', function () { n.textContent = msg.value.length; });
  var token = ''; try { token = localStorage.getItem('afp_token') || ''; } catch (e) {}
  var out = document.getElementById('out'), go = document.getElementById('go');
  function show(text, cls) { out.hidden = false; out.className = 'msg ' + cls; out.textContent = text; }
  document.getElementById('f').addEventListener('submit', function (e) {
    e.preventDefault();
    go.disabled = true; out.hidden = true;
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    fetch('/api/support', {
      method: 'POST', headers: headers,
      body: JSON.stringify({
        name: document.getElementById('name').value, email: document.getElementById('email').value,
        category: sel.value, message: msg.value, website: document.getElementById('website').value,
        platform: 'website', appInfo: navigator.userAgent.slice(0, 150)
      })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (x.ok) { show('Thank you. Your message was sent (reference ' + x.d.id + '). We will reply to your email.', 'ok'); document.getElementById('f').reset(); n.textContent = 0; }
        else show(x.d.error || 'Could not send your message.', 'err');
      })
      .catch(function () { show('Could not reach the server. Check your connection and try again.', 'err'); })
      .then(function () { go.disabled = false; });
  });
})();
