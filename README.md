<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.svg" />
    <img src="docs/banner-light.svg" alt="Zelvo — Fast, private and truly yours." width="100%" />
  </picture>
</p>

<p align="center">
  <a href="https://github.com/highlvmami/Zelvo/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/highlvmami/Zelvo?include_prereleases&label=s%C3%BCr%C3%BCm%20%2F%20release&color=5B5FEF" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-14B8A6" /></a>
  <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D6" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848F" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6" />

</p>

<p align="center"><a href="#türkçe">Türkçe</a> · <a href="#english">English</a></p>

---

## Türkçe

**Zelvo**, Windows için hızlı, gizlilik odaklı ve baştan sona özelleştirilebilen bir masaüstü web tarayıcısıdır.
Electron ve TypeScript ile yazılmıştır. Tüm özellikleri ücretsiz ve sınırsızdır: ücretli API, kota veya API anahtarı yoktur, yapay zekâ özelliği yoktur.
Arama her zaman doğrudan Google'ın kendi sayfasında yapılır.

### Ekran görüntüleri

| Yeni sekme ve hızlı erişim | Ayarlar |
|---|---|
| ![Yeni sekme](docs/screenshots/newtab.png) | ![Ayarlar](docs/screenshots/settings.png) |
| **Sekme grupları ve bölünmüş ekran** | **Dikey sekmeler** |
| ![Gruplar ve bölünmüş ekran](docs/screenshots/split-groups.png) | ![Dikey sekmeler](docs/screenshots/vertical-tabs.png) |
| **Ctrl+K komut çubuğu, arama filtresi ve engelleyici** | **Kilit ekranı** |
| ![Komut çubuğu](docs/screenshots/command-bar.png) | ![Kilit ekranı](docs/screenshots/lock.png) |
| **Yan panel ve notlar** | **Ekran görüntüsü ve işaretleme** |
| ![Yan panel](docs/screenshots/side-panel.png) | ![Ekran görüntüsü düzenleyici](docs/screenshots/screenshot-editor.png) |
| **Okuma modu** | **Görev yöneticisi** |
| ![Okuma modu](docs/screenshots/reader.png) | ![Görev yöneticisi](docs/screenshots/task-manager.png) |

Diğer görüntüler: [kurulum sihirbazı](docs/screenshots/welcome.png) · [veri ve profiller](docs/screenshots/data-profiles.png) · [fare hareketleri](docs/screenshots/gestures.png) · [QR ile telefona gönderme](docs/screenshots/qr.png) · [odak modu](docs/screenshots/focus.png) · [çevrimdışı mini oyun](docs/screenshots/offline-game.png)

![Zelvo tanıtım](docs/tour.gif)

Tanıtımdaki örnek sayfalar Vikipedi'dendir (CC BY-SA).

### Özellikler (şu an çalışanlar)

**v2.7**
- Arama sonuçlarında kelime kutuları: tam bu cümle, şu kelimeler olmasın, başlıkta şunlar geçsin
- Sayfada birkaç kelimeyi aynı anda, her birini ayrı renkle bulma (PDF ve gömülü çerçeveler hariç)
- Okul/İş modunda video ve görsel kutularındaki liste dışı siteler de gizlenir
- Uzun süre bakılmayan yan panel siteleri ve Zelvo sayfaları bellekten bırakılır
- Kısa ⋮ menüsü, F6 ile klavyeden gezinme, daha okunaklı renkler

**v2.6**
- Google sonuçlarının üstünde filtre çubuğu; filtre değişince arama kendiliğinden yenilenir, aranan sitelerin dışından gelenler gizlenir
- Sonuca sağ tık: yalnızca bu sitede ara, bir daha gösterme, öne çıkar
- Ctrl+K ile notlarda, indirilenlerde ve okuma listesinde de arama; geçmişte tarih ve site, indirmelerde tür, boyut ve tarih filtresi; yer imlerine etiket
- Sayfadaki tablolarda arama, sıralama ve satır süzme

**v2.5**

