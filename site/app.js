{
// Other pages carry the home page in a <template>, so their own text stands alone until it is needed.
{ const kept = document.getElementById('home-template'); if (kept) kept.replaceWith(kept.content); }
const $ = id => document.getElementById(id);
const { T, REGION, PAGE, guided, full, esc, fold, src, href, url } = window.TRIPIVA;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };


// The address decides the language; only the bare home page falls back to the visitor's last choice.
const langOf = () => { const q = new URLSearchParams(location.search).get('lang'); return q === 'tr' || q === 'en' ? q : location.pathname.startsWith('/admin') || (location.pathname === '/' && store.get('tripiva-lang') === 'tr') ? 'tr' : 'en'; };
let lang = langOf(), V = window.TRIPIVA.view(lang);
let places = [], map = null, world = null, mapFailed = false, active = 0, region = '', country = '', homeScroll = 0, route = '';
const t = k => T[lang][k];
const loc = p => p[lang];
const gname = p => V.gname(p);
const month = d => V.month(d);
const days = p => V.days(p);
const link = path => esc(href(path, lang));
const tint = c => document.documentElement.style.setProperty('--place', c);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FX = window.FX || { ok:false };
let motion = FX.ok && (store.get('tripiva-motion') ?? (calm.matches ? 'off' : 'on')) === 'on';
let hero = null, sky = null, lens = null, auto = 0, homeDrawn = false;

// links this page can open without loading a new one
const local = a => a.origin === location.origin && (a.pathname === '/' || a.pathname.startsWith('/journeys/') || PAGE.test(a.pathname));
function chrome() {
  document.documentElement.lang = lang; V = window.TRIPIVA.view(lang);
  document.querySelectorAll('a[href^="/"]').forEach(e => { if (local(e)) e.setAttribute('href', href(e.pathname + e.hash, lang)); });
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', t(e.dataset.a)));
  document.querySelectorAll('[data-p]').forEach(e => { e.placeholder = t(e.dataset.p); });
  $('lang').textContent = t('other'); $('lang').setAttribute('aria-label', `${t('other')}: ${t('otherLabel')}`);
  motionLabel();
}
function motionLabel() { $('motion').hidden = !FX.ok; $('motion').textContent = t(motion ? 'motionOff' : 'motionOn'); $('motion').classList.toggle('call', !motion); if (sky) skyState(sky.playing, sky.over); }

function drawStrip() {
  $('strip').innerHTML = places.map((p, i) => `<button type="button" data-i="${i}" aria-pressed="${i === active}" aria-label="${esc(loc(p).city)}, ${esc(loc(p).country)}"><img src="${src(p, i === active && !motion ? 1080 : 480)}" alt="" draggable="false"></button>`).join('');
}
function drawNow() {
  const p = places[active], l = loc(p);
  tint(p.color);
  if (!$('hero-board')) $('now').innerHTML = '<div class="board" id="hero-board" data-n="10" aria-hidden="true"></div><div id="now-text"></div>';
  flap($('hero-board'), l.city);
  $('now-text').innerHTML = `<p><span class="sr">${esc(l.city)}, </span>${esc(l.country)}, ${month(p.date)}</p><p>${esc(l.line)}</p><a href="${esc(url(p, lang))}">${esc(t('open')(l.city))}</a>`;
}
const flap = (el, name) => FX.board ? FX.board(el, name.toLocaleUpperCase(lang), motion) : (el.textContent = name);
function show(i) {
  const list = $('strip').children;
  list[active].setAttribute('aria-pressed', 'false');
  active = (i + places.length) % places.length;
  const b = list[active];
  b.setAttribute('aria-pressed', 'true');
  if (!motion) b.firstChild.src = src(places[active], 1080);
  drawNow(); hero?.select(active);
  const s = $('strip');
  if (s.scrollWidth > s.clientWidth + 4) s.scrollTo({ left: active * 44 - 28, behavior: motion ? 'smooth' : 'auto' });
}

