/* Spotlight: live fan voting, results and star stories from the Alee Club API.
   Everything is managed in the admin console; blocks stay hidden when there is nothing to show. */
(() => {
  'use strict';
  const API = (window.ALEE_API || 'https://api.aleeclub.online').replace(/\/+$/, '');
  const APP = (window.ALEE_WEB_APP || 'https://app.aleeclub.online').replace(/\/+$/, '');
  const root = document.getElementById('spotlight');
  if (!root) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const img = (u) => (!u ? '' : u.startsWith('/api/') ? API + u : u);
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const left = (iso) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (!iso || isNaN(ms)) return '';
    if (ms <= 0) return 'Closing now';
    const h = Math.floor(ms / 3.6e6);
    return h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${h} hours left` : 'Last minutes';
  };
  const face = (u, name, cls) => (u
    ? `<span class="${cls}" style="background-image:url('${esc(img(u))}')"></span>`
    : `<span class="${cls} is-empty">${esc(initials(name))}</span>`);
  const show = (key, html) => {
    const block = root.querySelector(`[data-spot="${key}"]`);
    if (!block || !html) return;
    block.querySelector(`.spot__${key}`).innerHTML = html;
    block.hidden = false;
    requestAnimationFrame(() => block.classList.add('is-in'));
  };

  fetch(`${API}/api/public/highlights`, { mode: 'cors' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return;
      show('polls', (d.polls || []).map((p) => `
        <a class="poll" href="${APP}/vote/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">
          <span class="poll__state">${p.state === 'live' ? '● Voting live' : 'Opens soon'}${p.ends_at && p.state === 'live' ? ` · ${esc(left(p.ends_at))}` : ''}</span>
          <b class="poll__title">${esc(p.title)}</b>
          <span class="poll__faces">${(p.candidates || []).slice(0, 6).map((c) => face(c.photo_url, c.name, 'poll__face')).join('')}
            <em>${p.candidate_count || (p.candidates || []).length} contestants</em></span>
          <span class="poll__cta">Vote free →</span>
        </a>`).join(''));
      show('results', (d.results || []).map((r) => `
        <a class="res" href="${APP}/results/${encodeURIComponent(r.id)}" target="_blank" rel="noopener">
          <b class="res__title">🏆 ${esc(r.title)}</b>
          <span class="res__list">${(r.winners || []).slice(0, 4).map((w) => `
            <span class="res__w">${face(w.photo_url, w.name, 'res__face')}<span><small>${esc(w.title)}</small>${esc(w.name)}${w.city ? `<i>${esc(w.city)}</i>` : ''}</span></span>`).join('')}
          </span>
        </a>`).join(''));
      show('stories', (d.stories || []).slice(0, 8).map((s) => `
        <a class="story" href="${APP}/stories/${encodeURIComponent(s.id)}" target="_blank" rel="noopener">
          ${face(s.photo_url, s.name, 'story__img')}
          <span class="story__txt"><small>${esc(s.achievement || '')}</small><b>${esc(s.name)}</b>${s.headline && s.headline !== s.achievement ? `<i>${esc(s.headline)}</i>` : ''}</span>
        </a>`).join(''));
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    })
    .catch(() => {});
})();
