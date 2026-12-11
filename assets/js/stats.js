/* Visitor statistics: GoatCounter, no cookies, no personal data. See /privacy/. */
(function () {
  var CODE = 'kopercad';
  if (navigator.doNotTrack === '1' || location.hostname !== 'kopercad.com') return;
  var s = document.createElement('script');
  s.async = true;
  s.dataset.goatcounter = 'https://' + CODE + '.goatcounter.com/count';
  s.src = 'https://gc.zgo.at/count.js';
  document.head.appendChild(s);

  function send(path, title) {
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count({ path: path, title: title || path, event: true });
    }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (_) { return; }
    var label = (a.textContent || '').trim().slice(0, 40);
    if (u.host !== location.host) {
      var kind = /\/releases/.test(u.pathname) || /\.(exe|msi|zip)$/i.test(u.pathname) ? 'download' : 'outbound';
      send(kind + ': ' + u.host + u.pathname.replace(/\/$/, ''), label);
    } else if (/\.(exe|msi|zip|pdf)$/i.test(u.pathname)) {
      send('download: ' + u.pathname, label);
    }
  }, true);
})();