// The flat map's outlines are only fetched where they are shown: without motion, or on the admin page.
let mapLoad = null;
const mapData = () => mapLoad ||= Promise.all([load('/map.json'), load('/world.json')]).then(([m, w]) => { map = m; world = w; if (homeDrawn) drawMap(); if (route === 'admin') window.ADMIN?.world(); }).catch(() => { mapFailed = true; if (homeDrawn) drawMap(); });
function drawMap() {
  const by = {};
  places.forEach(p => { (by[p.en.country] ||= []).push(p); });
  const names = Object.keys(by).sort((a, b) => loc(by[a][0]).country.localeCompare(loc(by[b][0]).country, lang));
  $('country').innerHTML = `<option value="">${esc(t('anyCountry'))}</option>` + names.map(n => `<option value="${esc(n)}">${esc(loc(by[n][0]).country)}</option>`).join('');
  $('country').value = country;
  if (mapFailed) { $('mapbox').textContent = t('mapFail'); return; }
  if (motion && !route) return; // the globe stands here; the flat map is drawn when motion is off
  if (!map) { mapData(); return; }
  const off = { l:[-12, 6, 'end'], r:[12, 6, 'start'], t:[0, -13, 'middle'], b:[0, 25, 'middle'] };
  const land = list => list.map(([n, d]) => by[n] ? `<path class="v${country === n ? ' on' : ''}" data-c="${esc(n)}" d="${d}"><title>${esc(loc(by[n][0]).country)}</title></path>` : `<path d="${d}"/>`).join('');
  // the small world map is only needed once a city lies outside the detailed one
  const far = places.some(p => !p.xy || p.xy[0] < 0 || p.xy[0] > 1000 || p.xy[1] < 0 || p.xy[1] > 860);
  $('mapbox').innerHTML = `${far ? `<svg class="world" viewBox="0 0 1000 504" aria-hidden="true">${land(world)}${places.map(p => `<circle cx="${p.wxy[0]}" cy="${p.wxy[1]}" r="3.5"/>`).join('')}</svg>` : ''}<svg viewBox="0 0 1000 860" role="group" aria-label="${esc(t('mapLabel'))}">${land(map)}${places.filter(p => p.xy).map(p => { const [x, y] = p.xy, o = off[p.side]; return `<a href="${esc(url(p, lang))}" aria-label="${esc(loc(p).city)}"><circle class="hitarea" cx="${x}" cy="${y}" r="17"/><circle class="dot" cx="${x}" cy="${y}" r="6"/><text x="${x + o[0]}" y="${y + o[1]}" text-anchor="${o[2]}">${esc(loc(p).city)}</text></a>`; }).join('')}</svg>`;
}

function drawGrid() {
  const regions = [...new Set(places.map(p => p.region))];
  $('filters').innerHTML = ['', ...regions].map(r => `<button type="button" data-r="${esc(r)}" aria-pressed="${r === region}">${esc(r ? (lang === 'tr' ? r : REGION[r]) : t('all'))}</button>`).join('');
  const q = fold($('search').value.trim());
  const hit = places.filter(p => (!region || p.region === region) && (!country || p.en.country === country) && (!q || fold([p.tr, p.en].flatMap(l => [l.city, l.guide || '', l.country, l.title]).join(' ')).includes(q)));
  $('grid').classList.toggle('all', hit.length === places.length);
  $('grid').innerHTML = (hit.length === places.length ? V.cards(hit) : hit.map(p => V.card(p)).join('')) || `<p class="empty">${esc(t('empty'))}</p>`;
  const c = country && places.find(p => p.en.country === country);
  $('found').innerHTML = `${esc(c ? `${loc(c).country}: ` : '')}${esc(t('found')(hit.length))}${region || country || q ? ` <button type="button" id="clear">${esc(t('clear'))}</button>` : ''}`;
}
function pickCountry(n) {
  country = country === n ? '' : n; region = ''; $('search').value = '';
  drawMap(); drawGrid();
  if (country) $('journeys').scrollIntoView();
}

function drawPlan() {
  const keep = $('pick').value || 'rome';
  $('pick').innerHTML = places.filter(full).sort((a, b) => gname(a).localeCompare(gname(b), lang)).map(p => `<option value="${p.slug}">${esc(gname(p))}</option>`).join('');
  $('pick').value = keep;
  fillPlan();
}
function fillPlan() {
  const p = places.find(x => x.slug === $('pick').value) || places.find(full);
  $('guides').hidden = !p; if (!p) return;
  $('guides').style.background = p.color;
  $('plan-lead').textContent = loc(p).lead;
  $('plan-days').innerHTML = days(p);
  $('plan-link').href = url(p, lang); $('plan-link').textContent = t('planLink')(gname(p));
}

function drawHome() {
  $('hero-intro').textContent = V.intro(places);
  $('fan').innerHTML = ['mostar', 'marrakech', 'bucharest', 'paris', 'oslo', 'ohrid', 'rome'].map(s => places.find(p => p.slug === s)).filter(Boolean).map((p, i, all) => `<img src="${src(p)}" alt="" loading="lazy" decoding="async" style="--k:${i - (all.length - 1) / 2}">`).join('');
  ads(); homeDrawn = true; drawStrip(); drawNow(); drawMap(); drawGrid(); drawPlan();
}

