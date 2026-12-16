# Zelvo — Tasarım ve Aşama Planı

Bu belge Zelvo'nun mimarisini ve istenen **her maddenin** hangi aşamada yapılacağını gösterir.
Her aşamanın sonunda çalışan, test edilmiş ve kurulabilir bir sürüm (GitHub Release) çıkar.

## 1. Tasarım ilkeleri

- **Teknoloji:** Electron (güncel kararlı sürüm, şu an 45.x) + TypeScript, esbuild ile paketleme, electron-builder ile kurulum.
- **Güvenlik önce:** `app.enableSandbox()`, her pencere ve sekmede `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`.
  Sitelere Node erişimi yok. Zelvo'nun kendi sayfaları (`zelvo://`) ayrı bir köprü kullanır; ana süreç her çağrıda gönderen
  çerçevenin adresini doğrular. Siteler `zelvo://` sayfalarına geçemez, `<webview>` eklenemez, yeni pencere açılamaz (sekme olarak açılır).
- **Ücretsiz ve sınırsız:** Ücretli/kotalı API veya API anahtarı yok. Güncelleme herkese açık GitHub Releases üzerinden anahtarsız çalışır.
- **Yapay zekâ özelliği yok.**
- **Arama:** Her zaman doğrudan Google'ın kendi arama sayfası açılır (`google.com/search?q=`). Sonuçlar kazınmaz, Google gizlenmez.
  Filtre modları yalnızca Google operatörlerini sorguya ekler.
- **İnternetten görsel çekme yok:** Arka plan görselleri programla birlikte gelir (bizim çizdiğimiz CC0 SVG'ler) veya kullanıcının kendi dosyalarıdır.
  Yeni sekmede saat/hava gibi widget yok, sayfa çevirisi yok.
- **Sade ve hızlı arayüz:** Çerçevesiz pencere, framework'süz TypeScript arayüz, sekmeler `WebContentsView` ile.

## 2. Mimari

```
┌──────────────────────── Ana süreç (Node, TypeScript) ────────────────────────┐
│ main.ts  ─ yaşam döngüsü, tek örnek kilidi, oturum kaydı                     │
│ window.ts ─ pencere, kısayollar, tema       tabs.ts ─ sekme yöneticisi        │
│ ipc.ts ─ doğrulanmış IPC (ui / internal)     protocol.ts ─ zelvo:// şeması     │
│ settings / history / bookmarks / downloads / backgrounds / updater servisleri │
│ store.ts ─ atomik JSON kayıt                session-setup.ts ─ UA, izinler     │
└───────────────┬─────────────────────────────────────────┬────────────────────┘
                │ contextBridge (preload/ui.ts)            │ preload/internal.ts (yalnızca zelvo://)
   ┌────────────▼────────────┐              ┌──────────────▼──────────────┐
   │ Tarayıcı arayüzü (ui/)   │              │ Sekmeler: WebContentsView    │
   │ sekme şeridi, adres      │              │ siteler (sandbox, Node yok)  │
   │ çubuğu, yer imi çubuğu   │              │ zelvo:// iç sayfalar         │
   └──────────────────────────┘              └──────────────────────────────┘
```

Veriler kullanıcının `%APPDATA%\Zelvo` klasöründe JSON dosyalarında tutulur (ileride arama dizini ve şifre kasası için ayrı dosyalar).

## 3. Baştan söylenmesi gerekenler (sınırlamalar)

| Madde | Durum |
|---|---|
| Google hesabına giriş | Giriş sayfası açılıyor; tarayıcı kimliği (user agent) standart Chrome olarak gönderiliyor. Google bazen gömülü tarayıcıları "güvenli değil" diye engeller. Son adımı (parola) kullanıcı denemeli. Engellenirse ayrı çözüm denenecek. |
| E1 Spotify yan paneli | Spotify web çalar DRM (Widevine) ister. Standart Electron'da Widevine yok, bu yüzden Spotify panelde **çalmayabilir**. WhatsApp Web çalışır. |
| M5 video indirme | Yalnızca DRM'siz, doğrudan erişilebilen dosyalar. DRM aşma yapılmayacak. |
| L5 varsayılan tarayıcı | Windows 10/11 programın kendini sessizce varsayılan yapmasına izin vermez. Zelvo kaydını yapar ve Windows ayar sayfasını açar; son tıklamayı kullanıcı yapar. |
| H1 Chrome'dan aktarma | Yer imleri ve geçmiş aktarılır. Chrome açıkken geçmiş dosyası kilitli olabilir (Chrome'u kapatmak gerekir). Şifreler aktarılmaz. |
| M9 RAM sınırı | Chromium süreçlerine kesin bellek sınırı konamaz; uyutma ve sekme boşaltma ile yaklaşık sınır uygulanır. İnternet hızı sınırı ise gerçek (ağ emülasyonu). |
| K2 iki bilgisayar eşitleme | Sunucu yok; aynı ağdaki iki bilgisayar arasında uçtan uca şifreli doğrudan eşitleme. Farklı ağlar arasında dosya ile (şifreli) aktarım. |
| Kod imzası | Ücretli sertifika olmadığından Windows SmartScreen ilk kurulumda uyarı gösterebilir ("Yine de çalıştır"). |
| Otomatik güncelleme | Repo herkese açık olduğu için anahtarsız çalışır. Repo gizli yapılırsa güncelleme durur. |

## 4. Aşamalar

