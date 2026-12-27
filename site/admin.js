// Yönetim ekranı (/admin). Şehirler /api/places, mesajlar /api/messages üzerinden okunur ve kaydedilir.
window.ADMIN = (() => {
const REGIONS = ['Avrupa', 'Asya', 'Afrika', 'Amerika', 'Okyanusya'];
const LN = { tr:'Türkçe', en:'English' };
let X, box, d = null, L = 'tr', tab = 'list', query = '', dirty = false, busy = false, inside = false;
let all = [], mail = [], names = [];
const fresh = new Map(); // seçilmiş ama henüz yüklenmemiş fotoğraflar: geçici adres -> { big, small }
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const id = path => 'f-' + path.replaceAll('.', '-');
const get = path => path.split('.').reduce((o, k) => o?.[k], d) ?? '';
const set = (path, v) => { const k = path.split('.'), last = k.pop(); k.reduce((o, x) => o[x] ??= {}, d)[last] = v; };
const emptyGuide = () => ({ lead:'', intro:['', ''], facts:['', '', '', ''].map(() => ['', '']), days:[0, 1, 2].map(() => ['', '', '', '']), stops:Array.from({ length:8 }, () => ['', '']), eat:Array.from({ length:4 }, () => ['', '']), extra:['', ''], know:Array.from({ length:3 }, () => ['', '']), half:'' });
const instaOk = u => { try { const x = new URL(u); return x.protocol === 'https:' && /^(www\.)?instagram\.com$/.test(x.hostname) && /^\/(?:[\w.]+\/)?(p|reel|tv)\/[^/]+\/?$/.test(x.pathname); } catch { return false; } };
const cleanInsta = u => { const x = new URL(u); return 'https://www.instagram.com' + x.pathname.replace(/^\/[\w.]+(?=\/(p|reel|tv)\/)/, ''); };
async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, { method, headers:body ? { 'content-type':'application/json' } : {}, body:body && JSON.stringify(body) }).catch(() => { throw new Error('Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { inside = false; throw new Error('Oturumun kapandı. Bu sayfayı başka bir sekmede açıp giriş yap, sonra burada tekrar kaydet.'); }
  if (!r.ok) throw new Error(data.error || 'Bir sorun oluştu. Tekrar dene.');
  return data;
}
const remember = p => { X.drafts[p.slug] = p; };

function init(ctx) { X = ctx; X.load('/geo/names.json').then(n => { names = n; }).catch(() => {}); addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); }); }

