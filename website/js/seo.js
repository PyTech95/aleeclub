/* Alee Club SEO pages: city finder, live auditions, WhatsApp quick form. No dependencies. */
(function () {
  var C = window.ALEE_SEO || { api: 'https://api.aleeclub.online/api', event: 'https://app.aleeclub.online/event/', wa: '919811126746' };
  var CITIES = window.ALEE_CITIES || [];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, ''); };
  var track = function (name, data) { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, data || {})); if (window.gtag) window.gtag('event', name, data || {}); };

  /* ---------- City finder (auditions hub + home page) ---------- */
  var ALIASES = { bangalore: 'bengaluru', bombay: 'mumbai', calcutta: 'kolkata', gurgaon: 'delhi', newdelhi: 'delhi', ncr: 'delhi', delhincr: 'delhi', orissa: 'bhubaneswar', vizag: 'hyderabad', mysore: 'bengaluru', mangalore: 'bengaluru', poona: 'pune', baroda: 'ahmedabad', allahabad: 'lucknow', banaras: 'lucknow', kashi: 'lucknow', faizabad: 'lucknow', aurangabad: 'pune', ahmednagar: 'pune', madras: 'bengaluru', cochin: 'bengaluru', trivandrum: 'bengaluru', panaji: 'pune', jamshedpur: 'ranchi', cuttack: 'bhubaneswar' };
  function findCity(q) {
    var k = norm(q); if (!k) return null;
    var hit = null;
    CITIES.forEach(function (c) { if (!hit && (norm(c.name) === k || c.slug === k)) hit = { city: c, from: null }; });
    if (!hit && ALIASES[k]) CITIES.forEach(function (c) { if (c.slug === ALIASES[k]) hit = { city: c, from: q }; });
    if (!hit) CITIES.forEach(function (c) { c.nearby.forEach(function (t) { if (!hit && norm(t) === k) hit = { city: c, from: t }; }); });
    if (!hit && k.length >= 3) CITIES.forEach(function (c) { [c.name].concat(c.nearby).forEach(function (t) { if (!hit && norm(t).indexOf(k) === 0) hit = { city: c, from: t === c.name ? null : t }; }); });
    return hit;
  }
  function nearest(lat, lng) {
    var best = null, bd = 1e9, r = Math.PI / 180;
    CITIES.forEach(function (c) {
      var d = Math.acos(Math.min(1, Math.sin(lat * r) * Math.sin(c.lat * r) + Math.cos(lat * r) * Math.cos(c.lat * r) * Math.cos((c.lng - lng) * r))) * 6371;
      if (d < bd) { bd = d; best = c; }
    });
    return best && { city: best, km: Math.round(bd) };
  }
  $$('.finder').forEach(function (box) {
    var input = $('input', box), out = $('.finder__out', box), list = $('datalist', box);
    if (list && !list.children.length) {
      var names = [];
      CITIES.forEach(function (c) { names.push(c.name); names = names.concat(c.nearby); });
      list.innerHTML = names.sort().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    }
    function show(hit, extra) {
      if (!hit) { out.innerHTML = 'We don\'t have that town yet. <a href="/auditions/">See all audition cities</a> or apply online in the app.'; return; }
      var c = hit.city;
      out.innerHTML = (hit.from ? 'Nearest audition city for <b>' + esc(hit.from) + '</b>: ' : (extra || 'Your audition city: ')) +
        '<a href="/auditions/' + c.slug + '/">Auditions in ' + esc(c.name) + ' →</a>';
      track('city_finder', { city: c.name, from: hit.from || '' });
    }
    function go() { show(findCity(input.value)); }
    var btn = $('[data-finder-go]', box); if (btn) btn.addEventListener('click', go);
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
    input.addEventListener('change', go);
    var geo = $('[data-geo]', box);
    if (geo) geo.addEventListener('click', function () {
      if (!navigator.geolocation) { out.textContent = 'Location is not available in this browser. Type your town instead.'; return; }
      out.textContent = 'Finding your nearest audition city…';
      navigator.geolocation.getCurrentPosition(function (p) {
        var n = nearest(p.coords.latitude, p.coords.longitude);
        show(n && { city: n.city }, 'Nearest audition city (about ' + n.km + ' km): ');
      }, function () { out.textContent = 'Location permission was denied. Type your town instead.'; }, { timeout: 8000, maximumAge: 600000 });
    });
  });

  /* ---------- Live auditions from the Alee Club API ---------- */
  var live = $('section#live');
  if (live && window.fetch) {
    var city = live.getAttribute('data-city');
    fetch(C.api + '/events' + (city ? '?city=' + encodeURIComponent(city) : ''), { mode: 'cors' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (events) {
        var open = (events || []).filter(function (ev) { return ev.status === 'open' || ev.status === 'upcoming'; }).slice(0, 8);
        if (!open.length) return;
        var fmt = function (d) { try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (x) { return ''; } };
        $('.live__list', live).innerHTML = open.map(function (ev) {
          return '<a class="litem" href="' + C.event + encodeURIComponent(ev.id) + '" rel="noopener" data-track="event_click"><b>' + esc(ev.title) + '</b><span>' + esc(ev.city) + (ev.start_date ? ' · ' + fmt(ev.start_date) : '') + '</span>' + (ev.fee ? '<em>₹' + Math.round(ev.fee / 100) + '</em>' : '') + '</a>';
        }).join('');
        live.hidden = false;
        // Event structured data from real, live events only
        var ld = open.filter(function (ev) { return ev.start_date; }).map(function (ev) {
          var o = { '@context': 'https://schema.org', '@type': 'Event', name: ev.title, startDate: ev.start_date, eventStatus: 'https://schema.org/EventScheduled',
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', url: C.event + ev.id,
            location: { '@type': 'Place', name: ev.venue || ev.city, address: { '@type': 'PostalAddress', addressLocality: ev.city, addressCountry: 'IN' } },
            organizer: { '@type': 'Organization', name: 'Alee Club', url: 'https://aleeclub.io/' }, description: ev.description || ev.title };
          if (ev.end_date) o.endDate = ev.end_date;
          if (ev.banner_image && /^https?:/.test(ev.banner_image)) o.image = ev.banner_image;
          if (ev.fee) o.offers = { '@type': 'Offer', price: Math.round(ev.fee / 100), priceCurrency: 'INR', url: C.event + ev.id, availability: 'https://schema.org/InStock' };
          return o;
        });
        if (ld.length) { var s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = JSON.stringify(ld); document.head.appendChild(s); }
      }).catch(function () {});
  }

  /* ---------- WhatsApp quick form ---------- */
  $$('.qform').forEach(function (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var msg = $('.qform__msg', form), ok = true;
      $$('input, select', form).forEach(function (el) {
        var bad = !el.checkValidity() || (el.name === 'phone' && el.value.replace(/\D/g, '').length < 10);
        el.classList.toggle('is-error', bad); if (bad) ok = false;
      });
      if (!ok) { msg.textContent = 'Please fill all fields correctly.'; return; }
      var f = {}; new FormData(form).forEach(function (v, k) { f[k] = v; });
      var text = 'Hi Alee Club, I want to register for an audition.\n\nName: ' + f.name + '\nPhone: ' + f.phone + '\nAge: ' + f.age + '\nCity: ' + f.city + '\nInterested in: ' + (f.type || '') + '\nPage: ' + location.pathname;
      track('wa_register', { city: f.city, type: f.type || '' });
      window.open('https://wa.me/' + C.wa + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
      msg.textContent = 'Thank you! Send the WhatsApp message and our team will call you.';
      form.reset();
    });
  });

  $$('[data-track]').forEach(function (a) { if (a.tagName === 'A') a.addEventListener('click', function () { track(a.getAttribute('data-track'), { href: a.href, page: location.pathname }); }); });
})();
