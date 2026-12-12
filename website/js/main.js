/* Alee Club website: motion + content rendering */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const data = window.ALEE || { winners: [], achievers: [], testimonials: [] };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = typeof window.gsap !== 'undefined';
  const API = 'https://api.aleeclub.online/api';
  const initials = (n) => n.split(/[\s&]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  $('.year').textContent = new Date().getFullYear();

  /* ---------------- Render content ---------------- */
  // Winners timeline
  $('.timeline__list').innerHTML = data.winners.map(([y, miss, mr, note]) => miss
    ? `<li class="tl"><div class="tl__year">${y}</div><div class="tl__names">${esc(miss)}<br>${esc(mr)}${note ? `<small>${esc(note)}</small>` : ''}</div></li>`
    : `<li class="tl tl--off"><div class="tl__year">${y}</div><div class="tl__names"><small>${esc(note || '')}</small></div></li>`).join('');

  // Star achievers
  const achBox = $('.achievers');
  achBox.innerHTML = data.achievers.map(([n, t, d], i) =>
    `<article class="ach${i >= 8 ? ' is-extra' : ''}"><div class="ach__mono">${initials(n)}</div><b>${esc(n)}</b><small>${esc(t)}</small><p>${esc(d)}</p></article>`).join('');
  if (data.achievers.length > 8) {
    const more = document.createElement('button');
    more.className = 'btn btn--dark more magnetic';
    more.innerHTML = `<span>Show all ${data.achievers.length} achievers</span>`;
    more.addEventListener('click', () => {
      achBox.classList.add('is-open');
      more.remove();
      if (hasGsap) {
        gsap.from($$('.ach.is-extra'), { y: 40, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out' });
        ScrollTrigger.refresh();
      }
    });
    achBox.after(more);
  }

  // Testimonials (two rows)
  const rows = $$('.voices__row');
  const half = Math.ceil(data.testimonials.length / 2);
  [data.testimonials.slice(0, half), data.testimonials.slice(half)].forEach((list, r) => {
    const html = list.map(([n, q]) => `<figure class="quote"><p>${esc(q)}</p><footer><span>${initials(n)}</span><div>${esc(n)}<small>Alee Club contestant</small></div></footer></figure>`).join('');
    rows[r].innerHTML = html + html; // duplicate for seamless loop
  });

  // Wall of fame photos (from aleeclub.net). Keeps the gold initials if a photo can't load.
  $$('.crown__img[data-bg]').forEach((el) => {
    const img = new Image();
    img.onload = () => { el.style.backgroundImage = `url("${el.dataset.bg}")`; el.classList.add('has-img'); };
    img.src = el.dataset.bg;
  });

  // Live auditions from the Alee Club API
  fetch(`${API}/events`, { mode: 'cors' }).then((r) => (r.ok ? r.json() : [])).then((events) => {
    const open = (events || []).filter((e) => e.status === 'open' || e.status === 'upcoming').slice(0, 6);
    if (!open.length) return;
    const fmt = (d) => { try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
    $('.live__list').innerHTML = open.map((e) => {
      const fee = e.early_bird_fee && e.early_bird_deadline && new Date(e.early_bird_deadline) >= new Date() ? e.early_bird_fee : e.fee;
      return `<a class="live__item" href="https://app.aleeclub.online/event/${encodeURIComponent(e.id)}" target="_blank" rel="noopener">${fee ? `<em>₹${Math.round(fee / 100)}</em>` : ''}<b>${esc(e.title)}</b><span>${esc(e.city)} · ${fmt(e.start_date)}</span></a>`;
    }).join('');
    $('.live').hidden = false;
    if (hasGsap) { ScrollTrigger.refresh(); gsap.from('.live__item', { y: 30, opacity: 0, stagger: 0.06, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: '.live', start: 'top 85%' } }); }
  }).catch(() => {});

  /* ---------------- Basic interactions (no GSAP needed) ---------------- */
  // Mobile menu
  const burger = $('.nav__burger');
  $$('.menu__links a').forEach((a, i) => a.style.setProperty('--i', i));
  const setMenu = (open) => {
    document.body.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    $('.menu').setAttribute('aria-hidden', String(!open));
    if (window.__lenis) open ? window.__lenis.stop() : window.__lenis.start();
  };
  burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $$('.menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  // Timeline drag to scroll
  const scroller = $('.timeline__scroller');
  let drag = null;
  scroller.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, s: scroller.scrollLeft }; scroller.classList.add('is-drag'); });
  window.addEventListener('pointermove', (e) => { if (drag) scroller.scrollLeft = drag.s - (e.clientX - drag.x); });
  window.addEventListener('pointerup', () => { drag = null; scroller.classList.remove('is-drag'); });
  scroller.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.shiftKey) { scroller.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  // Video: load YouTube only on click
  const vf = $('.video__frame');
  vf.addEventListener('click', () => {
    if (vf.querySelector('iframe')) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${vf.dataset.yt}?autoplay=1&rel=0`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.title = 'Alee Club Teen India Auditions';
    vf.appendChild(f);
  });

  // Registration form → WhatsApp
  const form = $('.form');
  // Preselect the audition city from ?city= (links from the city pages)
  const qCity = new URLSearchParams(location.search).get('city');
  if (qCity) { const o = [...form.querySelectorAll('#f-city option')].find((x) => x.value.toLowerCase() === qCity.toLowerCase()); if (o) o.selected = true; }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('.form__msg');
    let ok = true;
    $$('input, select', form).forEach((el) => {
      const bad = !el.checkValidity() || (el.name === 'phone' && el.value.replace(/\D/g, '').length < 10);
      el.closest('.field').classList.toggle('is-error', bad);
      if (bad) ok = false;
    });
    if (!ok) { msg.textContent = 'Please fill all fields correctly.'; msg.classList.add('is-error'); return; }
    const f = Object.fromEntries(new FormData(form));
    const text = `Hi Alee Club, I want to register for the Miss & Mr Teen India audition.\n\nName: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone}\nAge: ${f.age}\nPreferred city: ${f.city}`;
    window.open(`https://wa.me/919811126746?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    msg.classList.remove('is-error');
    msg.textContent = 'Thank you! Send the WhatsApp message and our team will contact you.';
    form.reset();
  });

  // Nav: hide on scroll down, active section
  const nav = $('.nav');
  let lastY = 0;
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle('is-hidden', y > 300 && y > lastY && !document.body.classList.contains('menu-open'));
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  const navLinks = $$('.nav__links a');
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
  }), { rootMargin: '-45% 0px -50% 0px' });
  navLinks.forEach((a) => { const s = $(a.getAttribute('href')); if (s) io.observe(s); });

  /* ---------------- Hero sparkles canvas ---------------- */
  const canvas = $('.hero__sparkles');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, parts = [], mouse = { x: 0.5, y: 0.5 }, heroVisible = true;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = Math.round(Math.min(140, (W * H) / 9000));
    parts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + 0.4, s: Math.random() * 0.35 + 0.08, t: Math.random() * Math.PI * 2, z: Math.random() * 0.8 + 0.2, star: Math.random() < 0.12 }));
  };
  const drawStar = (x, y, r) => {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 3); ctx.quadraticCurveTo(x, y, x + r * 3, y); ctx.quadraticCurveTo(x, y, x, y + r * 3); ctx.quadraticCurveTo(x, y, x - r * 3, y); ctx.quadraticCurveTo(x, y, x, y - r * 3);
    ctx.fill();
  };
  const tick = () => {
    if (heroVisible) {
      ctx.clearRect(0, 0, W, H);
      const mx = (mouse.x - 0.5) * 30, my = (mouse.y - 0.5) * 30;
      for (const p of parts) {
        p.y -= p.s * p.z; p.t += 0.03;
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        const a = 0.35 + Math.sin(p.t) * 0.35;
        ctx.fillStyle = `rgba(243, 229, 171, ${Math.max(0, a) * p.z})`;
        const x = p.x + mx * p.z, y = p.y + my * p.z;
        if (p.star) drawStar(x, y, p.r * (0.8 + Math.sin(p.t) * 0.3));
        else { ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    requestAnimationFrame(tick);
  };
  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; }).observe($('.hero'));
  $('.hero').addEventListener('pointermove', (e) => { mouse.x = e.clientX / window.innerWidth; mouse.y = e.clientY / window.innerHeight; });
  if (!reduced) tick(); else { parts.forEach((p) => { p.s = 0; }); heroVisible = true; tick(); heroVisible = false; }

  /* ---------------- No GSAP / reduced motion fallback ---------------- */
  const loader = $('.loader');
  const finishLoader = () => { document.body.classList.remove('is-loading'); loader.classList.add('is-done'); loader.style.display = 'none'; };
  if (!hasGsap || reduced) {
    $$('.reveal, .reveal-card').forEach((el) => { el.style.opacity = 1; });
    finishLoader();
    return;
  }

  /* ================= GSAP motion ================= */
  gsap.registerPlugin(ScrollTrigger, SplitText);

  // Smooth scroll
  if (typeof window.Lenis !== 'undefined') {
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id.length < 2) { e.preventDefault(); lenis.scrollTo(0); return; }
      const t = $(id);
      if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: id === '#marquee' ? 0 : -20, duration: 1.4 }); }
    }));
  }

  // Scroll progress
  gsap.to('.progress span', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.2 } });

  // ---- Preloader → hero intro
  const counter = { v: 0 };
  const countEl = $('.loader__count span');
  const heroTitle = new SplitText('.hero__title .line', { type: 'chars', charsClass: 'char' });
  gsap.set(heroTitle.chars, { yPercent: 110, rotate: 6 });
  gsap.set(['.hero__eyebrow', '.hero__lead', '.hero__actions > *', '.hero__badges li', '.float-card', '.spin-badge', '.hero__scroll'], { opacity: 0, y: 30 });
  gsap.set('.arch', { clipPath: 'inset(100% 0 0 0 round 999px 999px 28px 28px)' });
  gsap.set('.arch img', { scale: 1.4 });

  const intro = gsap.timeline({ paused: true });
  intro
    .to('.loader__inner', { opacity: 0, y: -30, duration: 0.5, ease: 'power2.in' })
    .to('.loader__curtain--l', { xPercent: -100, duration: 1.2, ease: 'expo.inOut' }, '<0.2')
    .to('.loader__curtain--r', { xPercent: 100, duration: 1.2, ease: 'expo.inOut' }, '<')
    .add(finishLoader, '-=0.4')
    .to(heroTitle.chars, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.035 }, '-=0.7')
    .to('.arch', { clipPath: 'inset(0% 0 0 0 round 999px 999px 28px 28px)', duration: 1.4, ease: 'expo.inOut' }, '<0.1')
    .to('.arch img', { scale: 1.12, duration: 1.8, ease: 'expo.out' }, '<0.2')
    .to('.hero__eyebrow', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '<0.1')
    .to('.hero__lead', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '<0.15')
    .to('.hero__actions > *', { opacity: 1, y: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out' }, '<0.1')
    .to('.hero__badges li', { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out' }, '<0.1')
    .to(['.spin-badge', '.float-card', '.hero__scroll'], { opacity: 1, y: 0, duration: 0.9, stagger: 0.12, ease: 'back.out(1.6)' }, '<');

  let loaded = document.readyState === 'complete';
  window.addEventListener('load', () => { loaded = true; });
  gsap.to(counter, {
    v: 100, duration: 1.6, ease: 'power2.inOut',
    onUpdate: () => { countEl.textContent = Math.round(counter.v); },
    onComplete: function wait() { if (loaded || performance.now() > 4500) intro.play(); else setTimeout(wait, 100); },
  });

  // ---- Hero scroll parallax
  gsap.to('.hero__visual', { yPercent: -18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.hero__copy', { yPercent: 12, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.hero__beams', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // ---- Split headings
  $$('.split').forEach((h) => {
    const s = new SplitText(h, { type: 'lines,words', linesClass: 'split-line', mask: 'lines', wordsClass: 'word' });
    gsap.from(s.words, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.04, scrollTrigger: { trigger: h, start: 'top 85%' } });
  });

  // ---- Reveals
  ScrollTrigger.batch('.reveal', { start: 'top 88%', onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.08, overwrite: true }) });
  ScrollTrigger.batch('.reveal-card', { start: 'top 90%', onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 70, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'expo.out', stagger: 0.1, overwrite: true }) });
  ScrollTrigger.batch('.card, .crown, .ach:not(.is-extra), .zone li, .names li, .chips li', { start: 'top 92%', onEnter: (els) => gsap.from(els, { opacity: 0, y: 50, duration: 0.9, ease: 'power3.out', stagger: 0.05 }) });

  // ---- Counters
  $$('.count').forEach((el) => {
    const to = +el.dataset.to, from = +(el.dataset.from || 0), o = { v: from };
    el.textContent = from;
    gsap.to(o, { v: to, duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' }, onUpdate: () => { el.textContent = Math.round(o.v); } });
  });

  // ---- Celebrity marquee (speeds up with scroll velocity)
  const mTrack = $('.marquee__track');
  const mRow = $('.marquee__row');
  mTrack.appendChild(mRow.cloneNode(true));
  const mTween = gsap.to(mTrack, { xPercent: -50, ease: 'none', duration: +mTrack.dataset.speed || 45, repeat: -1 });
  let dirTimer;
  ScrollTrigger.create({
    onUpdate: (self) => {
      const v = gsap.utils.clamp(-6, 6, self.getVelocity() / 300);
      gsap.to(mTween, { timeScale: (self.direction === -1 ? -1 : 1) * (1 + Math.abs(v)), duration: 0.3, overwrite: true });
      clearTimeout(dirTimer);
      dirTimer = setTimeout(() => gsap.to(mTween, { timeScale: self.direction === -1 ? -1 : 1, duration: 0.8 }), 150);
    },
  });

  // ---- Testimonials rows
  $$('.voices__row').forEach((row) => {
    const dir = +row.dataset.dir;
    gsap.set(row, { xPercent: dir === 1 ? 0 : -50 });
    const tw = gsap.to(row, { xPercent: dir === 1 ? -50 : 0, ease: 'none', duration: 70, repeat: -1 });
    row.addEventListener('mouseenter', () => gsap.to(tw, { timeScale: 0.1, duration: 0.6 }));
    row.addEventListener('mouseleave', () => gsap.to(tw, { timeScale: 1, duration: 0.6 }));
  });

  // ---- Journey: horizontal pinned scroll on desktop
  const mm = gsap.matchMedia();
  mm.add('(min-width: 861px)', () => {
    const track = $('.journey__track');
    const dist = () => track.scrollWidth - (window.innerWidth - track.getBoundingClientRect().left) + 40;
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.journey', start: 'top top', end: () => `+=${dist()}`, pin: '.journey__pin', scrub: 0.8, invalidateOnRefresh: true } });
    tl.to(track, { x: () => -dist(), ease: 'none' }, 0).to('.journey__bar span', { scaleX: 1, ease: 'none' }, 0);
    $$('.step').forEach((st) => {
      gsap.from(st.querySelector('.step__num'), { yPercent: 60, opacity: 0, ease: 'power2.out', scrollTrigger: { trigger: st, containerAnimation: tl, start: 'left 95%', end: 'left 55%', scrub: true } });
    });
  });
  mm.add('(max-width: 860px)', () => {
    gsap.from('.step', { y: 60, opacity: 0, stagger: 0.12, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '.journey__track', start: 'top 85%' } });
  });

  // ---- HIV/AIDS ribbon draws itself
  const rib = $('.ribbon__path');
  const len = rib.getTotalLength();
  gsap.set(rib, { strokeDasharray: len, strokeDashoffset: len });
  gsap.to(rib, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.cause', start: 'top 75%', end: 'center 45%', scrub: 1 } });
  gsap.from('.ribbon', { rotate: -12, scale: 0.85, ease: 'none', scrollTrigger: { trigger: '.cause', start: 'top bottom', end: 'bottom top', scrub: true } });

  // ---- Phones parallax
  gsap.fromTo('.phone--front', { y: 80 }, { y: -60, ease: 'none', scrollTrigger: { trigger: '.app', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.fromTo('.phone--back', { y: -30 }, { y: 70, ease: 'none', scrollTrigger: { trigger: '.app', start: 'top bottom', end: 'bottom top', scrub: true } });

  // ---- Academy card + video zoom
  gsap.fromTo('.video__frame', { scale: 0.88, borderRadius: 60 }, { scale: 1, borderRadius: 30, ease: 'none', scrollTrigger: { trigger: '.video__frame', start: 'top bottom', end: 'center center', scrub: true } });

  // ---- Footer big word fills with gold
  gsap.to('.footer__big', { backgroundSize: '100% 100%', ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'top 30%', scrub: true } });

  // ---- 3D tilt + glare
  if (finePointer) {
    $$('.tilt').forEach((el) => {
      const rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3' });
      const ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        ry((px - 0.5) * 12); rx((0.5 - py) * 10);
        el.style.setProperty('--mx', `${px * 100}%`); el.style.setProperty('--my', `${py * 100}%`);
      });
      el.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });

    // Magnetic buttons
    $$('.magnetic').forEach((el) => {
      const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
      const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
      el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); x((e.clientX - r.left - r.width / 2) * 0.3); y((e.clientY - r.top - r.height / 2) * 0.4); });
      el.addEventListener('pointerleave', () => { x(0); y(0); });
    });

    // Custom cursor
    const cur = $('.cursor');
    const dx = gsap.quickTo('.cursor__dot', 'left', { duration: 0.05 }), dy = gsap.quickTo('.cursor__dot', 'top', { duration: 0.05 });
    const rxq = gsap.quickTo('.cursor__ring', 'left', { duration: 0.35, ease: 'power3' }), ryq = gsap.quickTo('.cursor__ring', 'top', { duration: 0.35, ease: 'power3' });
    window.addEventListener('pointermove', (e) => { dx(e.clientX); dy(e.clientY); rxq(e.clientX); ryq(e.clientY); });
    document.addEventListener('pointerover', (e) => cur.classList.toggle('is-hover', !!e.target.closest('a, button, .card, .ach, .crown, input, select, .tl')));
  }

  window.addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
