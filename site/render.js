// Şehir sayfalarının HTML'i. Hem tarayıcıda (app.js) hem sunucuda (netlify/functions/pages.mjs) aynı kod çalışır.
globalThis.TRIPIVA = (() => {
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T = {
  tr: { shortTitle:g=>`${g} gezi rehberi: bir günde | Tripiva`, homeTitle:'Tripiva | Gezi fotoğrafları ve şehir rehberleri', homeText:'Gezdiğim şehirlerden kendi çektiğim fotoğraflar, kısa notlar ve üç günlük planlarla ayrıntılı şehir rehberleri.', placeTitle:g=>`${g} gezi rehberi: üç günlük plan | Tripiva`, skip:'İçeriğe geç', navLabel:'Ana menü', navJourneys:'Şehirler', navMap:'Harita', navGuides:'Rehberler', navAbout:'Hakkında', navContact:'İletişim', menu:'Menü',
    h1:'Dünyadan hikâyeler', intro:(c,k)=>`${c} yer, ${k} ülke. Kendi çektiğim fotoğraflar, kısa notlar ve ayrıntılı şehir rehberleri.`,
    stripLabel:'Şehir fotoğrafları, yeniden eskiye', stripHint:'Bir şeride dokun, şehir açılsın.', prev:'Önceki şehir', next:'Sonraki şehir', open:c=>`${c} sayfasını aç`,
    mapTitle:'Gezdiğim yerler', mapIntro:'Bir şehre dokunup sayfasını aç ya da bir ülkeye dokunup fotoğrafları süz.', mapLabel:'Gezilen ülke ve şehirlerin haritası', mapFail:'Harita yüklenemedi. Ülkeyi aşağıdaki listeden seçebilirsin.',
    journeysTitle:'Şehirler', filterLabel:'Kıtaya göre süz', search:'Şehir ya da ülke ara', all:'Tümü', found:n=>`${n} şehir`, clear:'Süzgeci kaldır', empty:'Bu aramaya uyan şehir yok. Başka bir ad dene ya da süzgeci kaldır.',
    flightTitle:'Rotam', flightIntro:'İlk fotoğraftan sonuncusuna, sırayla. Dünyayı sürükleyip çevirebilirsin.', play:'Oynat', pause:'Durdur', overview:'Tüm dünya', closer:'Rotaya dön', zoomIn:'Yakınlaştır', zoomOut:'Uzaklaştır', instaText:'Yeni yolculukların fotoğrafları için beni Instagram’da takip et.', instaGo:'Instagram’da takip et', instaQr:'Telefonunla okut', instaPlace:'Bu yolculuğun devamı için Instagram: @ensdgms', range:'Yolculukta bir durak seç', countryPick:'Ülkeye göre süz', anyCountry:'Tüm ülkeler', motionOn:'Animasyonları aç', motionOff:'Animasyonları durdur', credits:'Açık kaynaklar',
    planTitle:'Üç günün var. Nereye?', day:n=>`${n}. gün`, planLink:c=>`${c} rehberinin tamamı`,
    aboutTitle:'Fotoğraflar benim, rehberler araştırma', about1:'Tripiva kişisel gezi notlarını ve araştırmaya dayalı şehir rehberlerini bir araya getiriyor. Notlar gerçek yolculuklardan kalan yerleri ve anları saklıyor. Rehberler ise plan yapmaya başlamak için.', about2:'Açılış saatleri, biletler ve ulaşım değişebilir; yola çıkmadan önce resmî kaynaklardan doğrula. Tripiva bağımsız bir kişisel projedir. İleride sponsorlu içerik olursa açıkça işaretlenir.',
    contactTitle:'Bir sorun mu var? Yaz bana.', contactIntro:'Yolculuklarla ilgili merak ettiklerini bu formdan gönderebilirsin.', fName:'Adın', fEmail:'E-posta adresin', fMessage:'Mesajın', fNote:'Mesajın ve e-posta adresin, yanıt verebilmem için saklanır.', fSend:'Mesajı gönder', fSending:'Gönderiliyor…', fSent:'Mesajın bana ulaştı. Teşekkürler.', fFail:'Mesaj gönderilemedi. Biraz sonra tekrar dene.',
    privacy:'Gizlilik', foot:'Dünya dolusu hikâye, yolculuk yolculuk.', back:'Tüm şehirler', guide:c=>`${c} rehberi`, know:'Gitmeden önce bil', three:'Üç gün, sırayla', one:'Bir günde', near:{ rome:'Meydan, bazilika, kubbe ve müzeler için bir günlük kısa rehber.', 'vatican-city':'Vatikan Roma’nın içinde. Kalan günlerin ve akşam yemeğin için Roma rehberine geç.' }, parts:['Sabah','Öğleden sonra','Akşam'], stops:'Görmeye değer', eat:'Ne yenir', half:'Yarım günün varsa', sources:'Kaynaklar', onMap:'Haritada aç', jump:'Sayfada atla', how:'Nasıl hazırlanıyor?', gallery:'Bu yolculuktan', instaPost:'Bu fotoğrafı Instagram’da gör', guideFail:'Rehber yüklenemedi. Sayfayı yenileyip tekrar dene.', draft:'Taslak. Bu sayfayı yalnızca sen görüyorsun.', missing:'Bu sayfa bulunamadı', missingText:'Adres değişmiş ya da şehir yayından kalkmış olabilir. Tüm şehirlere ana sayfadan ulaşabilirsin.', terms:'Kullanım koşulları', editorial:'Rehberler nasıl hazırlanıyor', admin:'Yönetim', research:'Bu rehber araştırmaya dayanır, kişisel deneyim iddiası taşımaz.', updated:'Son güncelleme', more:'Sıradaki şehirler', other:'EN', otherLabel:'Switch to English', fail:'Şehirler yüklenemedi. Sayfayı yenileyip tekrar dene.' },
  en: { shortTitle:g=>`${g} travel guide: one day | Tripiva`, homeTitle:'Tripiva | Travel photos and city guides', homeText:'My own travel photos, short notes and detailed city guides with three-day plans.', placeTitle:g=>`${g} travel guide: a three-day plan | Tripiva`, skip:'Skip to content', navLabel:'Main menu', navJourneys:'Cities', navMap:'Map', navGuides:'Guides', navAbout:'About', navContact:'Contact', menu:'Menu',
    h1:'Stories from afar', intro:(c,k)=>`${c} places, ${k} countries. My own photos, short notes and detailed city guides.`,
    stripLabel:'City photos, newest first', stripHint:'Tap a slice to open the city.', prev:'Previous city', next:'Next city', open:c=>`Open the ${c} page`,
    mapTitle:'Places I have been', mapIntro:'Tap a city to open its page, or tap a country to filter the photos.', mapLabel:'Map of visited countries and cities', mapFail:'The map could not load. Pick a country from the list.',
    journeysTitle:'Cities', filterLabel:'Filter by continent', search:'Search a city or country', all:'All', found:n=>`${n} ${n===1?'city':'cities'}`, clear:'Clear filter', empty:'No city matches this search. Try another name or clear the filter.',
    flightTitle:'My route', flightIntro:'From the first photo to the latest, in order. Drag the globe to turn it.', play:'Play', pause:'Pause', overview:'Whole world', closer:'Back to the route', zoomIn:'Zoom in', zoomOut:'Zoom out', instaText:'Follow me on Instagram for photos from new journeys.', instaGo:'Follow on Instagram', instaQr:'Scan with your phone', instaPlace:'More from my travels on Instagram: @ensdgms', range:'Pick a stop on the route', countryPick:'Filter by country', anyCountry:'All countries', motionOn:'Turn animations on', motionOff:'Stop animations', credits:'Open-source credits',
    planTitle:'You have three days. Where to?', day:n=>`Day ${n}`, planLink:c=>`Full ${c} guide`,
    aboutTitle:'My photos, researched guides', about1:'Tripiva brings together personal travel notes and researched city guides. The notes keep places and moments from real journeys. The guides are a starting point for planning.', about2:'Opening hours, tickets and transport can change, so confirm them with official sources before you travel. Tripiva is an independent personal project. Any future sponsored content will be clearly marked.',
    contactTitle:'Have a question? Write to me.', contactIntro:'Use this form to ask me anything about the journeys.', fName:'Your name', fEmail:'Your email address', fMessage:'Your message', fNote:'Your message and email address are stored so I can reply.', fSend:'Send message', fSending:'Sending…', fSent:'Your message reached me. Thank you.', fFail:'The message could not be sent. Please try again in a little while.',
    privacy:'Privacy', foot:'A world of stories, one journey at a time.', back:'All cities', guide:c=>`${c} guide`, know:'Know before you go', three:'Three days, in order', one:'In one day', near:{ rome:'A short one-day guide to the square, the basilica, the dome and the museums.', 'vatican-city':'The Vatican lies inside Rome. For your other days and for dinner, continue with the Rome guide.' }, parts:['Morning','Afternoon','Evening'], stops:'Worth seeing', eat:'What to eat', half:'With half a day', sources:'Sources', onMap:'Open in maps', jump:'Jump to', how:'How is it made?', gallery:'From this journey', instaPost:'See this photo on Instagram', guideFail:'The guide could not load. Refresh the page to try again.', draft:'Draft. Only you can see this page.', missing:'Page not found', missingText:'The address may have changed or the city may be offline. You can reach every city from the home page.', terms:'Terms of use', editorial:'How the guides are made', admin:'Admin', research:'This guide is based on research and does not claim first-hand experience.', updated:'Last updated', more:'Next cities', other:'TR', otherLabel:'Türkçeye geç', fail:'The cities could not load. Refresh the page to try again.' }
};
const REGION = { Avrupa:'Europe', Asya:'Asia', Afrika:'Africa', Amerika:'Americas', Okyanusya:'Oceania' };

const PAGE = /^\/(about|contact|privacy|terms|editorial)(?:\.html)?$/;
// Every address is English unless ?lang=tr is present.
function href(path, lang) {
  const [, p, hash] = path.match(/^([^?#]*)[^#]*(#.*)?$/);
  return p + (lang === 'en' ? '' : `?lang=${lang}`) + (hash || '');
}
const url = (p, lang) => href(`/journeys/${p.slug}`, lang);
const localize = (html, lang) => html.replace(/href="(\/(?:#[\w-]*|(?:about|contact|privacy|terms|editorial)\.html|journeys\/[\w-]+)?)(?:\?lang=\w+)?(#[\w-]*)?"/g, (_, p, hash = '') => `href="${href(p + hash, lang)}"`);

const src = (p, w = 480) => p.img ? (w > 480 ? p.img : p.imgSmall || p.img) : p.isNew ? NOPIC : `/photos/${p.slug}-${w}.webp`;
const NOPIC = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 3 4%22%3E%3Cpath fill=%22%238a949c%22 d=%22M0 0h3v4H0z%22/%3E%3C/svg%3E';
// Accent- and dotted-i-insensitive, so "istanbul", "Istanbul" and "İSTANBUL" all match.
const fold = s => s.replace(/[İIı]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mapUrl = (p, name) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${p.en.city || p.tr.city}`)}`;
const out = (href, text, cls = '') => /^https:\/\//.test(href) ? `<a${cls && ` class="${cls}"`} href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : '';
const PROFILE = 'https://www.instagram.com/ensdgms/';

// A city can also be published with only its photo and note; then it has no guide.
const planned = p => (p.tr.days || []).filter(d => d[0]).length;
const guided = p => planned(p) > 0;
const full = p => planned(p) >= 3; // small places have a one-day guide and stay out of the three-day picker
// guides that belong together point to each other
const NEAR = { rome:'vatican-city', 'vatican-city':'rome' };

// Everything here depends on the language: TRIPIVA.view('tr').card(place)
function view(lang) {
const t = k => T[lang][k];
const loc = p => p[lang];
const gname = p => loc(p).guide || loc(p).city;
const link = path => esc(href(path, lang));
const monthName = new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { month:'long', year:'numeric' });
const month = d => monthName.format(new Date(+d.slice(0, 4), +d.slice(5) - 1, 15));
const days = p => !full(p) ? loc(p).days[0].slice(1).map((x, k) => x ? `<li><h3>${esc(t('parts')[k])}</h3><p>${esc(x)}</p></li>` : '').join('') : loc(p).days.map(([h, ...b], i) => `<li><b>${esc(t('day')(i + 1))}</b><h3>${esc(h)}</h3><dl>${b.map((x, k) => x ? `<dt>${esc(t('parts')[k])}</dt><dd>${esc(x)}</dd>` : '').join('')}</dl></li>`).join('');
function guideBody(p, g, places = []) {
  const near = places.find(x => x.slug === NEAR[p.slug] && guided(x)), plan = full(p) ? 'three' : 'one';
  const updated = new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { dateStyle:'long', timeZone:'UTC' }).format(new Date(p.updated + 'T00:00:00Z'));
  const pairs = (list, f) => list.filter(x => x[0]).map(f).join('');
  const jumps = [['g-days', plan], ['g-stops', 'stops'], ['g-eat', 'eat'], ['g-know', 'know'], ['g-src', 'sources']];
  return `<section class="wrap guide"><div class="guide-main"><h2>${esc(t('guide')(gname(p)))}</h2><p class="lead">${esc(g.lead)}</p>${g.intro.map(x => `<p class="read">${esc(x)}</p>`).join('')}
  <p class="half"><b>${esc(t('half'))}</b> ${esc(g.half.replace(/^(Yarım günün varsa|With half a day,?)\s*/, '').replace(/^./, c => c.toLocaleUpperCase(lang)))}</p></div>
  <aside><dl>${pairs(g.facts, ([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`)}</dl><div class="jumps" role="group" aria-label="${esc(t('jump'))}">${jumps.map(([i, k]) => `<button type="button" data-jump="${i}">${esc(t(k))}</button>`).join('')}</div></aside></section>
  <section class="plan inpage" id="g-days"><div class="wrap"><h2>${esc(t(plan))}</h2><ol class="days">${days(p)}</ol></div></section>
  <section class="wrap" id="g-stops"><h2>${esc(t('stops'))}</h2><ul class="stops">${pairs(g.stops, ([h, b]) => `<li><h3>${esc(h)}</h3><p>${esc(b)}</p>${out(mapUrl(p, h), t('onMap'), 'maplink')}</li>`)}</ul></section>
  ${near ? `<section class="wrap near"><a href="${esc(url(near, lang))}"><img src="${src(near)}" alt="" width="480" height="640" loading="lazy" decoding="async"><span><b>${esc(t('guide')(gname(near)))}</b>${esc(t('near')[p.slug])}</span></a></section>` : ''}
  ${g.extra[0] ? `<section class="extra"><div class="wrap"><h2>${esc(g.extra[0])}</h2><p>${esc(g.extra[1])}</p></div></section>` : ''}
  <section class="wrap duo"><div id="g-eat"><h2>${esc(t('eat'))}</h2><dl>${pairs(g.eat, ([h, b]) => `<dt>${esc(h)}</dt><dd>${esc(b)}</dd>`)}</dl></div><div id="g-know"><h2>${esc(t('know'))}</h2><dl>${pairs(g.know, ([h, b]) => `<dt>${esc(h)}</dt><dd>${esc(b)}</dd>`)}</dl></div></section>
  <section class="wrap sources" id="g-src"><h2>${esc(t('sources'))}</h2><ul>${p.sources.map(s => out(s[2], (lang === 'tr' ? s[0] : s[1]) || s[2])).filter(Boolean).map(a => `<li>${a}</li>`).join('')}</ul><p class="small">${esc(t('research'))} <a href="${link('/editorial.html')}">${esc(t('how'))}</a> ${esc(t('updated'))}: ${esc(updated)}.</p></section>`;
}
// the browser picks the photo that is sharp enough for its screen
const set = (p, sizes) => p.img || p.isNew ? '' : ` srcset="${[480, 720, 1080].map(w => `${src(p, w)} ${w}w`).join(', ')}" sizes="${sizes}"`;
const card = (p, big, wide) => `<a class="card" href="${esc(url(p, lang))}"><span class="ph" data-s="${p.slug}"><img src="${src(p, big === true ? 1080 : 480)}"${set(p, big === true ? '(max-width:700px) 100vw, 510px' : wide === true ? '(max-width:700px) 100vw, 250px' : '(max-width:700px) 50vw, 250px')} alt="" loading="lazy" decoding="async" width="480" height="640"></span><span class="city">${esc(loc(p).city)}</span><small>${esc(loc(p).title)}</small></a>`;
const cards = list => list.map((p, i) => card(p, !i, i === list.length - 1 && i % 2 === 1)).join('');
const intro = places => t('intro')(places.length, new Set(places.map(p => p.en.country)).size);

// `g` is the guide text; without it (still loading) only the short introduction is shown.
function placePage(p, places, g) {
  const l = loc(p), i = Math.max(0, places.findIndex(x => x.slug === p.slug)), next = [1, 2, 3, 4].map(n => places[(i + n) % places.length]).filter((x, n, a) => x && x.slug !== p.slug && a.indexOf(x) === n);
  return `<article data-place="${esc(p.slug)}-${lang}">
  <div class="place-top"><div class="wrap"><div>${p.hidden ? `<p class="draft">${esc(t('draft'))} <a href="/admin">${esc(t('admin'))}</a></p>` : `<a class="back" href="${link('/#journeys')}">${esc(t('back'))}</a>`}<h1 tabindex="-1">${esc(l.city)}</h1><p>${esc(l.country)}, ${month(p.date)}</p><h2>${esc(l.title)}</h2><p class="story">${esc(l.story)}</p><p>${out(p.insta || PROFILE, t(p.insta ? 'instaPost' : 'instaPlace'), 'back')}</p></div><div class="ph" id="shot"><img src="${esc(src(p, 1080))}" alt="${esc((lang === 'tr' && p.alt) || l.line || l.city)}" width="1080" height="1440" fetchpriority="high"></div></div></div>
  ${p.more?.length ? `<section class="wrap gallery"><h2>${esc(t('gallery'))}</h2><div>${p.more.map(m => `<img src="${esc(m)}" alt="${esc(l.city)}" loading="lazy">`).join('')}</div></section>` : ''}
  ${!guided(p) ? '' : `<div id="guide-body">${g ? guideBody(p, g[lang], places) : `<section class="wrap guide"><div class="guide-main"><h2>${esc(t('guide')(gname(p)))}</h2><p class="lead">${esc(l.lead || '')}</p></div></section>`}</div>`}
  ${next.length ? `<section class="wrap more"><h2>${esc(t('more'))}</h2><div class="grid">${next.map(x => card(x)).join('')}</div></section>` : ''}</article>`;
}
const textPage = (title, html) => `<article class="wrap legal"><a class="back" href="${link('/')}">tripiva</a><h1 tabindex="-1">${esc(title)}</h1>${localize(html, lang)}</article>`;
// The contact page has its own form, because the one on the home page is not part of the page then.
const contactForm = () => `<form class="contact-form" id="contact-page-form">
<label class="sr" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
<label for="p-name">${esc(t('fName'))}</label><input id="p-name" name="name" maxlength="80" autocomplete="name" required>
<label for="p-email">${esc(t('fEmail'))}</label><input id="p-email" name="email" type="email" maxlength="254" autocomplete="email" required>
<label for="p-message">${esc(t('fMessage'))}</label><textarea id="p-message" name="message" maxlength="2000" rows="5" required></textarea>
<p class="small">${esc(t('fNote'))} <a href="${link('/privacy.html')}">${esc(t('privacy'))}</a></p>
<button class="btn" type="submit">${esc(t('fSend'))}</button><p role="status"></p></form>`;
const pageOf = (pages, key) => { const [name, html] = pages[key][lang]; return textPage(name, html.replace('<!--form-->', contactForm)); };
const missing = () => textPage(t('missing'), `<p class="lead">${esc(t('missingText'))}</p>`);
const title = (kind, x) => kind === 'place' ? (guided(x) ? t(full(x) ? 'placeTitle' : 'shortTitle')(gname(x)) : `${loc(x).city}, ${loc(x).country} | Tripiva`) : kind === 'text' ? `${x} | Tripiva` : t('homeTitle');
return { t, loc, gname, month, days, guideBody, card, cards, intro, placePage, textPage, pageOf, missing, title };
}
return { T, REGION, PAGE, guided, full, esc, fold, src, href, url, localize, view };
})();