- Siteyi masaüstü simgesiyle ayrı pencerede uygulama gibi kurma (bu pencerede şifre doldurma ve okuma modu gibi tarayıcı araçları yoktur)
- Çalışma alanına ayrı oturum: aynı sitede iki hesap
- Şifre kasasında iki adımlı giriş kodları ve sızıntı kontrolü ([Have I Been Pwned](https://haveibeenpwned.com/Passwords); yalnızca SHA-1 özetinin ilk 5 karakteri gönderilir, yalnızca düğmeye basınca)
- PDF birleştirme, bölme, sayfa döndürme (bilgisayarında; şifreli PDF açılmaz)
- Proxy ayarı (HTTP, HTTPS, SOCKS4/5; SOCKS'ta kullanıcı adı ve şifre desteklenmez), e-posta bağlantılarını Gmail/Outlook/Yahoo'da açma, görev çubuğu sağ tık menüsü

**v2.4**

- Verileri açılış şifresiyle gerçekten şifreleme (AES-256-GCM, isteğe bağlı): geçmiş, yer imleri, notlar, ayarlar ve diğer veri dosyaları
- Şifrelemenin kapsamadıkları: site çerezleri ve önbelleği, çevrimdışı sayfalar, eklenen arka plan resimleri, indirilen dosyalar, dışa aktarılan yedekler
- Daha hızlı açılış, sadeleşen ayarlar, gruplanmış ⋮ menüsü, hazır "Sorun bildir" formu


**v2.2.0 ile gelenler**
- Açılış şifresi (kurtarma kodu ve sıfırlama ile); seçilen sitelere şifre; ekran paylaşımı modu; son 1 saati silme
- Sekme notu ve sekme sınırı; Sade/Öğrenci/Oyuncu düzenleri; klasörden slayt gösterisi
- APA kaynakça, bilgi kartları, tabloyu CSV kaydetme, yazdırılabilir kısayol listesi
- Sınırlar: "Verileri şifrele" açılmadıkça şifre yalnızca bir ekran kilididir; kaynakça sayfanın verdiği bilgiye bağlıdır

**v2.1.0 ile gelenler**
- Bölünmüş ekranda 4 sayfaya kadar; dikey sekmelerde ağaç görünümü
- Site raporunda izin düğmeleri (kamera/mikrofon, konum, bildirim, pano); program indirirken onay; şifresiz (HTTP) sitelerde uyarı şeridi
- Pano geçmişi (yalnızca bellekte, varsayılan kapalı), okuma modunda satır aralığı, mini oynatıcıda sekme başına ses düzeyi
- QR kod okuyucu, JSON ağaç görünümü, rozetler

**v2.0.0 ile gelenler**
- Kendi temalarını adla kaydetme ve aralarında geçme; gündüz/gece için ayrı tema; çalışma alanı başına tema
- Arayüz renklerini arka plan resminden alma (videolarda değil)
- Ana ekranda kartları sürükleyerek yerleştirme ve boyutlandırma; birden çok ana ekran sayfası (Okul, Oyun gibi), her birinin kendi kutuları ve kartları
- Hareketli arka planlar (yıldız, kar, dalga, baloncuk, bağlı noktalar), ana ekran yazı tipi, boyutu ve rengi
- Adres çubuğu üstte ya da altta, genişliği ayarlı; sekme yüksekliği, aralığı ve etkin sekme efekti; simge setleri; sekme açılış animasyonu
- Ses paketi ve ses düzeyi; sekme ve tıklama sesleri
- Kendi CSS kodun (yalnızca tarayıcı çerçevesine, internetten dosya yüklemez; Ctrl+Alt+Shift+C kapatır)
- Tüm görünümü (arka plan, kartlar ve sayfalar dahil) tek dosya olarak paylaşma ve içe aktarma

**v1.9.0 ile gelenler**
- Yeni sekmede kartlar: sık girilenler, sık aradıklarım, son kapatılanlar (ve "geçen oturumu aç"), yapılacaklar, son indirilenler. Her biri kapatılabilir ve sıralanabilir; gizli sekmede hiçbiri görünmez
- Arama kutusunun altında arama modu düğmeleri (Genel, Okul, İş ve kendi modların)
- Yeni sekmedeki "Özelleştir" paneli: hazır temalar, arka plan (görsel, kendi resmin, düz renk, renk geçişi), yerleşim, kutu ve kart görünümü, renkler, sekme şekli, yazı tipi
- Sade mod: yalnızca arama kutusu ve hızlı erişim kutuları

**v1.8.0 ile gelenler**
- Kenar çubuğu: sürükleyerek sıralama, kendi sitesini ekleme (sağ tık), disk ve ağ hızı, saat ve pil, ince ve üzerine gelince açılan mod
- Sekmeler: siteye göre gruplama, siteye ya da başlığa göre sıralama, kapatılan pencereyi geri açma, sağ tıkla "Notlara ekle"
- Arama: Okul/İş/Genel için kısayol tuşları (Ctrl+Alt+1/2/3), kendi arama modların (Ayarlar → Arama), arama geçmişi ve sık aranlar (Geçmiş → Aramalarım), adres çubuğunda yt, maps, çeviri kısayolları
- Okuma listesinde etiketler, notları Markdown olarak dışa aktarma
- Gizlilik: şifre sağlığı özeti, kilitli sekmeyi kilit parolasıyla açma, çıkışta seçili sitelerin verisini silme
- İndirme hız sınırı ve belirli saatte başlatma
- Saate göre otomatik koyu tema, site başına sekme rengi, arayüz boyutu
- Hata kayıtlarını tek dosyada dışa aktarma, "Başka bilgisayara taşı" sihirbazı, portable sürümde yönetici izni olmadan güncelleme (yeni dosyayı yanına indirir)
- Sınırlar: kapatılan pencere yalnızca başka bir pencere açıkken geri açılır; hız sınırı yaklaşıktır; zamanlanmış indirmede sunucu bağlantıyı keserse indirme hata verebilir

**v1.7.2 ile gelenler**
- Arama filtresi modları: Genel, Okul, İş (ayrıca Kod, Alışveriş, Akademik); filtre artık Google sonuç sayfasında yazdığın aramalara da uygulanır
- Google sonuçlarındaki reklamları gizleme (açıp kapatılabilir)
- Yan panelde geniş siteler panele sığacak şekilde küçülür, tutma kenarı kalınlaştı
- Kenar çubuğunda CPU ve RAM kullanım yüzdeleri

**v1.7.1 ile gelenler**
- Her zaman görünen kenar çubuğu: yeni sekmede dahil her sayfada simge şeridi; sol/sağ konum, simge boyutu, yazılı etiket, hangi kısayolların olacağı ayarlardan seçilir

**v1.7 ile gelenler**
- Sekmeyi video olarak kaydetme (WebM, sesiyle birlikte), misafir penceresi
- Araçlar menüsü gruplandı; ayarlarda az kullanılan seçenekler "Ayrıntıları göster" ile açılır (arama hepsini bulur)
- Tanıtım sitesi: https://highlvmami.github.io/Zelvo/

**v1.6 ile gelenler**
- Sekmeye ad, renk ve kilit; "yapıştır ve git", kısa adres görünümü, adresi yer imi çubuğuna sürükleme
- Otomatik kaydırma, kopyalama engelini kaldırma, büyüteç, seçimin bağlantısını kopyalama; video hızı, ses yükseltme, sinema modu, görsel döndürme
- Okuma listesi, geçmişte güne göre bakma ve en çok ziyaret edilenler, indirmeleri türüne göre klasörleme ve bildirim
- Yeni temalar, gizlenen araç çubuğu, kaydırma çubuğu seçenekleri; yeni sekmede hızlı not, kendi simgen, 1-9 tuşları
- Siteye özel JavaScript/resim kapatma, üçüncü taraf çerez engeli, çerez penceresi gizleme, panik tuşu (Ctrl+Shift+Space), neler yeni sayfası

**v1.5 ile gelenler**
- Kullanıcı adı/şifre isteyen siteler için giriş penceresi, kaydedilmemiş değişiklik uyarısı, şifreleri CSV'den içe aktarma
- Fare tekerleğiyle sekme değiştirme, Ctrl/Shift+tık ile çoklu sekme seçme, USB / seri port / Bluetooth cihaz seçimi

**v1.4 ile gelenler**
- Girişte şifre kaydetmeyi sorma ve kasa açıkken otomatik doldurma, sağ tıkla form doldurma
- Zararlı ve oltalama sitesi uyarısı, yazdırma önizlemesi, sekmeyi başka pencereye sürükleme, kilit simgesinden site ve sertifika bilgisi

**v1.3 ile gelenler**
- Yeni sekme kişiselleştirme (karşılama yazısı, logo ve arama kutusu boyutu), hızlı erişim klasörleri ve büyük simgeler, sekme şekilleri, cam arayüz (Windows 11), sekme önizlemesi
- Kendi temanı yap, simge boyutu ve yazı tipi, sağ tık menüsünü sadeleştirme, siteye özel CSS
- Çalışma alanları, açık sekmelerde arama (Ctrl+Shift+A), Ctrl+Tab önizlemeli geçiş, Alt+tık ile bağlantı önizleme
- Mini oynatıcı, video araçları (ekran görüntüsü, kare kare, A-B tekrar), site gizlilik raporu, takip parametresi temizleme
- Renk damlalığı, metin karşılaştırma ve birim dönüştürme, 2048 ve yılan

**v1.2 ile gelenler**
- Arama filtreleri: sonuç dili, sonuç ülkesi, iki tarih arası, akademik arama (Google Scholar; yalnızca yıl filtresi alır) ve kendi filtre setlerini kaydetme

**v1.1 ile gelenler**
- Birden fazla pencere (Ctrl+N); sekmeyi sağ tık ile ya da pencere dışına sürükleyerek yeni pencereye taşıma (sayfa yeniden yüklenmez)
- PDF'te kaldığın sayfaya dönme ve sayfa yer imi; sayfalarda seçtiğin metni kalıcı vurgulama
- Arama kısayolları (`yt kedi`), sayfayı PDF olarak kaydetme, güvenli DNS
- İndirilen dosyanın SHA-256 özeti, zayıf/yinelenen şifre uyarıları, sitelere göre çerez silme
- Son kapatılanlar listesi, yinelenen sekmeleri kapatma
- Hazır temalar, görev yöneticisinde bellek ve işlemci grafikleri

**Gezinme**
- Sekmeler: sürükleyerek sıralama, sabitleme, sesi kapatma, çoğaltma, kapatılanı geri açma (Ctrl+Shift+T), orta tıkla kapatma
- Akıllı adres çubuğu: adres mi arama mı otomatik anlar; geçmiş ve yer imlerinden **yerel** öneriler (sıklık + yakınlık puanı)
- Yer imleri çubuğu ve yer imleri sayfası (arama, düzenleme, sürükleyerek sıralama), Ctrl+D
- Geçmiş sayfası: güne göre gruplama, arama, tek tek veya tümden silme, saklama süresi ayarı
- İndirmeler: duraklat / sürdür / iptal, hız ve ilerleme, görev çubuğunda ilerleme, klasörde göster
- Sayfada bul, yakınlaştırma, yazdırma, sayfa kaydetme, sağ tık menüsü, fare geri/ileri tuşları, tam ekran

**Arama**
- Arama doğrudan Google'ın kendi sayfasında yapılır; sonuçlar kazınmaz, Google gizlenmez
- Filtre modları (adres çubuğundaki huni simgesi): Ders, Kod, Alışveriş; tarih aralığı ve dosya türü (PDF, Word, PowerPoint, Excel). Yalnızca Google'ın kendi operatörleri kullanılır
- Site kara listesi: istemediğin siteler sonuçlardan çıkarılır (`-site:`), menüden "Bu siteyi kara listeye ekle"
- Adres çubuğunda hesap makinesi ve birim çevirme (`12*7+3`, `5 km to mi`, `100 c to f`, `2 gb to mb`); tıklayınca sonuç kopyalanır
- Geçmişte **sayfa içeriğine göre** arama: ziyaret edilen sayfaların metni yalnızca bu bilgisayarda dizinlenir (BM25 sıralama)
- Ctrl+K komut çubuğu: açık sekmeler, komutlar, yer imleri, geçmiş, sayfa içerikleri ve ayarlar arasında tek yerden arama

**Büyük özellikler**
- Sayfa takipçisi: seçtiğin sayfalar arka planda denetlenir, metin değişince bildirim ve satır satır fark
- Araştırma panosu: not ve bağlantı kartları, seçili metni panoya ekleme, Markdown olarak kaydetme
- Otomasyon kaydedici: tıklama ve yazıları kaydedip yeniden oynatma (şifre ve kart alanları kaydedilmez)
- Kendi eklenti biçimimiz: yalnızca bildirdiği sitelerde, yalıtılmış çalışır ([örnek](examples/uzantilar/sayfa-sayaci))
- Sayfadan istemediğin öğeleri tıklayarak gizleme

**Ek araçlar**
- Zamanlayıcı, alarm, pomodoro · RSS okuyucu · çevrimdışı okuma için sayfa kaydetme
- Yapışkan notlar · JSON görüntüleyici, renk seçici, cetvel

**Cihazlar ve güvenlik**
- Telefondan bağlantı/dosya gönderme · iki bilgisayar arasında şifreli eşitleme
- Şifreli şifre yöneticisi · PDF/görsel/sayfa üzerine çizim · video indirme (yalnızca doğrudan dosyalar)
- Bellek ve hız sınırı · taşınabilir sürüm

**Veri ve detaylar**
- Chrome, Edge, Brave, Vivaldi ve Chromium'dan yer imi ve geçmiş aktarma; HTML yer imi dosyası içe/dışa aktarma (şifreler aktarılmaz)
- Seçtiğin verileri tek dosyaya yedekleme ve geri yükleme
- Yeniden başlatmadan sonra da sürdürülebilen indirmeler
- Fare hareketleri ve değiştirilebilir klavye kısayolları
- Ayrı geçmiş, çerez ve ayarlara sahip kullanıcı profilleri
- İlk açılış sihirbazı, varsayılan tarayıcı yapma, açılış animasyonu ve isteğe bağlı sesler
- Site bazında yakınlaştırma, yazı tipi ve yazı boyutu
- Çökme sonrası sekmeleri geri yükleme ve yerel hata günlüğü

**Üretkenlik**
- Yan panel (Ctrl+Shift+E): notlar, WhatsApp Web, Spotify ve kendi eklediğin siteler; genişliği sürükleyerek ayarlanır, kapatınca oturum açık kalır
- Notlar: otomatik kayıt, arama, etkin sayfanın adresini tek tıkla ekleme; yan panelde ve sekmede çalışır
- Ekran görüntüsü: görünen alan veya tüm sayfa (Ctrl+Shift+X); ok, kalem, fosforlu kalem, kutu, yazı, bulanıklaştırma, kırpma, geri al; kaydet (PNG/JPEG) veya panoya kopyala
- Okuma modu (Alt+R): sayfadaki makaleyi sade görünümde açar; yazı tipi, boyut, satır genişliği, açık/sepya/koyu tema; içerik katı bir izin listesiyle temizlenir
- Odak modu (F10): sekme çubuğu ve yer imleri gizlenir, geri sayım gösterilir, dikkat dağıtan siteler engellenir (liste ayarlanabilir)
- QR kod ile telefona gönderme: sayfa adresini telefon kamerasıyla okut (çevrimdışı üretilir)

**Medya ve performans**
- Küçük pencerede video (Alt+P), oynatma hızı 0,25×–3×, sekme bazında ses düzeyi ve %300'e kadar ses yükseltme (video veya sekme sağ tık menüsü, Menü → Araçlar → Medya)
- Görev yöneticisi (Shift+Esc): sekme başına bellek ve işlemci kullanımı, yenile/uyut/kapat; sekme ipucunda bellek kullanımı
- Gezinme istatistikleri: sitelere göre etkin süre, günlük grafik, açılan sayfa, Google araması ve engellenen istek sayısı (yalnızca bu bilgisayarda)
- İnternet yokken kendi küçük oyunumuz "Yıldız Avcısı"; bağlantı gelince sayfa kendiliğinden açılır

**Sekme yönetimi**
- Dikey sekmeler (genişlik ayarlı) veya yatay sekmeler
- Renkli, adlandırılabilir, daraltılabilir sekme grupları
- Kullanılmayan sekmeleri uyutma: süre ayarlı, sabitlenenler isteğe bağlı; uyuyan sekme açılınca geçmişiyle geri gelir
- Bölünmüş ekran: iki siteyi yan yana açma, ayırıcıyı sürükleyerek boyutlandırma, yer değiştirme (Ctrl+Shift+S)
- Oturumlar: açık sekmeleri adlandırıp kaydetme, sonra geri yükleme; açılışta son oturumu geri yükleme (arka plan sekmeleri uyur)

**Özelleştirme**
- Yeni sekmede hızlı erişim kutuları (en çok ziyaret edilenlerden başlar, sürükleyerek sıralama, düzenleme)
- Araç çubuğunu sürükleyerek düzenleme: düğmeleri sıralama, gizleme, geri ekleme
- Video (MP4/WebM) ve GIF arka plan, arka planı otomatik değiştirme (her yeni sekmede / saatlik / günlük)
- Sitelere zorla karanlık mod (zaten koyu olan siteler atlanır, hariç tutulacak siteler listesi)
- Temayı tek dosya olarak dışa / içe aktarma (kendi görselin dahil)
- Kategorili, **aranabilir** ayarlar sayfası (Türkçe ve İngilizce arar); her ayar açılıp kapatılabilir veya ayarlanabilir; kategori sıfırlama
- Detaylı arka plan: kendi fotoğrafların, programla gelen telifsiz (CC0) görseller veya düz renk; bulanıklık, karartma, parlaklık, yerleşim (doldur/sığdır/uzat/ortala/döşe), canlı önizleme
- Arayüz saydamlığı ve arka planı arayüzün arkasında gösterme
- Açık / koyu / sistem teması (siteler de buna uyar), vurgu rengi, köşe yuvarlaklığı, sıkışık mod, animasyonlar
- Türkçe ve İngilizce arayüz

**Güvenlik ve gizlilik**
- Chromium sandbox, `contextIsolation`, sitelere Node.js erişimi yok, sıkı içerik güvenlik politikası
- Reklam ve izleyici engelleyici: ücretsiz EasyList ve EasyPrivacy listeleri (günlük otomatik güncelleme), adres çubuğunda engellenen istek sayısı, site bazında kapatma
- Gizli sekmeler (Ctrl+Shift+N): geçmiş, çerez, önbellek ve oturum kaydı tutmaz; son gizli sekme kapanınca hepsi silinir
- Çıkışta seçilen verileri temizleme: geçmiş, çerezler, önbellek, indirme listesi, açık sekmeler
- Kalıcı site izinleri (kamera, mikrofon, konum, bildirim…) ve ayarlardan yönetme / sıfırlama
- Şifreli kilit ekranı: açılışta, Ctrl+Shift+L ile, Windows kilitlenince veya boşta kalınca kilitlenir; şifre yerine tuzlanmış scrypt özeti saklanır
- Kamera, mikrofon, konum ve bildirim için izin sorma (kapatılabilir)
- "Beni izleme" ve Global Privacy Control sinyalleri

**Güncelleme**
- Her açılışta GitHub Releases üzerinden sürüm kontrolü ve kendini güncelleme (anahtarsız)

### İndirme ve kurulum

1. [Son sürüm](https://github.com/highlvmami/Zelvo/releases/latest) sayfasından `Zelvo-Setup-x.y.z.exe` dosyasını indir.
2. Çalıştır ve kurulum klasörünü seç. Kod imzası olmadığı için Windows SmartScreen uyarı verebilir: **Ek bilgi → Yine de çalıştır**.
3. Zelvo sonraki sürümleri kendiliğinden bulur ve kurar.

### Geliştirme

Gereksinimler: Node.js 22+ (önerilen 24), Windows 10/11.

```powershell
npm install
npm start            # derle ve çalıştır
npm run typecheck    # TypeScript denetimi
npm test             # birim testleri
npm run dist         # release/ klasörüne kurulum dosyası üret
npm run icons        # seçili logodan simgeleri yeniden üret
```

Sürüm yayınlamak: `package.json` içindeki sürümü artır, `npm run dist` ile derle ve `release/` içindeki `Zelvo-Setup-x.y.z.exe`, `.blockmap` ve `latest.yml` dosyalarını GitHub Release olarak yayınla (`gh release create vX.Y.Z ...`).

Testler: `npm test` (birim) ve `npm run build` sonrası `npm run test:e2e` (tarayıcıyı gizli pencerede açıp dener).

### Mimari

```mermaid
flowchart LR
  subgraph Main["Ana süreç (Node.js)"]
    M[main.ts] --> W[window.ts]
    W --> T[tabs.ts · WebContentsView]
    M --> S[(settings · history · bookmarks · downloads)]
    M --> U[updater.ts · electron-updater]
    I[ipc.ts · doğrulanmış kanallar]
    P[protocol.ts · zelvo://]
  end
  UI["Arayüz (ui/) · sekme şeridi, adres çubuğu"] -- "preload/ui.ts" --> I
  T --> Sites["Siteler · sandbox, Node yok"]
  T --> Pages["zelvo:// iç sayfalar"]
  Pages -- "preload/internal.ts (yalnız zelvo://)" --> I
  U --> GH[(GitHub Releases)]
```

Ayrıntılı tasarım ve sınırlamalar: [PLAN.md](PLAN.md).

### Yol haritası

| Aşama | İçerik | Durum |
|---|---|---|
| 1 | Zorunlu temeller, ayarlar, arka plan, güncelleme | ✅ Tamam (v0.1) |
| 2 | Dikey sekmeler, sekme grupları, uyutma, bölünmüş ekran, oturumlar · video/GIF arka plan, otomatik değişim, hızlı erişim, sürükle-düzenle, zorla karanlık mod, tema aktarma | ✅ Tamam (v0.2) |
| 3 | Google filtre modları, site kara listesi, geçmiş metninde yerel arama, Ctrl+K komut çubuğu, hesap makinesi/birim çevirme · reklam engelleyici, gizli sekme, kapanışta temizlik, site izinleri, kilit ekranı | ✅ Tamam (v0.3) |
| 4 | Yan panel, ekran görüntüsü ve işaretleme, okuma modu, odak modu, QR ile gönderme · küçük pencerede video, sekme sesi, video hızı · kaynak göstergesi, çevrimdışı oyun, istatistikler | ✅ Tamam (v0.4) |
| 5 | Chrome'dan aktarma, yedekleme, gelişmiş indirme yöneticisi, fare hareketleri ve özel kısayollar · profiller, kurulum sihirbazı, açılış animasyonu, varsayılan tarayıcı, site bazında yakınlaştırma, çökme kurtarma | ✅ Tamam (v0.5) |
| 6 | Otomasyon kaydedici, sayfa takipçisi, eklenti sistemi, site düzenleyici, araştırma panosu | ✅ Tamam (v0.6) |
| 7 | Telefondan gönderme, şifreli eşitleme · PDF görüntüleyici ve not, şifre yöneticisi, RSS, çevrimdışı okuma, medya indirme, geliştirici araçları, zamanlayıcı, notlar, kaynak sınırı, taşınabilir sürüm | ✅ Tamam (v1.0) |

### Katkı

Hata bildirimi ve önerileri [Issues](https://github.com/highlvmami/Zelvo/issues) üzerinden açabilirsin. Kod katkısı için: depoyu çatalla, bir dal aç, `npm run typecheck` ve `npm test` geçsin, sonra Pull Request gönder.

### Lisans

[MIT](LICENSE) © 2026 Muhammet Oruçoğlu. Programla gelen arka plan görselleri CC0'dır. PDF araçları [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) kullanır.

---

## English

**Zelvo** is a fast, privacy-focused and deeply customizable desktop web browser for Windows, built with Electron and TypeScript.
Every feature is free and unlimited: no paid APIs, quotas or API keys, and no AI features. Search always happens directly on Google's own results page.

### Screenshots

See the table above ([new tab](docs/screenshots/newtab.png), [settings](docs/screenshots/settings.png), [command bar](docs/screenshots/command-bar.png), [lock screen](docs/screenshots/lock.png), [side panel](docs/screenshots/side-panel.png), [screenshot editor](docs/screenshots/screenshot-editor.png), [reader](docs/screenshots/reader.png), [task manager](docs/screenshots/task-manager.png), [QR](docs/screenshots/qr.png), [focus mode](docs/screenshots/focus.png), [offline game](docs/screenshots/offline-game.png), [setup wizard](docs/screenshots/welcome.png), [data and profiles](docs/screenshots/data-profiles.png), [gestures](docs/screenshots/gestures.png)).

![Zelvo tour](docs/tour.gif)

### Features (working today)

**v2.7**
- Word boxes on search results: exactly this phrase, without these words, these words in the title
- Find several words in a page at once, each in its own colour (not in PDFs or embedded frames)
- In School/Work mode, off-list sites in Google's video and image boxes are hidden too
- Side panel sites and Zelvo's own pages that have not been looked at for a while are released from memory
- Shorter ⋮ menu, keyboard navigation with F6, more readable colours

**v2.6**
- Filter bar above Google results; changing a filter searches again, and results from outside the searched sites are hidden
- Right-click a result: search only this site, never show it again, highlight it
- Ctrl+K also searches notes, downloads and the reading list; history filters by date and site, downloads by kind, size and date; bookmark tags
- Search, sort and filter rows in tables on web pages

**v2.5**

- Install a site as an app with a desktop icon and its own window (without browser tools such as password filling or reader mode)
- A workspace can have its own sign-ins: two accounts on the same site
- Two-step codes and a leak check in the password vault ([Have I Been Pwned](https://haveibeenpwned.com/Passwords); only the first 5 characters of the SHA-1 are sent, and only when you press the button)
- Merge, split and rotate PDFs (on your computer; encrypted PDFs cannot be opened)
- Proxy setting (HTTP, HTTPS, SOCKS4/5; no user name and password for SOCKS), e-mail links in Gmail/Outlook/Yahoo, a taskbar right-click menu

**v2.4**

- Real encryption of the data with the start password (AES-256-GCM, optional): history, bookmarks, notes, settings and the other data files
- Not covered by it: site cookies and cache, offline pages, background pictures you added, downloaded files, exported backups
- Faster start, simpler settings, a grouped ⋮ menu and a filled-in "Report a problem" form


**New in v2.2.0**
- Start password (with recovery code and reset); password for chosen sites; screen sharing mode; wipe the last hour
- Tab notes and a tab limit; Plain/Student/Gamer layouts; slideshow from a folder
- APA references, study cards, save tables as CSV, printable shortcut list
- Limits: unless "Encrypt the data" is on, the password is only a screen lock; references depend on what the page declares

**New in v2.1.0**
- Split view with up to 4 pages; tree view for vertical tabs
- Permission buttons in the site report (camera/microphone, location, notifications, clipboard); confirmation before downloading programs; warning strip on unencrypted (HTTP) sites
- Clipboard history (memory only, off by default), reader line spacing, per-tab volume in the mini player
- QR code reader, JSON tree view, badges

**New in v2.0.0**
- Save your own named themes and switch between them; separate day and night themes; a theme per workspace
- Interface colours taken from the background picture (not for videos)
- Drag and resize the cards on the new tab page; several new tab pages (like School, Games), each with its own tiles and cards
- Moving backgrounds (stars, snow, waves, bubbles, linked dots), new tab font, size and colour
- Address bar at the top or bottom with adjustable width; tab height, spacing and active tab effect; icon sets; tab opening animation
- Sound packs and volume; tab and click sounds
- Your own CSS (browser frame only, loads nothing from the internet; Ctrl+Alt+Shift+C turns it off)
- Share and import the whole look as one file, background, cards and pages included

**New in v1.9.0**
- Cards on the new tab page: most visited, frequent searches, recently closed (with "reopen last session"), to-do, recent downloads. Each can be turned off and reordered; private tabs show none
- Search mode buttons under the search box (General, School, Work and your own modes)
- "Customize" drawer on the new tab page: theme presets, background (image, your own picture, solid colour, gradient), layout, tile and card look, colours, tab shape, font
- Simple mode: only the search box and the quick access tiles

**New in v1.8.0**
- Sidebar: drag to reorder, add your own site (right-click), disk and network speed, clock and battery, thin auto-hide mode
- Tabs: group by site, sort by site or title, reopen a closed window, right-click "Add to notes"
- Search: hotkeys for School/Work/General (Ctrl+Alt+1/2/3), your own search modes (Settings → Search), search history and top searches (History → My searches), address-bar shortcuts yt, maps, translate
- Reading list tags, export notes as Markdown
- Privacy: password health summary, unlocking a locked tab needs the lock password, delete data of chosen sites on exit
- Download speed limit and scheduled start time
- Automatic dark theme by time, per-site tab colour, interface size
- Export error logs as one file, "Move to another computer" wizard, portable build updates without admin rights (downloads the new file next to the old one)
- Limits: a closed window can only be reopened while another window is open; the speed limit is approximate; a scheduled download may fail if the server drops the connection

**New in v1.7.2**
- Search filter modes: General, School, Work (plus Code, Shopping, Academic); the filter now also applies to searches typed on Google's results page
- Option to hide ads in Google results
- Wide sites shrink to fit the side panel; the resize handle is thicker
- CPU and RAM use in percent on the sidebar

**New in v1.7.1**
- Always-visible sidebar: an icon strip on every page including the new tab; position, icon size, labels and which shortcuts it holds are set in settings

**New in v1.7**
- Record the tab as video (WebM, with sound), guest window
- Tools menu grouped; rarely used settings sit behind "Show details" (search still finds them)
- Website: https://highlvmami.github.io/Zelvo/

**New in v1.6**
- Tab names, colors and locking; paste and go, short address view, dragging the address to the bookmarks bar
- Auto scroll, allow copying, magnifier, link to selected text; video speed, volume boost, cinema mode, image rotation
- Reading list, history by day and most visited, downloads sorted into folders with notifications
- More themes, auto-hiding toolbar, scrollbar styles; quick note, custom tile icons and 1-9 keys on the new tab
- Per-site JavaScript/image switch, third-party cookie blocking, cookie banner hiding, panic key (Ctrl+Shift+Space), what's-new page

**New in v1.5**
- Sign-in window for sites that ask for a user name and password, unsaved-changes warning, password import from CSV
- Switching tabs with the mouse wheel, multi-select with Ctrl/Shift+click, USB / serial / Bluetooth device chooser

**New in v1.4**
- Offers to save passwords and fills them while the vault is unlocked; right-click form filling
- Malware and phishing site warning, print preview, dragging tabs between windows, site and certificate panel on the lock icon

**New in v1.3**
- New tab personalisation (greeting, logo and search box size), tile folders and large icons, tab shapes, glass interface (Windows 11), tab previews
- Make your own theme, icon size and font, trimmed right-click menu, per-site CSS
- Workspaces, open-tab search (Ctrl+Shift+A), Ctrl+Tab with previews, Alt+click link preview
- Mini player, video tools (screenshot, frame step, A-B repeat), site privacy report, tracking-parameter removal
- Colour picker, text compare and unit conversion, 2048 and snake

**New in v1.2**
- Search filters: result language, result country, date range, academic search (Google Scholar; it only filters by year) and your own saved filter sets

**New in v1.1**
- Multiple windows (Ctrl+N); move a tab to its own window from the right-click menu or by dragging it out (the page is not reloaded)
- PDFs reopen on the page you left, with page bookmarks; persistent highlights for selected text on web pages
- Search shortcuts (`yt cats`), save page as PDF, secure DNS
- SHA-256 of downloaded files, weak/reused password warnings, per-site cookie removal
- Recently closed list, close duplicate tabs
- Theme presets, memory and CPU graphs in the task manager

**Browsing**
- Tabs: drag to reorder, pin, mute, duplicate, reopen closed tab (Ctrl+Shift+T), middle-click to close
- Smart address bar: tells URLs from searches; **local** suggestions from history and bookmarks (frequency + recency ranking)
- Bookmarks bar and bookmarks page (search, edit, drag to reorder), Ctrl+D
- History page grouped by day, with search, delete and a retention setting
- Downloads with pause / resume / cancel, speed and progress, taskbar progress, show in folder
- Find in page, zoom, print, save page, context menus, mouse back/forward buttons, full screen

**Search**
- Searches run directly on Google's own results page; results are never scraped and Google is never hidden
- Filter modes (funnel icon in the address bar): Study, Code, Shopping; date range and file type (PDF, Word, PowerPoint, Excel), using only Google's own operators
- Site blacklist: unwanted sites are removed from results (`-site:`), plus "Blacklist this site" in the menu
- Calculator and unit conversion in the address bar (`12*7+3`, `5 km to mi`, `100 c to f`, `2 gb to mb`); click to copy
- Search history **by page content**: the text of visited pages is indexed on this computer only (BM25 ranking)
- Ctrl+K command bar: one search across open tabs, commands, bookmarks, history, page contents and settings

**Big features**
- Page watcher: checks chosen pages in the background and notifies you with a line-by-line diff
- Research board: note and link cards, add selected text, save as Markdown
- Automation recorder: record clicks and typing and replay them (password and card fields are never recorded)
- Our own extension format: runs isolated, only on the sites it declares ([example](examples/uzantilar/sayfa-sayaci))
- Hide unwanted page elements with a click

**Extra tools**
- Timers, alarms, pomodoro · RSS reader · save pages for offline reading
- Sticky notes · JSON viewer, colour picker, ruler

**Devices & security**
- Send links/files from your phone · encrypted sync between two computers
- Encrypted password manager · draw on PDFs, images and pages · download videos (plain files only)
- Memory and speed limits · portable build

**Data & details**
- Import bookmarks and history from Chrome, Edge, Brave, Vivaldi and Chromium; import/export HTML bookmark files (passwords are not imported)
- Back up the data you pick into one file and restore it
- Downloads that can resume even after a restart
- Mouse gestures and editable keyboard shortcuts
- User profiles with their own history, cookies and settings
- First-run setup, default browser, startup animation and optional sounds
- Zoom, font and text size per site
- Restore tabs after a crash, plus a local error log

**Productivity**
- Side panel (Ctrl+Shift+E): notes, WhatsApp Web, Spotify and your own sites; drag to resize, stays signed in when closed
- Notes: autosave, search, insert the active page with one click; works in the panel and in a tab
- Screenshots: visible area or full page (Ctrl+Shift+X); arrow, pen, highlighter, box, text, pixelate, crop, undo; save (PNG/JPEG) or copy
- Reader mode (Alt+R): a clean view of the article; font, size, line width, light/sepia/dark; content is rebuilt from a strict allow-list
- Focus mode (F10): hides the tab strip and bookmarks, shows a countdown and blocks distracting sites (editable list)
- Send to phone with a QR code (generated offline)

**Media & performance**
- Picture in picture (Alt+P), playback speed 0.25×–3×, per-tab volume and up to 300% boost (video or tab context menu, Menu → Tools → Media)
- Task manager (Shift+Esc): memory and CPU per tab with reload/sleep/close; memory in tab tooltips
- Browsing statistics: active time per site, daily chart, pages, Google searches and blocked requests (stored locally)
- Our own little offline game, "Star Catcher"; the page reloads by itself when the connection returns

**Tab management**
- Vertical (adjustable width) or horizontal tabs
- Colored, named, collapsible tab groups
- Sleeping tabs after a configurable idle time; a sleeping tab comes back with its history
- Split view: two sites side by side, draggable divider, swap sides (Ctrl+Shift+S)
- Sessions: save the open tabs under a name and restore them later; restore the last session on start (background tabs stay asleep)

**Customization**
- Quick access tiles on the new tab page (seeded from most visited sites, drag to reorder, edit)
- Drag-and-drop toolbar customization: reorder, hide and re-add buttons
- Video (MP4/WebM) and GIF backgrounds, automatic background rotation (every new tab / hourly / daily)
- Forced dark mode for websites (already-dark sites are skipped, exclusion list)
- Export / import the theme as a single file (including your own image)
- Categorized, **searchable** settings page (searches Turkish and English); every option can be toggled or tuned; per-category reset
- Detailed backgrounds: your own photos, bundled royalty-free (CC0) images or a solid color; blur, dimming, brightness, placement (fill/fit/stretch/center/tile) with live preview
- Interface opacity and showing the background behind the interface
- Light / dark / system theme (websites follow it too), accent color, corner radius, compact mode, animations
- Turkish and English interface

**Security & privacy**
- Chromium sandbox, `contextIsolation`, no Node.js access for websites, strict Content Security Policy on internal pages
- Ad and tracker blocker using the free EasyList and EasyPrivacy lists (updated daily), blocked-request count in the address bar, per-site off switch
- Private tabs (Ctrl+Shift+N): no history, cookies, cache or session entries; everything is wiped when the last private tab closes
- Clear selected data on exit: history, cookies, cache, download list, open tabs
- Persistent per-site permissions (camera, microphone, location, notifications…), manageable in settings
- Password lock screen: at start, with Ctrl+Shift+L, when Windows locks or after idle time; only a salted scrypt hash is stored
- Permission prompts for camera, microphone, location and notifications (can be turned off)
- Do Not Track and Global Privacy Control signals

**Updates**
- Checks GitHub Releases on every start and updates itself (no keys needed)

### Download & install

1. Download `Zelvo-Setup-x.y.z.exe` from the [latest release](https://github.com/highlvmami/Zelvo/releases/latest).
2. Run it and pick an install folder. The installer is not code-signed, so SmartScreen may warn: **More info → Run anyway**.
3. Zelvo finds and installs later versions by itself.

### Development

Requirements: Node.js 22+ (24 recommended), Windows 10/11. Commands: `npm install`, `npm start`, `npm run typecheck`, `npm test`, `npm run dist`, `npm run icons`.
To publish, bump the version in `package.json`, run `npm run dist` and upload the installer, its `.blockmap` and `latest.yml` from `release/` as a GitHub release.

Tests: `npm test` (unit) and, after `npm run build`, `npm run test:e2e` (opens the real browser in a hidden window).

### Architecture

See the diagram above and [PLAN.md](PLAN.md) (design, limitations and the full phase plan).

### Roadmap

All seven phases are done.

### Contributing

Issues and pull requests are welcome. Please make sure `npm run typecheck` and `npm test` pass.

### License

[MIT](LICENSE) © 2026 Muhammet Oruçoğlu. Bundled background images are CC0. The PDF tools use [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT).