const guides = {}, drafts = window.drafts = {};
const guideOf = p => p.g ? Promise.resolve(p.g) : guides[p.slug] ||= load(`/api/places/${p.slug}`).then(d => d.g).catch(e => { delete guides[p.slug]; throw e; });
function drawPlace(p) {
  tint(p.color); if (guided(p)) ads();
  // the server has already sent this page complete
  if ($('page-view').querySelector('[data-place]')?.dataset.place === `${p.slug}-${lang}`) return;
  $('page-view').innerHTML = V.placePage(p, places, p.g);
  if (p.g || !guided(p)) return;
  const body = $('guide-body'), at = lang;
  guideOf(p).then(g => { if (body.isConnected && at === lang) body.innerHTML = V.guideBody(p, g[lang], places); }).catch(() => { if (body.isConnected) body.querySelector('.lead').textContent = t('guideFail'); });
}
function drawText(k) { tint('#3b4852'); $('page-view').innerHTML = V.pageOf(PAGES, k); }
// ads belong to the home page and the guides; the script is added once
function ads() {
  if (!/(^|\.)tripiva\.online$/.test(location.hostname) || document.querySelector('script[src*="adsbygoogle"]')) return;
  document.head.append(Object.assign(document.createElement('script'), { async:true, crossOrigin:'anonymous', src:'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1589289252083977' }));
}