### Aşama 1 — Zorunlu temeller ve ayarlar iskeleti (v0.1.0)
- Sekmeler (sürükle-bırak sıralama, sabitleme, sessize alma, kapatılanı geri açma), adres çubuğu (öneriler: geçmiş + yer imleri, yerel), geçmiş sayfası, yer imleri (çubuk + sayfa), indirmeler (duraklat/sürdür/iptal, görev çubuğu ilerlemesi)
- Her açılışta sürüm kontrolü ve kendini güncelleme (electron-updater + GitHub Releases)
- Detaylı ayarlar sayfası: kategoriler, ayarlarda arama (TR + EN), her ayar aç/kapa veya ayarlanabilir, kategori sıfırlama
- Detaylı arka plan: kendi fotoğraflarım, programla gelen telifsiz görseller, bulanıklık, karartma, parlaklık, yerleşim, arayüz saydamlığı
- Açık/koyu/sistem tema ve vurgu rengi (B1'in temeli), TR/EN arayüz (L3'ün temeli)
- Sayfada bul, yakınlaştırma, sağ tık menüsü, klavye kısayolları, fare geri/ileri tuşları
- Google girişi denemesi, logo seçenekleri, simgeler, README, banner

### Aşama 2 — Sekmeler ve görünüm (v0.2.0)
- A1 Dikey sekmeler · A2 Renkli sekme grupları · A3 Kullanılmayan sekmeleri uyutma · A4 Bölünmüş ekran · A5 Oturum kaydetme/geri yükleme (adlandırılmış oturumlar)
- B1 Tema ve vurgu rengi (tamamlama) · B2 Video ve GIF arka plan · B3 Arka planı otomatik değiştirme · B5 Hızlı erişim kutuları · B6 Arayüzü sürükleyerek düzenleme · B7 Sitelere zorla karanlık mod · B8 Tema dışa/içe aktarma

### Aşama 3 — Arama, gizlilik ve güvenlik (v0.3.0) ✅
- C1 Filtre modları (Ders, Kod, Alışveriş; tarih ve dosya türü — Google operatörleri) · C2 Site kara listesi · C3 Geçmişteki sayfaların metninde yerel arama (kendi ters dizinimiz + BM25 sıralama) · C4 Ctrl+K komut çubuğu · C5 Adres çubuğunda hesap makinesi ve birim çevirme
- D1 Reklam ve takipçi engelleyici (ücretsiz açık filtre listeleri) · D2 Gizli sekme · D3 Kapanışta otomatik temizlik · D4 Site bazında kamera/konum/bildirim izinleri · D5 Şifreli kilit ekranı

### Aşama 4 — Üretkenlik, medya, performans (v0.4.0) ✅
- E1 Yan panel (not, WhatsApp, Spotify*) · E2 Tam sayfa ekran görüntüsü ve işaretleme · E3 Okuma modu · E5 Odak modu · E6 QR kod ile telefona gönderme
- F1 Küçük pencerede video · F2 Sekme bazında ses · F3 Video hızı ve ses yükseltme
- G1 Bellek ve işlemci göstergesi · G2 İnternet yokken mini oyun · G3 Gezinme istatistikleri

### Aşama 5 — Veri ve detaylar (v0.5.0) ✅
- H1 Chrome'dan yer imi ve geçmiş aktarma · H2 Ayarları yedekleme/geri yükleme · H3 Duraklatılıp sürdürülebilen indirme yöneticisi (yeniden başlatma sonrası sürdürme dahil) · H4 Fare hareketleri ve özel kısayollar
- L1 Kullanıcı profilleri · L2 İlk açılış sihirbazı · L3 TR/EN arayüz (tamamlama) · L4 Açılış animasyonu ve sesler · L5 Varsayılan tarayıcı · L6 Site bazında yakınlaştırma ve yazı tipi · L7 Çökme sonrası kurtarma ve hata günlüğü

### Aşama 6 — Büyük özellikler (v0.6.0) ✅
- J1 Otomasyon kaydedici (şifre alanları kaydedilmez) · J2 Sayfa takipçisi · J3 Kendi eklenti sistemimiz (izinli, yalıtılmış) · J4 Site düzenleyici (öğe gizleme) · J5 Araştırma panosu

### Aşama 7 — Cihazlar ve ek özellikler (v0.7.0 → v1.0.0) ✅
- K1 Aynı ağda telefondan bilgisayara sekme/dosya gönderme · K2 İki bilgisayar arasında şifreli eşitleme
- M1 Dosya/PDF/görsel görüntüleyici, PDF üzerine çizim ve not · M2 Yerel şifreli şifre yöneticisi (ana parola, scrypt/Argon2 türetme, AES-256-GCM) · M3 RSS okuyucu · M4 Çevrimdışı okuma için kaydetme · M5 İzinli video/görsel indirme · M6 Geliştirici araçları (JSON görüntüleyici, renk seçici, cetvel) · M7 Zamanlayıcı, alarm, pomodoro · M8 Kalıcı ve yapışkan notlar · M9 RAM ve internet sınırı · M10 Taşınabilir sürüm

## 5. Test ve sürüm

- `npm run typecheck` (TypeScript katı mod), `npm test` (birim testleri), her aşamada uygulama elle çalıştırılıp ekran görüntüsü alınır.
- `npm run dist` kurulum dosyasını üretir; `latest.yml`, kurulum dosyası ve `.blockmap` GitHub Release olarak yayınlanır; yüklü Zelvo kopyaları bir sonraki açılışta güncellemeyi bulur.
