# Tripora

Japon esintili global gezi günlüğü: ziyaretçi sayfası, Türkçe/İngilizce dil seçimi, yönetici girişi ve sunucuda saklanan yolculuk kayıtları.

## Çalıştırma

Windows'ta `Baslat.bat` dosyasına çift tıklayın. Siyah sunucu penceresi açık kalsın; site tarayıcıda kendiliğinden açılır. Siteyi kapatmak için sunucu penceresini kapatın. İlk çalıştırmada örnek gezi kayıtları `data/entries.json` dosyasına yazılır; yüklenen fotoğraflar `data/uploads` klasöründe tutulur.

Elle çalıştırmak isterseniz bilgisayarda Node.js kurulu olmalı. Bu klasörde terminal açıp `npm start` çalıştırın, sonra `http://localhost:4173` adresini açın.

## Türkçe ve İngilizce hikâyeler

Ziyaretçiler sayfanın üst kısmındaki `TR / EN` düğmesiyle dili değiştirebilir. Bir gezi notu eklerken Türkçe metinlerin yanında isteğe bağlı İngilizce başlık, kısa tanıtım ve hikâye alanları da bulunur. İngilizce alanları boş bırakırsanız İngilizce sayfada Türkçe metin gösterilir.

## Yönetici girişi

- Kullanıcı adı: `admin`
- İlk açılış şifresi: `gezi2026`

Yayına almadan önce sunucuda `ADMIN_USERNAME` ve `ADMIN_PASSWORD` ortam değişkenlerini kendi bilgilerinizle değiştirin. HTTPS arkasında çalıştırırken güvenli çerez için `COOKIE_SECURE=1` ayarlayın.

## İletişim mesajları

Ziyaretçiler ana sayfadaki İletişim bölümünden ad, e-posta adresi ve mesaj gönderebilir. Mesajlar `data/messages.json` dosyasına kaydedilir ve yönetim panelindeki **Gelen mesajlar** bölümünde görünür. Bu form e-posta bildirimi göndermez; yeni mesajlar için yönetim panelini kontrol edin.

## Netlify ile ücretsiz yayınlama

Proje Netlify için de hazırlandı. Netlify Functions, site API'sini çalıştırır; Netlify Blobs gezi notlarını, yeni yüklenen fotoğrafları ve ziyaretçi mesajlarını kalıcı olarak saklar. İlk Netlify derlemesi mevcut `data/entries.json` içeriğini ve fotoğrafları siteye taşır. Sonraki yönetim paneli değişiklikleri Blobs'ta kalır.

1. Proje klasörünü GitHub'da **özel (private)** bir depoya yükleyin.
2. Netlify'a giriş yapıp **Add new project → Import an existing project** seçin ve GitHub deposunu bağlayın.
3. Yayına almadan önce Netlify proje ayarlarında `ADMIN_USERNAME` ve `ADMIN_PASSWORD` ortam değişkenlerini kendiniz belirleyin.
4. **Deploy** düğmesine basın. Netlify ayarları `netlify.toml` dosyasından alır.

Ücretsiz planın aylık kullanım sınırı vardır. Sınır aşılırsa site sonraki dönem başlayana kadar duraklayabilir. Ödeme bilgisi eklemeden veya ücretli plana geçmeden ücretsiz kullanabilirsiniz. Fotoğraflar gezi günlüğünüzde herkese açık görüneceği için yalnızca paylaşmak istediğiniz görselleri yükleyin.

`render.yaml` eski Render seçeneği için duruyor; Netlify ile yayınlarken gerekmez.