const skyState = (on, all) => { $('sky-play').textContent = t(on ? 'pause' : 'play'); $('sky-all').textContent = t(all ? 'closer' : 'overview'); $('sky-zoom').hidden = !all; };
function motionStart() {
  document.documentElement.classList.toggle('motion', motion);
  $('sky').hidden = !motion; $('flat').hidden = motion;
  clearInterval(auto);
  if (!motion) { FX.halt?.(); if (homeDrawn) drawMap(); return; }
  FX.start(); if (where().kind === 'home') homeMotion();
}
// The opening and the globe are only built once the home page is really on screen.
function homeMotion() {
  hero ||= FX.hero(places, () => active);
  if (matchMedia('(hover: hover)').matches) setTimeout(viewer, 2600);
  hero.select(active); wakeSky(); clearInterval(auto); if (taken) return;
  // the hero moves on by itself until the visitor takes over
  auto = setInterval(() => { if (!document.hidden && !route && scrollY < innerHeight * .5) { $('now').setAttribute('aria-live', 'off'); show(active + 1); } }, 6500);
}
const viewer = () => lens ||= FX.viewer();
// the globe is prepared after the opening has played, or earlier if someone scrolls straight to it
let skyTimer = 0;
function wakeSky() {
  if (sky) { skyState(sky.playing, sky.over); return; }
  const build = () => { clearTimeout(skyTimer); eye.disconnect(); FX.prepare().then(() => { if (motion && !route) buildSky(); }); };
  const eye = new IntersectionObserver(l => { if (l.some(e => e.isIntersecting)) build(); }, { rootMargin:'0px 0px -12% 0px' }); eye.observe($('sky'));
  clearTimeout(skyTimer); skyTimer = setTimeout(() => (window.requestIdleCallback || setTimeout)(build), 3200);
}
function buildSky() {
  $('sky-range-o').max = places.length - 1;
  sky ||= FX.flight($('sky'), places, {
    href:p => url(p, lang), open:p => nav(url(p, lang)), name:p => loc(p).city, state:(on, all) => { if (sky) skyState(on, all); },
    stop:p => { flap($('sky-board'), loc(p).city); $('sky-info').innerHTML = `${esc(loc(p).country)}, ${month(p.date)}. <a href="${esc(url(p, lang))}">${esc(t('open')(loc(p).city))}</a>`; },
    progress:(s, n) => { const r = $('sky-range-o'); if (!r.held) r.value = Math.round(s); r.style.setProperty('--f', (s / n * 100).toFixed(2) + '%'); }
  });
  skyState(sky.playing, sky.over);
}
// a device that cannot hold 30 frames a second gets the still version, unless the visitor turned motion on themselves
FX.weak = lost => { if (!lost && store.get('tripiva-motion') === 'on') return; motion = false; motionLabel(); lens?.detach(); motionStart(); if (!route) { drawStrip(); drawNow(); } };
let taken = false; // someone chose a photo themselves
const takeOver = () => { taken = true; clearInterval(auto); $('now').setAttribute('aria-live', 'polite'); };
// Where the address points: a city, a text page, the admin page or a part of the home page.
function where() {
  const path = location.pathname, h = location.hash.slice(1);
  let slug = path.match(/^\/journeys\/([^/]+)/)?.[1];
  if (slug) { try { slug = decodeURIComponent(slug); } catch {} const p = drafts[slug] || places.find(x => x.slug === slug); return { kind:p ? 'place' : 'missing', id:slug, p }; }
  const text = path.match(PAGE)?.[1];
  if (text) return { kind:'text', id:text };
  return path.startsWith('/admin') ? { kind:'admin', id:'admin' } : { kind:'home', id:'', h };
}
function nav(to) {
  // public pages opened from the admin page are loaded fresh, except drafts, which only exist here
  const slug = to.match(/^\/journeys\/([^/?#]+)/)?.[1];
  if (route === 'admin' && !drafts[slug]) { location.href = to; return; }
  if (to !== location.pathname + location.search + location.hash) history.pushState(null, '', to);
  move();
}
function move() {
  const now = langOf();
  if (location.pathname !== '/' && now !== lang) { lang = now; relabel(); }
  goSmooth();
}
let lastCard = null;
function goSmooth() {
  const { p, id } = where();
  if (id && id === route) return; // only the part after # changed
  lens?.detach();
  const from = lastCard?.isConnected && p ? lastCard : null; lastCard = null;
  if (!motion || !document.startViewTransition || !from) { go(false); return; }
  // only the photo travels; the rest of the page changes at once, which keeps the browser free
  from.style.viewTransitionName = 'shot';
  const vt = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    go(false, 760);
    if (p && $('shot')) $('shot').style.viewTransitionName = 'shot';
  });
  for (const x of [vt.ready, vt.finished]) x.catch(() => {}); // skipped when someone moves on quickly
}

function go(first, wait = 0) {
  const { kind, id, p, h } = where();
  if (!route && !first) homeScroll = goScroll;
  $('nav').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false');
  if (kind !== 'home') {
    if (p) drawPlace(p); else if (kind === 'text') drawText(id); else if (kind === 'admin') window.ADMIN?.draw($('page-view')); else { tint('#3b4852'); $('page-view').innerHTML = V.missing(); }
    lens?.detach();
    if (p && motion) setTimeout(() => { if (motion && route === id && $('shot')) viewer().attach($('shot'), p, 1080, 2.4); }, wait || 60);
    $('home-view').hidden = true; $('page-view').hidden = false; route = id;
    scrollTo({ top:0, behavior:'instant' });
    if (!first) $('page-view').querySelector('h1')?.focus({ preventScroll:true });
  } else {
    const from = route; lens?.detach();
    $('home-view').hidden = false; $('page-view').hidden = true; route = '';
    if (!homeDrawn) drawHome();
    if (motion && !first) homeMotion();
    tint(places[active].color);
    const el = h && h !== 'content' && document.getElementById(h);
    if (from && h === 'journeys' && homeScroll > 0) scrollTo({ top:homeScroll, behavior:'instant' });
    else if (el && h !== 'home') el.scrollIntoView(from || first ? { behavior:'instant' } : undefined);
    else if (h !== 'content') scrollTo({ top: from && !h ? homeScroll : 0, behavior: from ? 'instant' : 'auto' });
  }
  document.title = p ? V.title('place', p) : kind === 'text' ? V.title('text', PAGES[id][lang][0]) : kind === 'admin' ? 'Yönetim | Tripiva' : kind === 'missing' ? V.title('text', t('missing')) : V.title('home');
}

let goScroll = 0;
addEventListener('scroll', () => { if (!route) goScroll = scrollY; }, { passive:true });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || !places.length) return;
  const u = new URL(a.getAttribute('href'), location.href);
  if (a.getAttribute('href').startsWith('#') || !local(u)) return;
  e.preventDefault(); if (!route) goScroll = scrollY; nav(u.pathname + u.search + u.hash);
});

