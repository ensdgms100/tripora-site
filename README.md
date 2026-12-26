# Tripiva

Gezi fotoğrafları, kısa notlar ve ayrıntılı şehir rehberleri. Türkçe ve İngilizce. Adres: https://tripiva.online

## Bilgisayarda denemek

Node.js 22 veya üstü gerekir. Bu klasörde önce `npm install`, sonra `npm start` çalıştır ve http://localhost:4175 adresini aç. Bu önizleme bellekte çalışır, canlı siteye hiçbir şey yazmaz. Yönetim panelini de denemek istersen `ADMIN_USERNAME` ve `ADMIN_PASSWORD` ortam değişkenlerini kendi seçtiğin deneme değerleriyle ver.

## Klasörler

- `site/`: tasarım, animasyonlar, harita ve kapak fotoğrafları.
- `data/places.json` ve `data/guides/`: 27 şehrin ilk içeriği.
- `data/entries.json`: eski sitenin ilk içeriği. Taşıma sırasında sonradan yapılan düzenlemeleri tanımak için durur.
- `netlify/functions/pages.mjs`: sayfaları hazır hâlde gönderir (şehirler, gizlilik, site haritası).
- `netlify/functions/api.mjs`: şehirler, fotoğraf yükleme, mesajlar ve giriş.

## Yönetim

Panel `/admin` adresinde. Kullanıcı adı ve şifre Netlify proje ayarlarındaki `ADMIN_USERNAME` ve `ADMIN_PASSWORD` değerlerinden gelir ve bir sonraki yayında geçerli olur. Şifreyi bu depoya yazma. Panelden kaydedilenler Netlify Blobs'ta kalır, yeni yayınlar onları değiştirmez.

## Eski siteye dönmek

Eski site `eski-tripiva` dalında duruyor. Yeni site eski kayıtları (`entries/*`) değiştirmez, şehirleri ayrı yerde (`places/*`) tutar. Geri dönmek için Netlify'da Deploys sayfasından eski yayını aç ve "Publish deploy" düğmesine bas.
