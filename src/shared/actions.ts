// Names of the actions a shortcut or a mouse gesture can run, for the editor in settings.
export const ACTION_LABELS: Record<string, [string, string]> = {
  'tab.new': ['Yeni sekme', 'New tab'],
  'tab.newPrivate': ['Yeni gizli sekme', 'New private tab'],
  'tab.close': ['Sekmeyi kapat', 'Close tab'],
  'tab.reopen': ['Kapatılan sekmeyi geri aç', 'Reopen closed tab'],
  'tab.next': ['Sonraki sekme', 'Next tab'],
  'tab.prev': ['Önceki sekme', 'Previous tab'],
  'tab.duplicate': ['Sekmeyi çoğalt', 'Duplicate tab'],
  'page.fillForm': ['Formu doldur', 'Fill form'],
  'page.autoScroll': ['Otomatik kaydır', 'Auto scroll'],
  'page.unlock': ['Seçme ve kopyalamayı aç', 'Allow select and copy'],
  'page.magnifier': ['Büyüteç', 'Magnifier'],
  'page.cinema': ['Sinema modu', 'Cinema mode'],
  'video.faster': ['Videoyu hızlandır', 'Video: faster'],
  'video.slower': ['Videoyu yavaşlat', 'Video: slower'],
  'video.normal': ['Videoda normal hız', 'Video: normal speed'],
  'video.boost': ['Video sesini yükselt', 'Video: boost volume'],
  'tab.rename': ['Sekmeye ad ver', 'Rename tab'],
  'tab.record': ['Sekmeyi video olarak kaydet', 'Record the tab as video'],
  'window.guest': ['Misafir penceresi', 'Guest window'],
  'tab.lock': ['Sekmeyi kilitle / aç', 'Lock / unlock tab'],
  'app.panic': ['Her şeyi gizle (panik)', 'Hide everything (panic)'],
  'reading.add': ['Okuma listesine ekle', 'Add to reading list'],
  'open.reading': ['Okuma listesi', 'Reading list'],
  'open.whatsnew': ['Neler yeni', "What's new"],
  'tool.picker': ['Renk damlalığı', 'Colour picker'],
  'video.shot': ['Videodan ekran görüntüsü', 'Video screenshot'],
  'video.prevFrame': ['Videoda bir kare geri', 'Video: previous frame'],
  'video.nextFrame': ['Videoda bir kare ileri', 'Video: next frame'],
  'video.a': ['Video tekrarı: başlangıç', 'Video repeat: start'],
  'video.b': ['Video tekrarı: bitiş', 'Video repeat: end'],
  'video.off': ['Video tekrarını kapat', 'Stop video repeat'],
  'tab.search': ['Açık sekmelerde ara', 'Search open tabs'],
  'window.new': ['Yeni pencere', 'New window'],
  'tab.toNewWindow': ['Sekmeyi yeni pencereye taşı', 'Move tab to new window'],
  'nav.back': ['Geri', 'Back'],
  'nav.forward': ['İleri', 'Forward'],
  'nav.reload': ['Yenile', 'Reload'],
  'nav.hardReload': ['Önbelleği atlayarak yenile', 'Hard reload'],
  'nav.home': ['Ana sayfa', 'Home'],
  'ui.focusAddress': ['Adres çubuğuna git', 'Focus address bar'],
  'ui.find': ['Sayfada bul', 'Find in page'],
  'ui.command': ['Komut çubuğu', 'Command bar'],
  'zoom.in': ['Yakınlaştır', 'Zoom in'],
  'zoom.out': ['Uzaklaştır', 'Zoom out'],
  'zoom.reset': ['Yakınlaştırmayı sıfırla', 'Reset zoom'],
  'page.print': ['Yazdır', 'Print'],
  'page.save': ['Sayfayı kaydet', 'Save page'],
  'page.screenshotFull': ['Tüm sayfanın ekran görüntüsü', 'Full page screenshot'],
  'page.reader': ['Okuma modu', 'Reader mode'],
  'page.watch': ['Bu sayfayı takip et', 'Watch this page'],
  'macro.record': ['Otomasyon kaydını başlat/bitir', 'Start/stop recording'],
  'open.macros': ['Otomasyonlar', 'Automations'],
  'open.timers': ['Zamanlayıcı ve alarm', 'Timers and alarms'],
  'open.rss': ['RSS okuyucu', 'RSS reader'],
  'open.offline': ['Çevrimdışı sayfalar', 'Offline pages'],
  'page.saveOffline': ['Çevrimdışı okumaya kaydet', 'Save for offline reading'],
  'open.kit': ['Geliştirici araçları', 'Developer tools'],
  'page.sticky': ['Sayfaya yapışkan not ekle', 'Add a sticky note'],
  'page.ruler': ['Cetvel', 'Ruler'],
  'open.passwords': ['Şifreler', 'Passwords'],
  'page.fillPassword': ['Şifreyi doldur', 'Fill password'],
  'open.annotate': ['Üzerine çizim', 'Annotations'],
  'page.annotate': ['Üzerine çiz', 'Draw on page'],
  'file.open': ['Dosya aç', 'Open file'],
  'open.share': ['Telefon ve bilgisayarla paylaş', 'Share with devices'],
  'page.savePdf': ['PDF olarak kaydet', 'Save as PDF'],
  'tab.closeDuplicates': ['Yinelenen sekmeleri kapat', 'Close duplicate tabs'],
  'pdf.mark': ['PDF: bu sayfaya yer imi ekle/kaldır', 'PDF: bookmark this page'],
  'open.convert': ['Karşılaştır ve dönüştür', 'Compare and convert'],
  'open.games': ['Oyunlar', 'Games'],
  'open.board': ['Araştırma panosu', 'Research board'],
  'open.watch': ['Sayfa takipçisi', 'Page watcher'],
  'page.hideElement': ['Sayfadan öğe gizle', 'Hide a page element'],
  'media.pip': ['Küçük pencerede video', 'Picture in picture'],
  'panel.toggle': ['Yan panel', 'Side panel'],
  'focus.toggle': ['Odak modu', 'Focus mode'],
  'split.toggle': ['Bölünmüş ekran', 'Split view'],
  'bookmark.toggle': ['Yer imi ekle/kaldır', 'Bookmark page'],
  'ui.toggleBookmarksBar': ['Yer imleri çubuğu', 'Bookmarks bar'],
  'open.history': ['Geçmiş', 'History'],
  'open.downloads': ['İndirmeler', 'Downloads'],
  'open.bookmarks': ['Yer imleri', 'Bookmarks'],
  'open.settings': ['Ayarlar', 'Settings'],
  'open.tasks': ['Görev yöneticisi', 'Task manager'],
  'app.lock': ['Tarayıcıyı kilitle', 'Lock browser'],
  'app.devtools': ['Geliştirici araçları', 'Developer tools'],
  'app.fullscreen': ['Tam ekran', 'Full screen'],
  'app.quit': ['Çıkış', 'Quit'],
};

/** Mouse gestures: hold the right button, draw, release. U/D/L/R strokes. */
export const DEFAULT_GESTURES: Record<string, string> = {
  L: 'nav.back',
  R: 'nav.forward',
  U: 'tab.new',
  D: 'nav.home',
  DR: 'tab.close',
  UD: 'nav.reload',
  LU: 'tab.reopen',
  RU: 'tab.next',
  LD: 'tab.prev',
};

/** Turns a list of points into stroke directions, ignoring small jitter. */
export function strokes(points: { x: number; y: number }[], min = 30): string {
  let out = '';
  let ax = points[0]?.x ?? 0;
  let ay = points[0]?.y ?? 0;
  for (const p of points) {
    const dx = p.x - ax;
    const dy = p.y - ay;
    if (Math.abs(dx) < min && Math.abs(dy) < min) continue;
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U';
    if (out[out.length - 1] !== d) out += d;
    ax = p.x;
    ay = p.y;
  }
  return out.slice(0, 6);
}