$('strip').addEventListener('click', e => { takeOver(); const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (i === active) nav(url(places[i], lang)); else show(i); });
$('strip').addEventListener('keydown', e => { const d = { ArrowRight:1, ArrowLeft:-1 }[e.key]; if (d) { takeOver(); e.preventDefault(); show(active + d); $('strip').children[active].focus({ preventScroll:true }); } });
$('prev').onclick = () => { takeOver(); show(active - 1); };
$('next').onclick = () => { takeOver(); show(active + 1); };
$('map').addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) pickCountry(c.dataset.c); });
$('filters').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { region = b.dataset.r; country = ''; drawMap(); drawGrid(); $('filters').querySelector('[aria-pressed=true]').focus(); } });
$('found').addEventListener('click', e => { if (e.target.id === 'clear') { region = country = ''; $('search').value = ''; drawMap(); drawGrid(); $('search').focus(); } });
$('search').addEventListener('input', drawGrid);
$('pick').addEventListener('change', () => { fillPlan(); if (motion) [...$('plan-days').children].forEach((d, i) => d.animate([{ opacity:0, transform:innerWidth < 700 ? 'translateY(24px)' : 'perspective(700px) rotateY(-55deg)' }, { opacity:1, transform:'none' }], { duration:650, delay:i * 110, easing:'cubic-bezier(.2,.8,.2,1)', fill:'backwards' })); });
$('country').addEventListener('change', e => { country = e.target.value; region = ''; $('search').value = ''; drawMap(); drawGrid(); });
$('motion').onclick = () => { motion = !motion; store.set('tripiva-motion', motion ? 'on' : 'off'); motionLabel(); motionStart(); if (motion && route) go(true); if (!motion) lens?.detach(); drawStrip(); drawNow(); };
$('sky-play').onclick = () => { if (!sky) return; if (sky.over) sky.overview(false); sky.play(!sky.playing); };
$('sky-zoom').onclick = e => { const z = e.target.dataset.z; if (z) sky?.zoom(+z); };
$('sky-all').onclick = () => sky?.overview(!sky.over);
{ const g = $('sky-range-o'); g.addEventListener('pointerdown', () => { g.held = true; }); addEventListener('pointerup', () => { g.held = false; }); g.addEventListener('input', () => { if (!sky) return; sky.play(false); sky.seek(+g.value); skyState(false, 0); }); }
document.addEventListener('pointerover', e => { if (!motion || !lens || route || e.pointerType === 'touch') return; const c = e.target.closest('.card'); if (!c) { lens.detach(); return; } const h = c.querySelector('.ph'), p = places.find(x => x.slug === h.dataset.s); if (p) { const w = h.clientWidth * Math.min(2, devicePixelRatio || 1); lens.attach(h, p, w > 720 ? 1080 : w > 480 ? 720 : 480, .9); }; });
document.addEventListener('click', e => { lastCard = e.target.closest('.card')?.querySelector('.ph') || null; }, true);
async function sendMessage(e) {
  e.preventDefault();
  const form = e.target, note = form.querySelector('[role=status]'), button = form.querySelector('[type=submit]');
  button.disabled = true; note.textContent = t('fSending');
  try {
    const r = await fetch('/api/contact', { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (r.ok) { form.reset(); note.textContent = t('fSent'); }
    else note.textContent = lang === 'tr' && (await r.json().catch(() => ({}))).error || t('fFail');
  } catch { note.textContent = t('fFail'); }
  button.disabled = false;
}
$('contact-form').addEventListener('submit', sendMessage);
$('page-view').addEventListener('submit', e => { if (e.target.id === 'contact-page-form') sendMessage(e); });
$('page-view').addEventListener('click', e => { const j = e.target.closest('[data-jump]'); if (j) $(j.dataset.jump).scrollIntoView(); });
$('menu').onclick = () => $('menu').setAttribute('aria-expanded', String($('nav').classList.toggle('open')));
$('nav').addEventListener('click', e => { if (e.target.closest('a')) { $('nav').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false'); } });
$('lang').onclick = () => {
  lang = lang === 'tr' ? 'en' : 'tr'; store.set('tripiva-lang', lang);
  history.replaceState(null, '', href(location.pathname + location.hash, lang));
  relabel(); if (route && places.length) go(true);
};
function relabel() { $('c-status').textContent = ''; chrome(); if (!places.length) return; lens?.detach(); if (homeDrawn) drawHome(); sky?.names(); }

const load = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
chrome();
const oldAdmin = () => { if (location.hash === '#admin') location.replace('/admin'); }; // the old site's admin address
oldAdmin(); addEventListener('hashchange', oldAdmin);
history.scrollRestoration = 'manual';
load('/api/places').then(d => {
  places = d; if (places.length) { if (where().kind === 'home') drawHome(); motionStart(); }
  window.ADMIN?.init({ load, guideOf, world:() => world, esc, src, month, fold, drafts, url:p => url(p, lang) });
  go(true);
  addEventListener('popstate', move);
  if (route === 'admin') mapData();
}).catch(() => { $('hero-intro').textContent = t('fail'); });
}