/* ---------- giriş ---------- */
async function draw(el) {
  box = el;
  document.documentElement.style.setProperty('--place', '#22313f');
  if (inside) { frame(); return; }
  box.innerHTML = '<div class="adm"><div class="adm-top"><div class="wrap"><h1 tabindex="-1">Yönetim</h1><p role="status">Yükleniyor…</p></div></div></div>';
  try { (await api('session')).authenticated ? await enter() : login(); }
  catch (e) { box.querySelector('[role=status]').textContent = e.message; }
}
function login() {
  box.innerHTML = `<div class="adm"><div class="adm-top"><div class="wrap"><h1 tabindex="-1">Yönetim</h1><form class="adm-login"><label for="a-user">Kullanıcı adı</label><input id="a-user" name="username" autocomplete="username" autocapitalize="none" required><label for="a-pass">Şifre</label><input id="a-pass" name="password" type="password" autocomplete="current-password" required><button class="btn" type="submit">Giriş yap</button><p role="alert"></p></form></div></div></div>`;
  const form = box.querySelector('form');
  form.addEventListener('submit', async e => {
    e.preventDefault(); form.querySelector('button').disabled = true; form.lastChild.textContent = '';
    try { await api('login', 'POST', Object.fromEntries(new FormData(form))); await enter(); }
    catch (x) { form.lastChild.textContent = x.message; form.querySelector('button').disabled = false; }
  });
}
async function enter() {
  [all, mail] = await Promise.all([api('admin/places'), api('messages')]);
  all.forEach(remember); inside = true; frame();
}
/* ---------- liste ---------- */
function frame() {
  box.innerHTML = `<div class="adm"><div class="adm-top"><div class="wrap"><h1 tabindex="-1">Yönetim</h1>
  <div class="adm-tabs" role="group" aria-label="Yönetim bölümleri"><button type="button" data-go="list">Şehirler</button><button type="button" data-go="mail">Mesajlar</button><button type="button" data-go="new" class="add">Yeni şehir ekle</button><button type="button" data-out="1">Çıkış yap</button></div></div></div><div class="wrap adm-body" id="adm-body"></div></div>`;
  box.firstChild.addEventListener('click', click);
  box.firstChild.addEventListener('input', input);
  box.firstChild.addEventListener('change', change);
  box.firstChild.addEventListener('submit', e => e.preventDefault());
  show(d ? 'edit' : tab === 'edit' ? 'list' : tab);
}
function show(name) {
  tab = name;
  const n = mail.filter(m => !m.read).length;
  box.querySelectorAll('.adm-tabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.go === (name === 'edit' ? (d.unsaved ? 'new' : 'list') : name)); if (b.dataset.go === 'mail') b.textContent = n ? `Mesajlar (${n} yeni)` : 'Mesajlar'; });
  ({ list, mail:inbox, edit }[name])();
}
function list() {
  const hit = all.filter(p => !query || X.fold(`${p.tr.city} ${p.tr.country} ${p.en.city} ${p.tr.guide || ''}`).includes(X.fold(query)));
  $('adm-body').innerHTML = `<p class="say" id="list-msg" role="status"></p><div class="adm-bar"><h2>${all.length} şehir</h2><input type="search" id="adm-q" placeholder="Şehir ara" aria-label="Şehir ara" value="${X.esc(query)}" autocomplete="off"></div>
  <ul class="adm-list">${hit.map(p => `<li><img src="${X.src(p)}" alt="" loading="lazy" width="60" height="80"><div><b>${X.esc(p.tr.city || 'Adsız şehir')}</b><span>${X.esc(p.tr.country)}, ${X.month(p.date)}</span></div><span class="tags"><i class="${p.hidden ? 'off' : 'on'}">${p.hidden ? 'Taslak' : 'Yayında'}</i>${p.insta ? '<i>Instagram</i>' : ''}</span><span class="acts"><a href="${X.url(p)}">Sayfayı gör</a><button type="button" class="main" data-edit="${p.slug}">Düzenle</button></span></li>`).join('') || '<li>Bu adla bir şehir yok.</li>'}</ul>`;
}
function inbox() {
  const when = m => new Intl.DateTimeFormat('tr-TR', { dateStyle:'medium', timeStyle:'short' }).format(new Date(m.createdAt));
  $('adm-body').innerHTML = `<p class="say" id="list-msg" role="status"></p><div class="adm-bar"><h2>Gelen mesajlar</h2></div>${mail.length ? '' : '<p>Henüz mesaj yok. İletişim formundan yazılanlar burada görünür.</p>'}<ul class="adm-mail">${mail.map(m => `<li class="${m.read ? '' : 'new'}"><b>${X.esc(m.name)}</b> <span><a href="mailto:${X.esc(encodeURIComponent(m.email).replace('%40', '@'))}">${X.esc(m.email)}</a>, ${when(m)}</span><p>${X.esc(m.message)}</p><button type="button" data-read="${X.esc(m.id)}">${m.read ? 'Okunmadı yap' : 'Okundu yap'}</button> <button type="button" data-delmail="${X.esc(m.id)}">Sil</button></li>`).join('')}</ul>`;
}

/* ---------- düzenleme ---------- */
function open(slug) {
  const p = slug && all.find(x => x.slug === slug);
  if (p) {
    d = clone(p); for (const l of ['tr', 'en']) { const e = emptyGuide(); d.g[l] = { ...e, ...d.g[l] }; for (const k of ['facts', 'stops', 'eat', 'know']) if (!d.g[l][k].length) d.g[l][k] = e[k]; }
    while (d.sources.length < 2) d.sources.push(['', '', '']);
    d.more ||= [];
  } else {
    const now = new Date();
    const side = () => ({ city:'', country:'', title:'', line:'', story:'', lead:'', days:[], stops:[] });
    d = { isNew:true, unsaved:true, side:'r', hidden:true, color:'#3b4852', date:`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, region:'Avrupa', updated:now.toISOString().slice(0, 10), tr:side(), en:side(), g:{ tr:emptyGuide(), en:emptyGuide() }, sources:[['', '', ''], ['', '', '']], more:[], insta:'' };
  }
  d.insta ||= ''; d.alt ||= ''; dirty = false; L = 'tr';
  show('edit'); scrollTo({ top:0, behavior:'instant' });
}
const inp = (path, label, o = {}) => `<div class="fl${o.wide ? ' wide' : ''}"><label for="${id(path)}">${label}</label>${o.rows ? `<textarea id="${id(path)}" data-f="${path}" rows="${o.rows}" maxlength="${o.max || 3000}" placeholder="${o.ph || ''}">${X.esc(get(path))}</textarea>` : `<input id="${id(path)}" data-f="${path}"${o.list ? ` list="${o.list}"` : ''} type="${o.type || 'text'}" maxlength="${o.max || 120}" placeholder="${o.ph || ''}" value="${X.esc(get(path))}">`}${o.help ? `<small>${o.help}</small>` : ''}</div>`;
const pairs = (path, a, b, add) => `<div class="pairs">${get(path).map((_, i) => `<div class="pair2">${inp(`${path}.${i}.0`, `${a} ${i + 1}`)}${inp(`${path}.${i}.1`, b, { rows:3 })}${add ? `<button type="button" class="x" data-rm="${path}.${i}">Bu satırı sil</button>` : ''}</div>`).join('')}</div>${add ? `<button type="button" data-addrow="${path}">${add}</button>` : ''}`;
const langs = () => `<div class="lang-tabs" role="group" aria-label="Metin dili">${['tr', 'en'].map(l => `<button type="button" data-l="${l}" aria-pressed="${L === l}">${LN[l]}</button>`).join('')}</div>`;

function edit() {
  const g = `g.${L}`;
  $('adm-body').innerHTML = `<div class="ed"><form class="ed-form" novalidate>
  <div class="adm-bar"><h2>${d.unsaved ? 'Yeni şehir' : X.esc(d.tr.city)}</h2><button type="button" data-go="list">Listeye dön</button></div>
  <section><h3>Fotoğraf</h3>
    <label class="drop" id="drop" for="f-photo"><input type="file" id="f-photo" accept="image/*"><img id="drop-img" alt="Seçilen kapak fotoğrafı" ${d.img || !d.isNew ? `src="${X.src(d, 1080)}"` : 'hidden'}><span><b>${d.img || !d.isNew ? 'Fotoğrafı değiştir' : 'Kapak fotoğrafını seç'}</b><br>Tıkla ya da buraya sürükle. JPG, PNG veya WebP, en fazla 12 MB. Dikey fotoğraflar daha iyi durur.</span></label>
    <p id="photo-msg" role="status"></p>
    ${inp('alt', 'Fotoğrafta ne görünüyor?', { max:160, ph:'Örnek: Neretva üzerinde taş kemerli köprü', help:'Görme engelli ziyaretçiler ve Google Görseller için.' })}
    <h4>Bu yolculuktan başka fotoğraflar</h4><div class="thumbs">${d.more.map((m, i) => `<div><img src="${m}" alt=""><button type="button" data-cover="${i}">Kapak yap</button><button type="button" data-rmphoto="${i}">Sil</button></div>`).join('')}${d.more.length < 6 ? `<label class="more-add" for="f-more"><input type="file" id="f-more" accept="image/*" multiple>Fotoğraf ekle<br>(en fazla 6)</label>` : ''}</div>
  </section>
  <section><h3>Instagram bağlantısı</h3>
    ${inp('insta', 'Bu yolculuğun Instagram gönderisi', { max:500, type:'url', ph:'https://www.instagram.com/p/...', help:'Instagram’da gönderinin altındaki paylaş simgesinden “Bağlantıyı kopyala”yı seç ve buraya yapıştır. Boş bırakırsan sayfada profilin (@ensdgms) görünür.' })}
    <p id="insta-msg" role="status"></p>
  </section>
  <section><h3>Yer ve tarih</h3><div class="two-f">
    ${inp('tr.city', 'Şehir')}${inp('en.city', 'Şehir, İngilizce')}${inp('tr.country', 'Ülke')}${inp('en.country', 'Ülke, İngilizce', { list:'countries', help:'Listeden seçersen haritada işaretlenir.' })}<datalist id="countries">${names.map(n => `<option value="${X.esc(n)}">`).join('')}</datalist>
    <div class="fl"><label for="f-region">Kıta</label><select id="f-region" data-f="region">${REGIONS.map(r => `<option${r === d.region ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
    ${inp('date', 'Ne zaman gittin?', { type:'month' })}</div>
    <h4>Haritadaki yeri</h4><p class="small">Haritaya dokun, nokta oraya gider. <span id="ll"></span></p><div id="adm-map"></div>
  </section>
  <section><div class="with-lang"><h3>Senin notun</h3>${langs()}</div>
    ${inp(`${L}.title`, 'Başlık', { max:90, ph:'Bu yolculuğu nasıl hatırlıyorsun?' })}${inp(`${L}.line`, 'Kısa cümle', { max:150, help:'Açılış ekranında şehir adının altında görünür.' })}${inp(`${L}.story`, 'Hikâyen', { rows:5 })}
  </section>
  <section><div class="with-lang"><h3>Şehir rehberi</h3>${langs()}</div>
    ${inp(`${g}.lead`, 'Bir cümlede şehir', { max:200 })}${inp(`${g}.intro.0`, 'Giriş, birinci paragraf', { rows:5 })}${inp(`${g}.intro.1`, 'Giriş, ikinci paragraf', { rows:5 })}
    <details><summary>Pratik bilgiler</summary>${pairs(`${g}.facts`, 'Konu', 'Bilgi')}</details>
    <details><summary>Üç günlük plan</summary><p class="small">Küçük yerlerde yalnızca ilk günü doldur, kısa rehber olarak yayınlanır.</p>${[0, 1, 2].map(i => `<div class="day"><b>${i + 1}. gün</b>${inp(`${g}.days.${i}.0`, 'Günün adı')}${inp(`${g}.days.${i}.1`, 'Sabah', { rows:3 })}${inp(`${g}.days.${i}.2`, 'Öğleden sonra', { rows:3 })}${inp(`${g}.days.${i}.3`, 'Akşam', { rows:2 })}</div>`).join('')}</details>
    <details><summary>Görmeye değer yerler</summary>${pairs(`${g}.stops`, 'Yer', 'Neden gidilir?', 'Yer ekle')}</details>
    <details><summary>Ne yenir</summary>${pairs(`${g}.eat`, 'Yemek', 'Açıklama', 'Yemek ekle')}</details>
    <details><summary>Bu şehre özel bölüm</summary>${inp(`${g}.extra.0`, 'Başlık')}${inp(`${g}.extra.1`, 'Metin', { rows:6 })}</details>
    <details><summary>Gitmeden önce bil</summary>${pairs(`${g}.know`, 'Uyarı', 'Açıklama', 'Uyarı ekle')}${inp(`${g}.half`, 'Yarım günlük öneri', { rows:3 })}</details>
    <details><summary>Kaynaklar</summary><div class="pairs">${d.sources.map((_, i) => `<div class="pair2">${inp(`sources.${i}.0`, 'Kaynağın adı')}${inp(`sources.${i}.1`, 'İngilizce adı')}${inp(`sources.${i}.2`, 'Bağlantı', { type:'url', max:500, ph:'https://' })}<button type="button" class="x" data-rm="sources.${i}">Bu kaynağı sil</button></div>`).join('')}</div><button type="button" data-addrow="sources">Kaynak ekle</button></details>
  </section></form>
  <aside class="ed-side"><div class="mini" id="mini"></div><h3>Yayın kontrolü</h3><ul id="checks"></ul>
    <div class="ed-go"><button type="button" class="main" data-save="0">${d.unsaved || d.hidden ? 'Kaydet ve yayınla' : 'Değişiklikleri yayınla'}</button><button type="button" data-save="1">${d.unsaved || d.hidden ? 'Taslak olarak kaydet' : 'Yayından kaldır, taslak yap'}</button>${d.unsaved ? '' : '<button type="button" class="x" data-del="1">Şehri sil</button>'}</div><p id="save-msg" role="status"></p></aside></div>`;
  for (const ev of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(ev, e => { e.preventDefault(); $('drop').classList.toggle('over', ev === 'dragover'); if (ev === 'drop') cover(e.dataTransfer.files[0]); });
  world(); side(); instaMsg();
}
const len0 = JSON.stringify([emptyGuide(), emptyGuide()]).replace(/[[\]{}",:]/g, '').length;
function checks() {
  const len = l => JSON.stringify(d.g[l]).replace(/[[\]{}",:]/g, '').length, g = d.g;
  const short = !g.tr.days[1][0] && !g.tr.days[2][0], least = short ? 1200 : 2500, few = short ? 4 : 8; // yalnızca ilk gün yazılırsa kısa rehber olur
  const full = l => g[l].days.slice(0, short ? 1 : 3).every(x => x[0] && x[1]);
  const started = len('tr') + len('en') > len0; // boş rehber: sayfa yalnızca fotoğraf ve notla yayınlanır
  return [
    [!!(d.img || !d.isNew), 'Kapak fotoğrafı var'],
    [!!(d.tr.city && d.tr.country && d.en.city && d.en.country && d.wxy), 'Şehir, ülke ve haritadaki yer tamam'],
    [!!(d.tr.title && d.tr.story && d.en.title && d.en.story), 'Notun iki dilde de yazılı'],
    ...(started ? [
    [len('tr') >= least && len('en') >= least, `Rehber yeterince ayrıntılı (TR ${len('tr')}, EN ${len('en')} harf, en az ${least})`],
    [full('tr') && full('en'), short ? 'Bir günlük plan iki dilde tamam (kısa rehber)' : 'Üç günün planı iki dilde tamam'],
    [['tr', 'en'].every(l => g[l].stops.filter(s => s[0] && s[1]).length >= few), `En az ${few} yer anlatılmış`],
    [d.sources.filter(s => /^https:\/\/\S+\.\S+/.test(s[2])).length >= 2, 'En az 2 kaynak bağlantısı var']] : [[true, 'Rehber boş, sayfa yalnızca fotoğraf ve notla yayınlanır']]),
    [!d.insta || instaOk(d.insta), 'Instagram bağlantısı geçerli ya da boş']
  ];
}
function side() {
  const has = d.img || !d.isNew;
  $('mini').style.background = d.color;
  $('mini').innerHTML = `<b>${X.esc(d[L].city || 'Şehir')}</b><span>${X.esc(d[L].country || 'Ülke')}${d.date ? ', ' + X.month(d.date) : ''}</span>${has ? `<img src="${X.src(d, 1080)}" alt="">` : '<i>Fotoğraf seçince burada görünür</i>'}<p>${X.esc(d[L].title || 'Başlık')}</p>`;
  $('checks').innerHTML = checks().map(([ok, x]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${x}</li>`).join('');
}
function instaMsg() {
  const m = $('insta-msg'), u = d.insta.trim();
  m.className = !u ? '' : instaOk(u) ? 'good' : 'bad';
  m.textContent = !u ? '' : instaOk(u) ? 'Bağlantı doğru. Şehir sayfasında “Bu fotoğrafı Instagram’da gör” olarak çıkacak.' : 'Bu bir gönderi bağlantısı değil. instagram.com/p/ ya da instagram.com/reel/ ile başlayan bağlantıyı yapıştır.';
}

/* ---------- harita: world.json Natural Earth izdüşümüyle çizildi, tıklanan noktayı enlem ve boylama çevir ---------- */
function toLL([px, py]) {
  const k = 174.35, x = (px - 500) / k, y = (252 - py) / k; let f = y;
  for (let i = 0; i < 20; i++) { const a = f * f, b = a * a; f -= (f * (1.007226 + a * (.015085 + b * (-.044475 + .028874 * a - .005916 * b))) - y) / (1.007226 + a * (.015085 * 3 + b * (-.044475 * 7 + .028874 * 9 * a - .005916 * 11 * b))); }
  const a = f * f, b = a * a, deg = 180 / Math.PI;
  return [f * deg, x / (.8707 + a * (-.131979 + a * (-.013791 + b * (.003971 * a - .001529 * b)))) * deg].map(v => +v.toFixed(2));
}
// aynı noktanın ayrıntılı haritadaki (map.json) yeri
function onMap([lat, lon]) {
  const D = Math.PI / 180, n = .7344136907, r = 1.81800449903 / Math.tan(Math.PI / 4 + Math.max(lat, -80) * D / 2) ** n, g = n * (((lon - 13 + 540) % 360) - 180) * D;
  return [480.2304 + 1352.51552 * r * Math.sin(g), 1690.38323 - 1352.51552 * (1.81800449903 - r * Math.cos(g))].map(v => +v.toFixed(1));
}
function world() {
  const w = X.world(), m = $('adm-map');
  if (!m || !w || !d) return;
  const pin = () => { $('pin').setAttribute('visibility', d.wxy ? 'visible' : 'hidden'); if (d.wxy) { $('pin').setAttribute('cx', d.wxy[0]); $('pin').setAttribute('cy', d.wxy[1]); } $('ll').textContent = d.ll ? `Enlem ${d.ll[0]}, boylam ${d.ll[1]}` : 'Henüz seçilmedi.'; };
  m.innerHTML = `<svg viewBox="0 0 1000 504" role="img" aria-label="Dünya haritası, şehrin yerini seç">${w.map(([, p]) => `<path d="${p}"/>`).join('')}<circle id="pin" r="8"/></svg>`;
  m.firstChild.addEventListener('click', e => { const r = m.firstChild.getBoundingClientRect(); d.wxy = [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 504].map(v => +v.toFixed(1)); d.ll = toLL(d.wxy); d.xy = onMap(d.ll); dirty = true; pin(); side(); });
  pin();
}

/* ---------- fotoğraf: tarayıcıda 1500 piksele küçült, sayfa rengini fotoğraftan al ---------- */
async function shrink(file) {
  if (!file) throw 'Dosya seçilmedi.';
  if (!/^image\//.test(file.type)) throw 'Bu dosya bir fotoğraf değil. JPG, PNG ya da WebP seç.';
  if (file.size > 12 * 1024 * 1024) throw 'Fotoğraf 12 MB’tan büyük. Daha küçük bir dosya seç.';
  const bmp = await createImageBitmap(file, { imageOrientation:'from-image' }).catch(() => { throw 'Fotoğraf açılamadı. HEIC ise önce JPG olarak kaydet.'; });
  const k = Math.min(1, 1500 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const small = document.createElement('canvas'); small.width = Math.min(480, c.width); small.height = Math.round(c.height * small.width / c.width);
  small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
  const [big, little] = await Promise.all([[c, .84], [small, .8]].map(([x, q]) => new Promise(r => x.toBlob(r, 'image/webp', q)).then(b => b?.type === 'image/webp' ? b : new Promise(r => x.toBlob(r, 'image/jpeg', q))))); // Safari WebP yazamaz
  const url = URL.createObjectURL(big); fresh.set(url, { big, small:little });
  return { url, kb:Math.round(big.size / 1024), size:`${c.width} x ${c.height}`, color:ground(c), tall:c.height >= c.width };
}
function ground(c) {
  const s = document.createElement('canvas'); s.width = s.height = 24;
  const x = s.getContext('2d'); x.drawImage(c, 0, 0, 24, 24);
  const a = x.getImageData(0, 0, 24, 24).data, bins = Array.from({ length:12 }, () => [0, 0, 0]);
  for (let i = 0; i < a.length; i += 4) {
    const [r, g, b] = [a[i], a[i + 1], a[i + 2]].map(v => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), n = hi - lo;
    if (n < .06) continue;
    const h = (hi === r ? (g - b) / n + 6 : hi === g ? (b - r) / n + 2 : (r - g) / n + 4) % 6 * 60, q = bins[Math.floor(h / 30) % 12];
    q[0] += n; q[1] += h * n; q[2] += n / hi * n;
  }
  const q = bins.sort((p, r) => r[0] - p[0])[0];
  if (q[0] < 2) return '#3b4852';
  const h = q[1] / q[0], sat = Math.min(.6, Math.max(.25, q[2] / q[0])), l = .26, f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - sat * l * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
async function cover(file) {
  const m = $('photo-msg'); m.className = ''; m.textContent = 'Fotoğraf hazırlanıyor…';
  try {
    const r = await shrink(file);
    d.img = r.url; delete d.imgSmall; d.color = r.color; dirty = true;
    $('drop-img').src = r.url; $('drop-img').hidden = false; $('drop').querySelector('b').textContent = 'Fotoğrafı değiştir';
    m.className = 'good'; m.textContent = `Fotoğraf eklendi: ${r.size}, ${r.kb} KB. Sayfanın rengi fotoğraftan alındı.${r.tall ? '' : ' Yatay olduğu için kenarları kırpılacak.'}`;
    side();
  } catch (e) { m.className = 'bad'; m.textContent = typeof e === 'string' ? e : 'Fotoğraf eklenemedi. Başka bir dosya dene.'; }
}
async function more(files) {
  const bad = [];
  for (const f of [...files].slice(0, 6 - d.more.length)) try { d.more.push((await shrink(f)).url); dirty = true; } catch (e) { bad.push(`${f.name}: ${typeof e === 'string' ? e : 'eklenemedi'}`); }
  redraw(); $('photo-msg').className = bad.length ? 'bad' : 'good'; $('photo-msg').textContent = bad.join(' ') || 'Fotoğraflar eklendi.';
}

function redraw() {
  const opened = [...box.querySelectorAll('details')].map(x => x.open), y = scrollY;
  edit(); box.querySelectorAll('details').forEach((x, i) => { x.open = !!opened[i]; }); scrollTo({ top:y, behavior:'instant' });
}
const asData = blob => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function upload(url, small) {
  const f = fresh.get(url); if (!f) return url;
  const k = small ? 'smallUrl' : 'bigUrl';
  return f[k] ||= (await api('media', 'POST', { data:await asData(small ? f.small : f.big) })).url;
}
async function save(hidden) {
  const m = $('save-msg'), miss = checks().filter(c => !c[0]), say = (cls, x) => { m.className = cls; m.innerHTML = x; };
  if (busy) return;
  if (!d.tr.city.trim()) { say('bad', 'Önce şehir adını yaz.'); $('f-tr-city').focus(); return; }
  if (!hidden && miss.length) { say('bad', `Yayına almadan önce ${miss.length} eksik var. Yukarıdaki listeye bak ya da taslak olarak kaydet.`); return; }
  if (d.insta && !instaOk(d.insta.trim())) { say('bad', 'Instagram bağlantısını düzelt ya da boş bırak.'); return; }
  if (d.insta) d.insta = cleanInsta(d.insta.trim());
  busy = true; say('', 'Kaydediliyor…'); box.querySelectorAll('[data-save],[data-del]').forEach(b => { b.disabled = true; });
  try {
    const cover = d.img;
    if (fresh.has(cover)) { d.imgSmall = await upload(cover, true); d.img = await upload(cover); }
    for (let i = 0; i < d.more.length; i++) d.more[i] = await upload(d.more[i]);
    const p = await api(d.unsaved ? 'places' : `places/${d.slug}`, d.unsaved ? 'POST' : 'PUT', { ...d, hidden });
    all = [p, ...all.filter(x => x.slug !== p.slug)].sort((a, b) => b.date.localeCompare(a.date)); remember(p);
    busy = false; dirty = false; open(p.slug);
    $('save-msg').className = 'good'; $('save-msg').innerHTML = `${hidden ? 'Taslak kaydedildi, ziyaretçiler görmüyor.' : 'Yayınlandı. Ziyaretçiler birkaç saniye içinde görür.'} <a href="${X.url(p)}">Sayfayı gör</a>`;
  } catch (e) { say('bad', X.esc(e.message || 'Kaydedilemedi. Tekrar dene.')); }
  busy = false; box.querySelectorAll('[data-save],[data-del]').forEach(b => { b.disabled = false; });
}
function ask(text, stay, go, done) {
  const b = $('adm-body'); b.querySelector('.ask')?.remove();
  b.insertAdjacentHTML('afterbegin', `<div class="ask" role="alert"><b>${text}</b><button type="button" id="ask-stay">${stay}</button><button type="button" id="ask-drop">${go}</button></div>`);
  $('ask-stay').onclick = () => b.querySelector('.ask').remove();
  $('ask-drop').onclick = done;
  scrollTo({ top:0, behavior:'instant' }); $('ask-stay').focus();
}
function leave(go) {
  const out = () => { dirty = false; d = null; go(); };
  dirty ? ask('Kaydetmediğin değişiklikler var.', 'Düzenlemeye dön', 'Kaydetmeden çık', out) : out();
}
// kısa işler: hata olursa listenin üstünde yazar
const act = (work, then) => work().then(then).catch(e => { const m = $('list-msg') || $('save-msg'); m.className = 'say bad'; m.textContent = e.message; });
const removeCity = () => ask(`${X.esc(d.tr.city)} tamamen silinsin mi? Yalnızca gizlemek istersen taslak yap.`, 'Vazgeç', 'Evet, sil', () => act(() => api(`places/${d.slug}`, 'DELETE'), () => { all = all.filter(x => x.slug !== d.slug); delete X.drafts[d.slug]; d = null; dirty = false; show('list'); $('list-msg').textContent = 'Şehir silindi.'; }));
function click(e) {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset;
  if (a.go) { const go = () => a.go === 'new' ? open() : show(a.go); d ? leave(go) : go(); }
  else if (a.edit) open(a.edit);
  else if (a.del) removeCity();
  else if (a.out) { const go = () => act(() => api('logout', 'POST'), () => { inside = false; login(); }); d ? leave(go) : go(); }
  else if (a.delmail) act(() => api(`messages/${a.delmail}`, 'DELETE'), () => { mail = mail.filter(m => m.id !== a.delmail); show('mail'); });
  else if (a.read) { const m = mail.find(x => x.id === a.read); act(() => api(`messages/${m.id}`, 'PATCH', { read:!m.read }), () => { m.read = !m.read; show('mail'); }); }
  else if (a.l) { L = a.l; redraw(); }
  else if (a.save) save(a.save === '1');
  else if (a.addrow) { get(a.addrow).push(a.addrow === 'sources' ? ['', '', ''] : ['', '']); dirty = true; redraw(); }
  else if (a.rm) { const k = a.rm.split('.'), i = +k.pop(); get(k.join('.')).splice(i, 1); dirty = true; redraw(); }
  else if (a.rmphoto) { d.more.splice(+a.rmphoto, 1); dirty = true; redraw(); }
  else if (a.cover) { const i = +a.cover, old = d.img, now = d.more[i]; if (old) d.more[i] = old; else d.more.splice(i, 1); d.img = now; delete d.imgSmall; dirty = true; const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 24; c.getContext('2d').drawImage(im, 0, 0, 24, 24); d.color = ground(c); side(); }; im.src = now; redraw(); }
}
function input(e) {
  if (e.target.id === 'adm-q') { query = e.target.value; const s = e.target.selectionStart; list(); $('adm-q').focus(); try { $('adm-q').setSelectionRange(s, s); } catch {} return; }
  const f = e.target.dataset.f; if (!f) return;
  set(f, e.target.value); dirty = true; if (f === 'insta') instaMsg(); side();
}
function change(e) {
  if (e.target.id === 'f-photo') { if (e.target.files[0]) cover(e.target.files[0]); }
  else if (e.target.id === 'f-more') more(e.target.files);
}
return { init, draw, world };
})();
