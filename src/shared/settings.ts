// Settings schema: single source of truth for defaults, validation and the settings UI.

export type Lang = 'tr' | 'en';
export type SettingType = 'boolean' | 'select' | 'range' | 'number' | 'color' | 'text' | 'path';

export interface SettingDef {
  key: string;
  category: CategoryId;
  type: SettingType;
  default: unknown;
  options?: { value: string; tr: string; en: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  restart?: boolean;
  /** Only shown when another boolean setting is on. */
  dependsOn?: string;
  tr: { label: string; desc?: string };
  en: { label: string; desc?: string };
}

export type CategoryId = 'search' | 'general' | 'appearance' | 'background' | 'tabs' | 'privacy' | 'downloads' | 'updates' | 'advanced';

export const CATEGORIES: { id: CategoryId; icon: string; tr: string; en: string }[] = [
  { id: 'general', icon: 'home', tr: 'Genel', en: 'General' },
  { id: 'search', icon: 'search', tr: 'Arama', en: 'Search' },
  { id: 'appearance', icon: 'palette', tr: 'Görünüm', en: 'Appearance' },
  { id: 'background', icon: 'image', tr: 'Arka plan', en: 'Background' },
  { id: 'tabs', icon: 'tabs', tr: 'Sekmeler', en: 'Tabs' },
  { id: 'privacy', icon: 'shield', tr: 'Gizlilik ve güvenlik', en: 'Privacy & security' },
  { id: 'downloads', icon: 'download', tr: 'İndirmeler', en: 'Downloads' },
  { id: 'updates', icon: 'refresh', tr: 'Güncellemeler', en: 'Updates' },
  { id: 'advanced', icon: 'cpu', tr: 'Gelişmiş', en: 'Advanced' },
];

const FIT_OPTIONS = [
  { value: 'cover', tr: 'Doldur', en: 'Fill' },
  { value: 'contain', tr: 'Sığdır', en: 'Fit' },
  { value: 'stretch', tr: 'Uzat', en: 'Stretch' },
  { value: 'center', tr: 'Ortala', en: 'Center' },
  { value: 'tile', tr: 'Döşe', en: 'Tile' },
];

export const SETTINGS: SettingDef[] = [
  // General
  { key: 'general.language', category: 'general', type: 'select', default: 'tr',
    options: [{ value: 'tr', tr: 'Türkçe', en: 'Turkish' }, { value: 'en', tr: 'İngilizce', en: 'English' }],
    tr: { label: 'Arayüz dili' }, en: { label: 'Interface language' } },
  { key: 'general.startup', category: 'general', type: 'select', default: 'newtab',
    options: [
      { value: 'newtab', tr: 'Yeni sekme aç', en: 'Open a new tab' },
      { value: 'restore', tr: 'Son oturumu geri yükle', en: 'Restore last session' },
      { value: 'homepage', tr: 'Ana sayfayı aç', en: 'Open the home page' },
    ],
    tr: { label: 'Açılışta', desc: 'Zelvo başlatıldığında ne gösterilsin.' },
    en: { label: 'On startup', desc: 'What Zelvo shows when it starts.' } },
  { key: 'general.homepage', category: 'general', type: 'text', default: 'zelvo://newtab/',
    tr: { label: 'Ana sayfa adresi' }, en: { label: 'Home page address' } },
  { key: 'general.showHomeButton', category: 'general', type: 'boolean', default: true,
    tr: { label: 'Ana sayfa düğmesini göster' }, en: { label: 'Show home button' } },
  { key: 'general.confirmCloseWindow', category: 'general', type: 'boolean', default: false,
    tr: { label: 'Birden çok sekme varken kapatmadan önce sor' }, en: { label: 'Ask before closing multiple tabs' } },

  // Search
  { key: 'search.mode', category: 'search', type: 'select', default: 'none',
    options: [
      { value: 'none', tr: 'Normal', en: 'Normal' },
      { value: 'lesson', tr: 'Ders', en: 'Study' },
      { value: 'code', tr: 'Kod', en: 'Code' },
      { value: 'shopping', tr: 'Alışveriş', en: 'Shopping' },
    ],
    tr: { label: 'Arama filtresi modu', desc: 'Google aramasına operatör ekler. Adres çubuğundaki filtre düğmesinden de değişir.' },
    en: { label: 'Search filter mode', desc: 'Adds Google operators to your search. Also changeable from the filter button in the address bar.' } },
  { key: 'search.time', category: 'search', type: 'select', default: 'any',
    options: [
      { value: 'any', tr: 'Herhangi bir zaman', en: 'Any time' }, { value: 'h', tr: 'Son 1 saat', en: 'Past hour' },
      { value: 'd', tr: 'Son 24 saat', en: 'Past 24 hours' }, { value: 'w', tr: 'Son 1 hafta', en: 'Past week' },
      { value: 'm', tr: 'Son 1 ay', en: 'Past month' }, { value: 'y', tr: 'Son 1 yıl', en: 'Past year' },
    ],
    tr: { label: 'Tarih filtresi' }, en: { label: 'Date filter' } },
  { key: 'search.filetype', category: 'search', type: 'select', default: 'any',
    options: [
      { value: 'any', tr: 'Tüm dosyalar', en: 'All files' }, { value: 'pdf', tr: 'PDF', en: 'PDF' }, { value: 'docx', tr: 'Word', en: 'Word' },
      { value: 'pptx', tr: 'PowerPoint', en: 'PowerPoint' }, { value: 'xlsx', tr: 'Excel', en: 'Excel' }, { value: 'txt', tr: 'Metin', en: 'Text' },
    ],
    tr: { label: 'Dosya türü filtresi' }, en: { label: 'File type filter' } },
  { key: 'search.lessonSites', category: 'search', type: 'text', default: 'wikipedia.org, khanacademy.org, eba.gov.tr, edu.tr, edu, coursera.org',
    tr: { label: 'Ders modu siteleri', desc: 'Virgülle ayırın.' }, en: { label: 'Study mode sites', desc: 'Comma separated.' } },
  { key: 'search.codeSites', category: 'search', type: 'text', default: 'stackoverflow.com, github.com, developer.mozilla.org, docs.python.org, learn.microsoft.com, dev.to',
    tr: { label: 'Kod modu siteleri', desc: 'Virgülle ayırın.' }, en: { label: 'Code mode sites', desc: 'Comma separated.' } },
  { key: 'search.blacklistEnabled', category: 'search', type: 'boolean', default: true,
    tr: { label: 'Site kara listesini uygula' }, en: { label: 'Apply site blacklist' } },
  { key: 'search.blacklist', category: 'search', type: 'text', default: '', dependsOn: 'search.blacklistEnabled',
    tr: { label: 'Kara listedeki siteler', desc: 'Bu siteler Google sonuçlarından çıkarılır (-site:). Virgülle ayırın.' },
    en: { label: 'Blacklisted sites', desc: 'These sites are removed from Google results (-site:). Comma separated.' } },
  { key: 'search.calculator', category: 'search', type: 'boolean', default: true,
    tr: { label: 'Adres çubuğunda hesap makinesi ve birim çevirme', desc: 'Örnek: 12*(3+4), 10 km to mi, 100 f to c' },
    en: { label: 'Calculator and unit converter in the address bar', desc: 'Example: 12*(3+4), 10 km to mi, 100 f to c' } },

  // Appearance
  { key: 'appearance.theme', category: 'appearance', type: 'select', default: 'system',
    options: [
      { value: 'system', tr: 'Sistemi izle', en: 'Follow system' },
      { value: 'light', tr: 'Açık', en: 'Light' },
      { value: 'dark', tr: 'Koyu', en: 'Dark' },
    ],
    tr: { label: 'Tema', desc: 'Sitelerin açık/koyu tercihi de buna uyar.' },
    en: { label: 'Theme', desc: 'Websites also follow this light/dark preference.' } },
  { key: 'appearance.accent', category: 'appearance', type: 'color', default: '#5B5FEF',
    tr: { label: 'Vurgu rengi' }, en: { label: 'Accent color' } },
  { key: 'appearance.uiOpacity', category: 'appearance', type: 'range', default: 100, min: 30, max: 100, step: 1, unit: '%',
    tr: { label: 'Arayüz saydamlığı', desc: 'Araç çubuğu ve sekme şeridinin opaklığı. Arka plan arkada görünür.' },
    en: { label: 'Interface opacity', desc: 'Opacity of the toolbar and tab strip. The background shows through.' } },
  { key: 'appearance.showBookmarksBar', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Yer imleri çubuğunu göster' }, en: { label: 'Show bookmarks bar' } },
  { key: 'appearance.compact', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Sıkışık mod', desc: 'Daha ince sekmeler ve araç çubuğu.' },
    en: { label: 'Compact mode', desc: 'Thinner tabs and toolbar.' } },
  { key: 'appearance.roundedCorners', category: 'appearance', type: 'range', default: 10, min: 0, max: 18, step: 1, unit: 'px',
    tr: { label: 'Köşe yuvarlaklığı' }, en: { label: 'Corner radius' } },
  { key: 'appearance.forceDark', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Sitelere zorla karanlık mod', desc: 'Karanlık teması olmayan sitelerin renklerini tersine çevirir. Görseller ve videolar korunur.' },
    en: { label: 'Force dark mode on websites', desc: 'Inverts the colors of sites without a dark theme. Images and videos are kept.' } },
  { key: 'appearance.forceDarkExclude', category: 'appearance', type: 'text', default: '', dependsOn: 'appearance.forceDark',
    tr: { label: 'Zorla karanlık mod uygulanmayacak siteler', desc: 'Virgülle ayırın, ör. youtube.com, github.com' },
    en: { label: 'Sites excluded from forced dark mode', desc: 'Comma separated, e.g. youtube.com, github.com' } },
  { key: 'appearance.toolbarOrder', category: 'appearance', type: 'text', default: 'back,forward,reload,home,omnibox,update,downloads,menu',
    tr: { label: 'Araç çubuğu düzeni', desc: 'Araç çubuğunda sağ tık → "Araç çubuğunu düzenle" ile sürükleyerek değiştirin.' },
    en: { label: 'Toolbar layout', desc: 'Right-click the toolbar → "Customize toolbar" and drag items.' } },
  { key: 'appearance.animations', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Arayüz animasyonları' }, en: { label: 'Interface animations' } },

  // Background
  { key: 'background.enabled', category: 'background', type: 'boolean', default: true,
    tr: { label: 'Arka planı göster', desc: 'Yeni sekme sayfasında ve isteğe bağlı olarak arayüzün arkasında.' },
    en: { label: 'Show background', desc: 'On the new tab page and optionally behind the interface.' } },
  { key: 'background.source', category: 'background', type: 'select', default: 'builtin', dependsOn: 'background.enabled',
    options: [
      { value: 'builtin', tr: 'Hazır görseller', en: 'Built-in images' },
      { value: 'custom', tr: 'Kendi fotoğraflarım', en: 'My own photos' },
      { value: 'color', tr: 'Düz renk', en: 'Solid color' },
    ],
    tr: { label: 'Kaynak' }, en: { label: 'Source' } },
  { key: 'background.builtin', category: 'background', type: 'text', default: 'aurora', dependsOn: 'background.enabled',
    tr: { label: 'Hazır görsel' }, en: { label: 'Built-in image' } },
  { key: 'background.custom', category: 'background', type: 'text', default: '', dependsOn: 'background.enabled',
    tr: { label: 'Kendi görselim' }, en: { label: 'My image' } },
  { key: 'background.color', category: 'background', type: 'color', default: '#1E293B', dependsOn: 'background.enabled',
    tr: { label: 'Arka plan rengi' }, en: { label: 'Background color' } },
  { key: 'background.fit', category: 'background', type: 'select', default: 'cover', options: FIT_OPTIONS, dependsOn: 'background.enabled',
    tr: { label: 'Yerleşim' }, en: { label: 'Placement' } },
  { key: 'background.rotate', category: 'background', type: 'select', default: 'off', dependsOn: 'background.enabled',
    options: [
      { value: 'off', tr: 'Kapalı', en: 'Off' },
      { value: 'newtab', tr: 'Her yeni sekmede', en: 'On every new tab' },
      { value: 'hourly', tr: 'Saatte bir', en: 'Every hour' },
      { value: 'daily', tr: 'Günde bir', en: 'Every day' },
    ],
    tr: { label: 'Arka planı otomatik değiştir', desc: 'Seçili kaynaktaki görseller arasında döner.' },
    en: { label: 'Change background automatically', desc: 'Cycles through the images of the selected source.' } },
  { key: 'background.videoMuted', category: 'background', type: 'boolean', default: true, dependsOn: 'background.enabled',
    tr: { label: 'Video arka planın sesini kapat' }, en: { label: 'Mute video backgrounds' } },
  { key: 'background.blur', category: 'background', type: 'range', default: 0, min: 0, max: 40, step: 1, unit: 'px', dependsOn: 'background.enabled',
    tr: { label: 'Bulanıklık' }, en: { label: 'Blur' } },
  { key: 'background.dim', category: 'background', type: 'range', default: 15, min: 0, max: 90, step: 1, unit: '%', dependsOn: 'background.enabled',
    tr: { label: 'Karartma' }, en: { label: 'Dimming' } },
  { key: 'background.brightness', category: 'background', type: 'range', default: 100, min: 40, max: 160, step: 1, unit: '%', dependsOn: 'background.enabled',
    tr: { label: 'Parlaklık' }, en: { label: 'Brightness' } },
  { key: 'background.behindUI', category: 'background', type: 'boolean', default: false, dependsOn: 'background.enabled',
    tr: { label: 'Arayüzün arkasında da göster', desc: 'Sekme şeridi ve araç çubuğu arka planı gösterir. Saydamlık ayarıyla birlikte kullanın.' },
    en: { label: 'Also show behind the interface', desc: 'The tab strip and toolbar show the background. Use with the opacity setting.' } },

  { key: 'newtab.showTiles', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Yeni sekmede hızlı erişim kutularını göster', desc: 'Kutuları sürükleyerek sıralayın, kalemle düzenleyin.' },
    en: { label: 'Show quick access tiles on the new tab page', desc: 'Drag tiles to reorder, use the pencil to edit.' } },

  // Tabs
  { key: 'tabs.layout', category: 'tabs', type: 'select', default: 'horizontal',
    options: [{ value: 'horizontal', tr: 'Yatay (üstte)', en: 'Horizontal (top)' }, { value: 'vertical', tr: 'Dikey (yanda)', en: 'Vertical (side)' }],
    tr: { label: 'Sekme yerleşimi', desc: 'Dikey sekmeler çok sekmeyle çalışırken daha okunaklıdır.' },
    en: { label: 'Tab layout', desc: 'Vertical tabs are easier to read with many tabs.' } },
  { key: 'tabs.verticalWidth', category: 'tabs', type: 'range', default: 240, min: 160, max: 420, step: 10, unit: 'px',
    tr: { label: 'Dikey sekme paneli genişliği' }, en: { label: 'Vertical tab panel width' } },
  { key: 'tabs.sleepEnabled', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Kullanılmayan sekmeleri uyut', desc: 'Bellek ve işlemci tasarrufu. Uyuyan sekme tıklanınca kaldığı yerden yeniden yüklenir.' },
    en: { label: 'Put unused tabs to sleep', desc: 'Saves memory and CPU. A sleeping tab reloads where it was when you open it.' } },
  { key: 'tabs.sleepMinutes', category: 'tabs', type: 'number', default: 30, min: 1, max: 1440, unit: 'dk', dependsOn: 'tabs.sleepEnabled',
    tr: { label: 'Şu kadar dakika sonra uyut' }, en: { label: 'Sleep after (minutes)' } },
  { key: 'tabs.sleepPinned', category: 'tabs', type: 'boolean', default: false, dependsOn: 'tabs.sleepEnabled',
    tr: { label: 'Sabitlenmiş sekmeleri de uyut' }, en: { label: 'Also put pinned tabs to sleep' } },
  { key: 'tabs.showGroupNames', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Sekme grubu adlarını göster' }, en: { label: 'Show tab group names' } },
  { key: 'tabs.openNextToCurrent', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Yeni sekmeyi mevcut sekmenin yanında aç' }, en: { label: 'Open new tabs next to the current tab' } },
  { key: 'tabs.linksInBackground', category: 'tabs', type: 'boolean', default: false,
    tr: { label: 'Bağlantıları arka planda aç', desc: 'Orta tıklama veya Ctrl+tık ile açılan sekmeler.' },
    en: { label: 'Open links in the background', desc: 'Tabs opened with middle click or Ctrl+click.' } },
  { key: 'tabs.closeButtonOnHover', category: 'tabs', type: 'boolean', default: false,
    tr: { label: 'Kapatma düğmesini yalnızca üzerine gelince göster' }, en: { label: 'Show close button only on hover' } },
  { key: 'tabs.showFavicons', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Site simgelerini göster' }, en: { label: 'Show site icons' } },
  { key: 'tabs.minWidth', category: 'tabs', type: 'range', default: 120, min: 60, max: 240, step: 10, unit: 'px',
    tr: { label: 'En küçük sekme genişliği' }, en: { label: 'Minimum tab width' } },
  { key: 'tabs.maxWidth', category: 'tabs', type: 'range', default: 220, min: 120, max: 360, step: 10, unit: 'px',
    tr: { label: 'En büyük sekme genişliği' }, en: { label: 'Maximum tab width' } },

  // Privacy
  { key: 'privacy.saveHistory', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Geçmişi kaydet' }, en: { label: 'Save browsing history' } },
  { key: 'privacy.historyDays', category: 'privacy', type: 'number', default: 90, min: 1, max: 3650, unit: 'gün', dependsOn: 'privacy.saveHistory',
    tr: { label: 'Geçmişi şu kadar gün tut' }, en: { label: 'Keep history for (days)' } },
  { key: 'privacy.doNotTrack', category: 'privacy', type: 'boolean', default: true,
    tr: { label: '"Beni izleme" isteği gönder' }, en: { label: 'Send "Do Not Track" request' } },
  { key: 'privacy.gpc', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Global Privacy Control sinyali gönder' }, en: { label: 'Send Global Privacy Control signal' } },
  { key: 'privacy.askPermissions', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Kamera, mikrofon, konum ve bildirim için sor', desc: 'Kapalıysa bu izinler sormadan reddedilir.' },
    en: { label: 'Ask for camera, microphone, location and notifications', desc: 'When off, these are denied without asking.' } },
  { key: 'privacy.httpsUpgrade', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Adres çubuğunda HTTPS tercih et' }, en: { label: 'Prefer HTTPS in the address bar' } },

  // Downloads
  { key: 'downloads.askWhere', category: 'downloads', type: 'boolean', default: false,
    tr: { label: 'Her indirmede kaydetme yerini sor' }, en: { label: 'Ask where to save each file' } },
  { key: 'downloads.directory', category: 'downloads', type: 'path', default: '',
    tr: { label: 'İndirme klasörü', desc: 'Boşsa Windows İndirilenler klasörü kullanılır.' },
    en: { label: 'Download folder', desc: 'Empty means the Windows Downloads folder.' } },
  { key: 'downloads.showPanel', category: 'downloads', type: 'boolean', default: true,
    tr: { label: 'İndirme başlayınca indirme düğmesini vurgula' }, en: { label: 'Highlight downloads button when a download starts' } },

  // Updates
  { key: 'updates.autoCheck', category: 'updates', type: 'boolean', default: true,
    tr: { label: 'Her açılışta güncellemeleri denetle' }, en: { label: 'Check for updates on every start' } },
  { key: 'updates.autoDownload', category: 'updates', type: 'boolean', default: true, dependsOn: 'updates.autoCheck',
    tr: { label: 'Güncellemeleri otomatik indir' }, en: { label: 'Download updates automatically' } },
  { key: 'updates.prerelease', category: 'updates', type: 'boolean', default: false,
    tr: { label: 'Ön sürümleri de al' }, en: { label: 'Include pre-releases' } },

  // Advanced
  { key: 'advanced.hardwareAcceleration', category: 'advanced', type: 'boolean', default: true, restart: true,
    tr: { label: 'Donanım hızlandırma' }, en: { label: 'Hardware acceleration' } },
  { key: 'advanced.smoothScrolling', category: 'advanced', type: 'boolean', default: true, restart: true,
    tr: { label: 'Yumuşak kaydırma' }, en: { label: 'Smooth scrolling' } },
  { key: 'advanced.spellcheck', category: 'advanced', type: 'boolean', default: true,
    tr: { label: 'Yazım denetimi' }, en: { label: 'Spell check' } },
  { key: 'advanced.devtools', category: 'advanced', type: 'boolean', default: true,
    tr: { label: 'Geliştirici araçlarına izin ver (F12)' }, en: { label: 'Allow developer tools (F12)' } },
];

export type SettingsValues = Record<string, unknown>;

export const SETTINGS_BY_KEY = new Map(SETTINGS.map(s => [s.key, s]));

export function defaultSettings(): SettingsValues {
  const out: SettingsValues = {};
  for (const s of SETTINGS) out[s.key] = s.default;
  return out;
}

/** Validates and coerces a value. Returns undefined when the value is not acceptable. */
export function coerceSetting(key: string, value: unknown): unknown {
  const def = SETTINGS_BY_KEY.get(key);
  if (!def) return undefined;
  switch (def.type) {
    case 'boolean':
      return typeof value === 'boolean' ? value : undefined;
    case 'select':
      return typeof value === 'string' && def.options?.some(o => o.value === value) ? value : undefined;
    case 'range':
    case 'number': {
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n)) return undefined;
      const min = def.min ?? -Infinity;
      const max = def.max ?? Infinity;
      return Math.min(max, Math.max(min, n));
    }
    case 'color':
      return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
    case 'text':
    case 'path':
      return typeof value === 'string' && value.length <= 2048 ? value : undefined;
  }
}

export function mergeSettings(stored: unknown): SettingsValues {
  const out = defaultSettings();
  if (stored && typeof stored === 'object') {
    for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
      const c = coerceSetting(k, v);
      if (c !== undefined) out[k] = c;
    }
  }
  return out;
}

export function searchSettings(query: string, lang: Lang): SettingDef[] {
  const q = query.trim().toLocaleLowerCase(lang);
  if (!q) return SETTINGS;
  return SETTINGS.filter(s => {
    const hay = [s.tr.label, s.tr.desc, s.en.label, s.en.desc, s.key,
      CATEGORIES.find(c => c.id === s.category)?.[lang]].filter(Boolean).join(' ').toLocaleLowerCase(lang);
    return q.split(/\s+/).every(w => hay.includes(w));
  });
}
