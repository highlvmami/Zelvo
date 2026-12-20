// Settings schema: single source of truth for defaults, validation and the settings UI.

import { SEARCH_LANGS, SEARCH_COUNTRIES } from './search.ts';

export type Lang = 'tr' | 'en';
export type SettingType = 'boolean' | 'select' | 'range' | 'number' | 'color' | 'text' | 'path' | 'date';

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
  /** Stored but not listed on the settings page. */
  hidden?: boolean;
  tr: { label: string; desc?: string };
  en: { label: string; desc?: string };
}

export type CategoryId = 'search' | 'general' | 'appearance' | 'background' | 'tabs' | 'privacy' | 'downloads' | 'tools' | 'input' | 'data' | 'updates' | 'advanced';

export const CATEGORIES: { id: CategoryId; icon: string; tr: string; en: string }[] = [
  { id: 'general', icon: 'home', tr: 'Genel', en: 'General' },
  { id: 'search', icon: 'search', tr: 'Arama', en: 'Search' },
  { id: 'appearance', icon: 'palette', tr: 'Görünüm', en: 'Appearance' },
  { id: 'background', icon: 'image', tr: 'Arka plan', en: 'Background' },
  { id: 'tabs', icon: 'tabs', tr: 'Sekmeler', en: 'Tabs' },
  { id: 'privacy', icon: 'shield', tr: 'Gizlilik ve güvenlik', en: 'Privacy & security' },
  { id: 'downloads', icon: 'download', tr: 'İndirmeler', en: 'Downloads' },
  { id: 'tools', icon: 'edit', tr: 'Araçlar', en: 'Tools' },
  { id: 'input', icon: 'command', tr: 'Kısayollar ve hareketler', en: 'Shortcuts & gestures' },
  { id: 'data', icon: 'folder', tr: 'Veri ve profiller', en: 'Data & profiles' },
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
  { key: 'gestures.enabled', category: 'input', type: 'boolean', default: true,
    tr: { label: 'Fare hareketleri', desc: 'Sağ tuşu basılı tutup çizerek komut çalıştır (örneğin sola çiz: geri). Yeni açılan sayfalarda geçerli olur.' },
    en: { label: 'Mouse gestures', desc: 'Hold the right button and draw to run a command (for example draw left: back). Applies to newly loaded pages.' } },
  { key: 'gestures.trail', category: 'input', type: 'boolean', default: true, dependsOn: 'gestures.enabled',
    tr: { label: 'Hareket izini göster' }, en: { label: 'Show the gesture trail' } },
  { key: 'sites.defaultZoom', category: 'appearance', type: 'select', default: '100',
    options: ['75', '80', '90', '100', '110', '125', '150'].map(n => ({ value: n, tr: '%' + n, en: n + '%' })),
    tr: { label: 'Varsayılan sayfa yakınlaştırması' }, en: { label: 'Default page zoom' } },
  { key: 'sites.rememberZoom', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Yakınlaştırmayı site bazında hatırla', desc: 'Bir sitede Ctrl + / Ctrl - ile ayarladığın oran o siteye her girişte uygulanır. Yazı tipi ve yazı boyutu için sayfada sağ tık → "Bu sitede yazı".' },
    en: { label: 'Remember zoom per site', desc: 'The zoom you set with Ctrl + / Ctrl - on a site is applied every time you visit it. For font and text size, right-click a page → "Text on this site".' } },
  { key: 'appearance.startupAnimation', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Açılış animasyonu' }, en: { label: 'Startup animation' } },
  { key: 'appearance.sounds', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Sesler', desc: 'Açılışta ve indirme bitince kısa bir ses çalar.' }, en: { label: 'Sounds', desc: 'A short sound on startup and when a download finishes.' } },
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
      { value: 'none', tr: 'Genel', en: 'General' },
      { value: 'lesson', tr: 'Okul', en: 'School' },
      { value: 'work', tr: 'İş', en: 'Work' },
      { value: 'code', tr: 'Kod', en: 'Code' },
      { value: 'shopping', tr: 'Alışveriş', en: 'Shopping' },
      { value: 'academic', tr: 'Akademik (Google Scholar)', en: 'Academic (Google Scholar)' },
    ],
    tr: { label: 'Arama filtresi modu', desc: 'Google aramasına operatör ekler; Google sayfasında yazdığın aramalara da uygulanır. Adres çubuğundaki filtre düğmesinden de değişir.' },
    en: { label: 'Search filter mode', desc: 'Adds Google operators to your search, including searches typed on Google\'s own page. Also changeable from the filter button in the address bar.' } },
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
  { key: 'search.lang', category: 'search', type: 'select', default: 'any',
    options: SEARCH_LANGS.map(([value, tr, en]) => ({ value, tr, en })),
    tr: { label: 'Sonuç dili' }, en: { label: 'Result language' } },
  { key: 'search.country', category: 'search', type: 'select', default: 'any',
    options: SEARCH_COUNTRIES.map(([value, tr, en]) => ({ value, tr, en })),
    tr: { label: 'Sonuç ülkesi' }, en: { label: 'Result country' } },
  { key: 'search.dateFrom', category: 'search', type: 'date', default: '',
    tr: { label: 'Başlangıç tarihi', desc: 'İki tarih arası arama. Doluysa "Tarih filtresi" yerine geçer.' }, en: { label: 'From date', desc: 'Date range search. Overrides the date filter when set.' } },
  { key: 'search.dateTo', category: 'search', type: 'date', default: '',
    tr: { label: 'Bitiş tarihi' }, en: { label: 'To date' } },
  { key: 'search.sets', category: 'search', type: 'text', default: '[]', hidden: true,
    tr: { label: 'Filtre setleri' }, en: { label: 'Filter sets' } },
  { key: 'search.lessonSites', category: 'search', type: 'text', default: 'wikipedia.org, khanacademy.org, eba.gov.tr, meb.gov.tr, edu.tr, edu, coursera.org, britannica.com, ted.com',
    tr: { label: 'Okul modu siteleri', desc: 'Virgülle ayırın. Sonuçlar yalnızca bu sitelerden gelir; az sonuç çıkarsa listeyi genişlet.' }, en: { label: 'School mode sites', desc: 'Comma separated. Results come only from these sites; add more if you get too few.' } },
  { key: 'search.workSites', category: 'search', type: 'text', default: 'linkedin.com, kariyer.net, indeed.com, glassdoor.com, hbr.org, forbes.com, bloomberght.com, medium.com, notion.so',
    tr: { label: 'İş modu siteleri', desc: 'Virgülle ayırın. Sonuçlar yalnızca bu sitelerden gelir.' }, en: { label: 'Work mode sites', desc: 'Comma separated. Results come only from these sites.' } },
  { key: 'search.custom', category: 'search', type: 'text', default: '',
    tr: { label: 'Kendi arama modların', desc: 'Ad: site, site; Ad: site (noktalı virgülle ayır). Örnek: Haber: ntv.com.tr, bbc.com; Tarif: nefisyemektarifleri.com. Adres çubuğundaki filtre menüsünde görünür.' },
    en: { label: 'Your own search modes', desc: 'Name: site, site; Name: site (separate with semicolons). Example: News: bbc.com, reuters.com; Recipes: allrecipes.com. They appear in the filter menu.' } },
  { key: 'search.hideAds', category: 'search', type: 'boolean', default: true,
    tr: { label: 'Google sonuçlarındaki reklamları gizle', desc: 'Sonuç sayfasındaki sponsorlu bağlantıları ve alışveriş reklamlarını gizler. Google bunların yerini değiştirirse bir kısmı kalabilir.' },
    en: { label: 'Hide ads in Google results', desc: 'Hides sponsored links and shopping ads on the results page. If Google changes its markup some may remain.' } },
  { key: 'search.codeSites', category: 'search', type: 'text', default: 'stackoverflow.com, github.com, developer.mozilla.org, docs.python.org, learn.microsoft.com, dev.to',
    tr: { label: 'Kod modu siteleri', desc: 'Virgülle ayırın.' }, en: { label: 'Code mode sites', desc: 'Comma separated.' } },
  { key: 'search.blacklistEnabled', category: 'search', type: 'boolean', default: true,
    tr: { label: 'Site kara listesini uygula' }, en: { label: 'Apply site blacklist' } },
  { key: 'search.blacklist', category: 'search', type: 'text', default: '', dependsOn: 'search.blacklistEnabled',
    tr: { label: 'Kara listedeki siteler', desc: 'Bu siteler Google sonuçlarından çıkarılır (-site:). Virgülle ayırın.' },
    en: { label: 'Blacklisted sites', desc: 'These sites are removed from Google results (-site:). Comma separated.' } },
  { key: 'search.shortcuts', category: 'search', type: 'text', default: '',
    tr: { label: 'Arama kısayolları', desc: 'Örnek: yt=https://www.youtube.com/results?search_query=%s  w=https://tr.wikipedia.org/wiki/%s (aralarında boşluk). Adres çubuğuna "yt kedi" yaz.' },
    en: { label: 'Search shortcuts', desc: 'Example: yt=https://www.youtube.com/results?search_query=%s  w=https://en.wikipedia.org/wiki/%s (space separated). Then type "yt cats".' } },
  { key: 'search.calculator', category: 'search', type: 'boolean', default: true,
    tr: { label: 'Adres çubuğunda hesap makinesi ve birim çevirme', desc: 'Örnek: 12*(3+4), 10 km to mi, 100 f to c' },
    en: { label: 'Calculator and unit converter in the address bar', desc: 'Example: 12*(3+4), 10 km to mi, 100 f to c' } },

  // Appearance
  { key: 'appearance.theme', category: 'appearance', type: 'select', default: 'system',
    options: [
      { value: 'system', tr: 'Sistemi izle', en: 'Follow system' },
      { value: 'light', tr: 'Açık', en: 'Light' },
      { value: 'dark', tr: 'Koyu', en: 'Dark' },
      { value: 'schedule', tr: 'Saate göre (akşam koyu)', en: 'By time (dark in the evening)' },
    ],
    tr: { label: 'Tema', desc: 'Sitelerin açık/koyu tercihi de buna uyar.' },
    en: { label: 'Theme', desc: 'Websites also follow this light/dark preference.' } },
  { key: 'appearance.darkFrom', category: 'appearance', type: 'text', default: '19:00', dependsOn: 'appearance.theme',
    tr: { label: 'Koyu tema başlangıcı', desc: '"Saate göre" seçiliyken geçerli. 24 saat biçimi, örneğin 19:00.' }, en: { label: 'Dark theme starts', desc: 'Used with "By time". 24-hour format, for example 19:00.' } },
  { key: 'appearance.darkTo', category: 'appearance', type: 'text', default: '07:00', dependsOn: 'appearance.theme',
    tr: { label: 'Koyu tema bitişi' }, en: { label: 'Dark theme ends' } },
  { key: 'appearance.uiScale', category: 'appearance', type: 'range', default: 100, min: 80, max: 150, step: 5, unit: '%',
    tr: { label: 'Arayüz boyutu', desc: 'Sekme çubuğu, menüler ve paneller büyür ya da küçülür; sayfa içeriği etkilenmez. Erişilebilirlik için.' },
    en: { label: 'Interface size', desc: 'Tab strip, menus and panels grow or shrink; page content is unaffected. For accessibility.' } },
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
  { key: 'appearance.toolbarOrder', category: 'appearance', type: 'text', default: 'back,forward,reload,home,omnibox,update,panel,downloads,menu',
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

  { key: 'newtab.greeting', category: 'appearance', type: 'text', default: '',
    tr: { label: 'Yeni sekme karşılama yazısı', desc: 'Boş bırakılırsa gösterilmez.' }, en: { label: 'New tab greeting', desc: 'Hidden when empty.' } },
  { key: 'newtab.position', category: 'appearance', type: 'select', default: 'center',
    options: [{ value: 'center', tr: 'Ortada', en: 'Center' }, { value: 'top', tr: 'Üstte', en: 'Top' }],
    tr: { label: 'Yeni sekme yerleşimi' }, en: { label: 'New tab layout' } },
  { key: 'newtab.logoSize', category: 'appearance', type: 'range', default: 84, min: 0, max: 160, step: 4, unit: 'px',
    tr: { label: 'Logo boyutu', desc: '0 logoyu gizler.' }, en: { label: 'Logo size', desc: '0 hides the logo.' } },
  { key: 'newtab.searchWidth', category: 'appearance', type: 'range', default: 640, min: 360, max: 900, step: 20, unit: 'px',
    tr: { label: 'Arama kutusu genişliği' }, en: { label: 'Search box width' } },
  { key: 'newtab.tileSize', category: 'appearance', type: 'select', default: 'medium',
    options: [{ value: 'small', tr: 'Küçük', en: 'Small' }, { value: 'medium', tr: 'Orta', en: 'Medium' }, { value: 'large', tr: 'Büyük', en: 'Large' }],
    tr: { label: 'Hızlı erişim kutusu boyutu' }, en: { label: 'Quick access tile size' } },
  { key: 'appearance.tabShape', category: 'appearance', type: 'select', default: 'rounded',
    options: [{ value: 'rounded', tr: 'Yuvarlak', en: 'Rounded' }, { value: 'flat', tr: 'Düz', en: 'Flat' }, { value: 'floating', tr: 'Ayrık', en: 'Floating' }],
    tr: { label: 'Sekme şekli' }, en: { label: 'Tab shape' } },
  { key: 'appearance.glass', category: 'appearance', type: 'select', default: 'off',
    options: [{ value: 'off', tr: 'Kapalı', en: 'Off' }, { value: 'mica', tr: 'Mica', en: 'Mica' }, { value: 'acrylic', tr: 'Akrilik (cam)', en: 'Acrylic (glass)' }],
    tr: { label: 'Cam arayüz', desc: 'Sekme şeridi ve araç çubuğu yarı saydam olur. Windows 11 gerektirir.' }, en: { label: 'Glass interface', desc: 'Translucent tab strip and toolbar. Needs Windows 11.' } },
  { key: 'appearance.customColors', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Kendi temanı yap', desc: 'Renkleri aşağıdan seç; değişiklik anında görünür.' }, en: { label: 'Make your own theme', desc: 'Pick the colors below; changes show at once.' } },
  { key: 'appearance.colorFrame', category: 'appearance', type: 'color', default: '#1E293B', dependsOn: 'appearance.customColors',
    tr: { label: 'Çerçeve rengi' }, en: { label: 'Frame color' } },
  { key: 'appearance.colorTab', category: 'appearance', type: 'color', default: '#334155', dependsOn: 'appearance.customColors',
    tr: { label: 'Etkin sekme rengi' }, en: { label: 'Active tab color' } },
  { key: 'appearance.colorPanel', category: 'appearance', type: 'color', default: '#0F172A', dependsOn: 'appearance.customColors',
    tr: { label: 'Sayfa ve kutu rengi' }, en: { label: 'Page and box color' } },
  { key: 'appearance.colorText', category: 'appearance', type: 'color', default: '#F1F5F9', dependsOn: 'appearance.customColors',
    tr: { label: 'Yazı rengi' }, en: { label: 'Text color' } },
  { key: 'appearance.iconSize', category: 'appearance', type: 'range', default: 18, min: 14, max: 22, step: 1, unit: 'px',
    tr: { label: 'Simge boyutu' }, en: { label: 'Icon size' } },
  { key: 'appearance.font', category: 'appearance', type: 'select', default: 'default',
    options: [
      { value: 'default', tr: 'Varsayılan', en: 'Default' }, { value: 'arial', tr: 'Arial', en: 'Arial' }, { value: 'verdana', tr: 'Verdana', en: 'Verdana' },
      { value: 'trebuchet', tr: 'Trebuchet', en: 'Trebuchet' }, { value: 'georgia', tr: 'Georgia', en: 'Georgia' }, { value: 'consolas', tr: 'Consolas', en: 'Consolas' },
    ],
    tr: { label: 'Arayüz yazı tipi' }, en: { label: 'Interface font' } },
  { key: 'privacy.cleanLinks', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Bağlantılardaki takip parametrelerini temizle', desc: 'utm, fbclid, gclid gibi parametreler sayfa açılmadan silinir.' }, en: { label: 'Strip tracking parameters from links', desc: 'Removes utm, fbclid, gclid and the like before the page opens.' } },
  { key: 'passwords.offerSave', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Girişten sonra şifreyi kaydetmeyi sor', desc: 'Şifreler yalnızca bu bilgisayardaki şifreli kasaya yazılır.' }, en: { label: 'Offer to save passwords', desc: 'Passwords are stored only in the encrypted vault on this computer.' } },
  { key: 'passwords.autofill', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Şifreleri otomatik doldur', desc: 'Kasanın kilidi açıkken, kayıtlı sitede giriş alanları dolar.' }, en: { label: 'Fill passwords automatically', desc: 'While the vault is unlocked, login fields on saved sites are filled.' } },
  { key: 'passwords.never', category: 'privacy', type: 'text', default: '',
    tr: { label: 'Şifre kaydı sorulmayacak siteler', desc: 'Virgülle ayırın.' }, en: { label: 'Never offer to save on', desc: 'Comma separated.' } },
  { key: 'privacy.safety', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Zararlı ve oltalama sitesi uyarısı', desc: 'Açık listeler (URLhaus ve oltalama listesi) günde bir indirilir; gezdiğin adresler hiçbir yere gönderilmez.' }, en: { label: 'Warn about malicious and phishing sites', desc: 'Public lists (URLhaus and a phishing list) are downloaded daily; the addresses you visit are never sent anywhere.' } },
  { key: 'general.printPreview', category: 'general', type: 'boolean', default: true,
    tr: { label: 'Yazdırmadan önce önizle', desc: 'Ctrl+P sayfayı PDF olarak gösterir; önizlemede tekrar Ctrl+P yazdırır.' }, en: { label: 'Preview before printing', desc: 'Ctrl+P shows the page as a PDF; press Ctrl+P again on the preview to print.' } },
  { key: 'autofill.firstName', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Ad', desc: 'Sayfada sağ tık → "Formu doldur" deyince kullanılır. Bu bilgiler şifrelenmeden saklanır.' }, en: { label: 'Form filling: First name', desc: 'Used by right-click → "Fill form". These are stored unencrypted.' } },
  { key: 'autofill.lastName', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Soyad' }, en: { label: 'Form filling: Last name' } },
  { key: 'autofill.email', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: E-posta' }, en: { label: 'Form filling: Email' } },
  { key: 'autofill.phone', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Telefon' }, en: { label: 'Form filling: Phone' } },
  { key: 'autofill.address', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Adres' }, en: { label: 'Form filling: Address' } },
  { key: 'autofill.city', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Şehir' }, en: { label: 'Form filling: City' } },
  { key: 'autofill.zip', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Posta kodu' }, en: { label: 'Form filling: Postal code' } },
  { key: 'autofill.country', category: 'general', type: 'text', default: '',
    tr: { label: 'Form doldurma: Ülke' }, en: { label: 'Form filling: Country' } },
  { key: 'tabs.wheelSwitch', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Fare tekerleğiyle sekme değiştir', desc: 'İmleç sekme şeridindeyken (yatay sekmelerde).' }, en: { label: 'Switch tabs with the mouse wheel', desc: 'While the pointer is over the horizontal tab strip.' } },
  { key: 'appearance.fullAddress', category: 'appearance', type: 'boolean', default: true,
    tr: { label: 'Adres çubuğunda tam adresi göster', desc: 'Kapalıyken https:// ve www. gizlenir; tıklayınca tam adres görünür.' }, en: { label: 'Show the full address', desc: 'When off, https:// and www. are hidden until you click the bar.' } },
  { key: 'appearance.autoHideToolbar', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Araç çubuğunu otomatik gizle', desc: 'İmleç sekme şeridine gelince görünür.' }, en: { label: 'Auto-hide the toolbar', desc: 'It appears when the pointer is on the tab strip.' } },
  { key: 'appearance.linkStatus', category: 'appearance', type: 'select', default: 'left',
    options: [{ value: 'left', tr: 'Sol altta', en: 'Bottom left' }, { value: 'right', tr: 'Sağ altta', en: 'Bottom right' }, { value: 'off', tr: 'Gösterme', en: 'Hidden' }],
    tr: { label: 'Üzerine gelinen bağlantının adresi', desc: 'Sayfanın altında gösterilir.' }, en: { label: 'Address of the hovered link', desc: 'Shown at the bottom of the page.' } },
  { key: 'appearance.closeButton', category: 'appearance', type: 'select', default: 'right',
    options: [{ value: 'right', tr: 'Sağda', en: 'Right' }, { value: 'left', tr: 'Solda', en: 'Left' }],
    tr: { label: 'Sekme kapatma düğmesinin yeri', desc: 'Sekmenin hangi yanında olsun.' }, en: { label: 'Tab close button side', desc: 'Which side of the tab.' } },
  { key: 'appearance.scrollbar', category: 'appearance', type: 'select', default: 'default',
    options: [{ value: 'default', tr: 'Varsayılan', en: 'Default' }, { value: 'thin', tr: 'İnce', en: 'Thin' }, { value: 'accent', tr: 'Vurgu renginde', en: 'Accent colour' }, { value: 'hidden', tr: 'Gizli', en: 'Hidden' }],
    tr: { label: 'Kaydırma çubuğu', desc: 'Web sayfalarındaki kaydırma çubuğu.' }, en: { label: 'Scrollbar', desc: 'The scrollbar on web pages.' } },
  { key: 'newtab.note', category: 'appearance', type: 'boolean', default: false,
    tr: { label: 'Yeni sekmede hızlı not alanı', desc: 'Not bu bilgisayarda kalır.' }, en: { label: 'Quick note on the new tab', desc: 'The note stays on this computer.' } },
  { key: 'media.blockAutoplay', category: 'tabs', type: 'boolean', default: false,
    tr: { label: 'Otomatik oynatmayı engelle', desc: 'Video ve ses, sayfaya tıklamadan başlamaz. Yeni açılan sekmelerde geçerli olur.' }, en: { label: 'Block autoplay', desc: 'Video and audio wait for a click. Applies to newly opened tabs.' } },
  { key: 'gestures.rightWheel', category: 'input', type: 'boolean', default: false,
    tr: { label: 'Sağ tık basılıyken tekerlekle sekme değiştir', desc: 'Sayfanın üzerinde çalışır.' }, en: { label: 'Right button + wheel switches tabs', desc: 'Works over the page.' } },
  { key: 'advanced.middleScroll', category: 'advanced', type: 'boolean', default: true, restart: true,
    tr: { label: 'Orta tıkla otomatik kaydırma', desc: 'Yeniden başlatınca geçerli olur.' }, en: { label: 'Middle-click auto scroll', desc: 'Applies after a restart.' } },
  { key: 'downloads.notify', category: 'downloads', type: 'boolean', default: true,
    tr: { label: 'İndirme bitince bildirim göster', desc: 'Windows bildirimi ve sesi.' }, en: { label: 'Notify when a download finishes', desc: 'A Windows notification with its sound.' } },
  { key: 'downloads.sortByType', category: 'downloads', type: 'boolean', default: false,
    tr: { label: 'İndirilenleri türüne göre klasörle', desc: 'Görseller, Belgeler, Arşivler gibi alt klasörler.' }, en: { label: 'Sort downloads into folders', desc: 'Sub-folders such as Pictures, Documents, Archives.' } },
  { key: 'privacy.blockThirdCookies', category: 'privacy', type: 'boolean', default: false,
    tr: { label: 'Üçüncü taraf çerezlerini engelle', desc: 'Başka sitelerden gelen çerez başlıkları silinir. Bazı girişler bozulabilir.' }, en: { label: 'Block third-party cookies', desc: 'Removes cookie headers to and from other sites. Some sign-ins may break.' } },
  { key: 'privacy.hideCookieBanners', category: 'privacy', type: 'boolean', default: false,
    tr: { label: 'Çerez onayı pencerelerini gizle', desc: 'Bilinen pencereleri gizler; hiçbir şeyi onaylamaz.' }, en: { label: 'Hide cookie consent banners', desc: 'Hides known banners; accepts nothing.' } },
  { key: 'menu.hidden', category: 'input', type: 'text', default: '', hidden: true,
    tr: { label: 'Sağ tık menüsü' }, en: { label: 'Context menu' } },
  { key: 'tabs.spacesEnabled', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Çalışma alanları', desc: 'Sekme şeridinin başındaki düğmeyle ayrı sekme kümeleri arasında geç.' }, en: { label: 'Workspaces', desc: 'Switch between separate sets of tabs with the button at the start of the tab strip.' } },
  { key: 'tabs.spaces', category: 'tabs', type: 'text', default: 'Genel, Okul, İş', dependsOn: 'tabs.spacesEnabled',
    tr: { label: 'Çalışma alanı adları', desc: 'Virgülle ayırın.' }, en: { label: 'Workspace names', desc: 'Comma separated.' } },
  { key: 'tabs.switcher', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Ctrl+Tab önizlemeli geçiş', desc: 'En son kullandığın sekmeler küçük görüntüleriyle gelir.' }, en: { label: 'Ctrl+Tab with previews', desc: 'Shows your most recent tabs with thumbnails.' } },
  { key: 'tabs.peek', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Alt + tık ile bağlantı önizleme', desc: 'Bağlantı küçük bir pencerede açılır.' }, en: { label: 'Alt + click link preview', desc: 'The link opens in a small window.' } },
  { key: 'tabs.preview', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Sekme önizlemesi', desc: 'Sekmenin üzerine gelince sayfanın küçük görüntüsü çıkar.' }, en: { label: 'Tab previews', desc: 'Hovering a tab shows a thumbnail of the page.' } },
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
  { key: 'tabs.memoryLimit', category: 'tabs', type: 'number', default: 0, min: 0, max: 64000, unit: 'MB',
    tr: { label: 'Bellek sınırı (0 = kapalı)', desc: 'Zelvo bu kadar bellekten fazlasını kullanınca en eski arka plan sekmeleri uyutulur. Kesin bir sınır değil, yaklaşıktır.' },
    en: { label: 'Memory limit (0 = off)', desc: 'Above this much memory the oldest background tabs are put to sleep. It is approximate, not a hard cap.' } },
  { key: 'tabs.netLimit', category: 'tabs', type: 'number', default: 0, min: 0, max: 1000000, unit: 'KB/s',
    tr: { label: 'İnternet hız sınırı (0 = kapalı)' }, en: { label: 'Network speed limit (0 = off)' } },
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
  { key: 'privacy.dns', category: 'privacy', type: 'select', default: 'off',
    options: [{ value: 'off', tr: 'Sistem ayarı', en: 'System default' }, { value: 'cloudflare', tr: 'Cloudflare (1.1.1.1)', en: 'Cloudflare (1.1.1.1)' }, { value: 'quad9', tr: 'Quad9', en: 'Quad9' }, { value: 'google', tr: 'Google', en: 'Google' }],
    tr: { label: 'Güvenli DNS (DNS over HTTPS)', desc: 'Site adı sorguları şifreli gider. Seçtiğin sağlayıcı bu adları görür.' },
    en: { label: 'Secure DNS (DNS over HTTPS)', desc: 'Name lookups are encrypted. The provider you pick sees the names.' } },
  { key: 'privacy.httpsUpgrade', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Adres çubuğunda HTTPS tercih et' }, en: { label: 'Prefer HTTPS in the address bar' } },
  { key: 'history.fullText', category: 'privacy', type: 'boolean', default: true, dependsOn: 'privacy.saveHistory',
    tr: { label: 'Ziyaret edilen sayfaların metnini yerel olarak dizinle', desc: 'Geçmişte sayfa içeriğine göre arama yapabilirsiniz. Metin yalnızca bu bilgisayarda tutulur.' },
    en: { label: 'Index the text of visited pages locally', desc: 'Lets you search history by page content. Text is kept on this computer only.' } },
  { key: 'privacy.rememberPermissions', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Site izin kararlarını kalıcı olarak hatırla', desc: 'Verdiğiniz izinler yeniden başlatmadan sonra da geçerli olur. Aşağıdan yönetebilirsiniz.' },
    en: { label: 'Remember site permission decisions', desc: 'Your choices survive restarts. Manage them below.' } },
  { key: 'privacy.adblock', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Reklamları engelle', desc: 'Ücretsiz EasyList filtre listesiyle reklam sunucularına giden istekleri engeller.' },
    en: { label: 'Block ads', desc: 'Blocks requests to ad servers using the free EasyList filter list.' } },
  { key: 'privacy.trackers', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'İzleyicileri engelle', desc: 'Ücretsiz EasyPrivacy listesiyle izleme ve analiz isteklerini engeller.' },
    en: { label: 'Block trackers', desc: 'Blocks tracking and analytics requests using the free EasyPrivacy list.' } },
  { key: 'privacy.adblockUpdate', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Filtre listelerini otomatik güncelle', desc: 'Günde en fazla bir kez easylist.to adresinden indirilir.' },
    en: { label: 'Update filter lists automatically', desc: 'Downloaded from easylist.to at most once a day.' } },
  { key: 'privacy.adblockBadge', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Engellenen istek sayısını adres çubuğunda göster' }, en: { label: 'Show blocked request count in the address bar' } },
  { key: 'privacy.adblockAllow', category: 'privacy', type: 'text', default: '',
    tr: { label: 'Engelleyicinin çalışmayacağı siteler', desc: 'Virgülle ayırın. Kalkan simgesinden de ekleyebilirsiniz.' },
    en: { label: 'Sites where blocking is off', desc: 'Comma separated. You can also use the shield icon.' } },
  { key: 'privacy.clearOnExit', category: 'privacy', type: 'boolean', default: false,
    tr: { label: 'Çıkışta tarama verilerini temizle' }, en: { label: 'Clear browsing data on exit' } },
  { key: 'privacy.clearHistory', category: 'privacy', type: 'boolean', default: true, dependsOn: 'privacy.clearOnExit',
    tr: { label: 'Geçmiş ve sayfa dizini' }, en: { label: 'History and page index' } },
  { key: 'privacy.clearCookies', category: 'privacy', type: 'boolean', default: true, dependsOn: 'privacy.clearOnExit',
    tr: { label: 'Çerezler ve site verileri', desc: 'Hesaplardan çıkış yapılır.' }, en: { label: 'Cookies and site data', desc: 'Signs you out of accounts.' } },
  { key: 'privacy.clearCache', category: 'privacy', type: 'boolean', default: true, dependsOn: 'privacy.clearOnExit',
    tr: { label: 'Önbellek' }, en: { label: 'Cache' } },
  { key: 'privacy.clearDownloads', category: 'privacy', type: 'boolean', default: false, dependsOn: 'privacy.clearOnExit',
    tr: { label: 'İndirme listesi (dosyalar silinmez)' }, en: { label: 'Download list (files are kept)' } },
  { key: 'privacy.clearSession', category: 'privacy', type: 'boolean', default: false, dependsOn: 'privacy.clearOnExit',
    tr: { label: 'Açık sekmeler (sonraki açılışta geri yüklenmez)' }, en: { label: 'Open tabs (not restored next time)' } },
  { key: 'tabs.lockPassword', category: 'privacy', type: 'boolean', default: true,
    tr: { label: 'Kilitli sekmenin kilidini kilit parolasıyla aç', desc: 'Kilit ekranı için parola belirlediysen, kilitli bir sekmenin kilidi o parola sorulmadan açılmaz.' },
    en: { label: 'Unlocking a locked tab needs the lock password', desc: 'If you set a password for the lock screen, a locked tab can only be unlocked after typing it.' } },
  { key: 'privacy.clearSites', category: 'privacy', type: 'text', default: '',
    tr: { label: 'Çıkışta verisi silinecek siteler', desc: 'Virgülle ayır (ör. facebook.com, instagram.com). Zelvo kapanırken bu sitelerin çerezleri ve site verisi silinir; diğer sitelere dokunulmaz.' },
    en: { label: 'Sites whose data is deleted on exit', desc: 'Comma separated (e.g. facebook.com, instagram.com). When Zelvo closes, cookies and site data of these sites are deleted; other sites are untouched.' } },
  { key: 'privacy.lockEnabled', category: 'privacy', type: 'boolean', default: false,
    tr: { label: 'Şifreli kilit ekranı', desc: 'Zelvo açılırken ve kilitlendiğinde şifre ister. Şifreyi aşağıdan belirleyin.' },
    en: { label: 'Password lock screen', desc: 'Asks for a password at start and when locked. Set the password below.' } },
  { key: 'privacy.lockIdle', category: 'privacy', type: 'number', default: 0, min: 0, max: 600, unit: 'dk', dependsOn: 'privacy.lockEnabled',
    tr: { label: 'Şu kadar dakika işlem yapılmazsa kilitle (0 = kapalı)' }, en: { label: 'Lock after this many idle minutes (0 = off)' } },
  { key: 'tabs.private', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Gizli sekmeler', desc: 'Geçmiş, çerez ve önbellek kaydetmeyen sekmeler (Ctrl+Shift+N).' },
    en: { label: 'Private tabs', desc: 'Tabs that keep no history, cookies or cache (Ctrl+Shift+N).' } },
  { key: 'general.commandBar', category: 'general', type: 'boolean', default: true,
    tr: { label: 'Komut çubuğu (Ctrl+K)', desc: 'Sekmeler, yer imleri, geçmiş, ayarlar ve komutlar arasında hızlı arama.' },
    en: { label: 'Command bar (Ctrl+K)', desc: 'Quickly search tabs, bookmarks, history, settings and commands.' } },

  // Tools (phase 4)
  { key: 'panel.enabled', category: 'tools', type: 'boolean', default: true,
    tr: { label: 'Yan panel', desc: 'Kenarda notlar, WhatsApp, Spotify ve kendi eklediğin siteler. Ctrl+Shift+E ile aç/kapat.' },
    en: { label: 'Side panel', desc: 'Notes, WhatsApp, Spotify and your own sites on the edge. Toggle with Ctrl+Shift+E.' } },
  { key: 'panel.rail', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.enabled',
    tr: { label: 'Kenar çubuğu her zaman görünsün', desc: 'Panel kapalıyken de dar bir simge şeridi durur; yeni sekmede ve her sayfada görünür.' },
    en: { label: 'Always show the sidebar', desc: 'A narrow icon strip stays even when the panel is closed, on the new tab and on every page.' } },
  { key: 'panel.side', category: 'tools', type: 'select', default: 'left', dependsOn: 'panel.enabled',
    options: [{ value: 'left', tr: 'Sol', en: 'Left' }, { value: 'right', tr: 'Sağ', en: 'Right' }],
    tr: { label: 'Kenar çubuğu konumu' }, en: { label: 'Sidebar position' } },
  { key: 'panel.railStats', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte CPU ve RAM kullanımını göster', desc: 'Sistemin yüzde olarak CPU ve RAM kullanımı; üstüne gelince Zelvo\'nun kendi kullanımı görünür.' },
    en: { label: 'Show CPU and RAM use on the strip', desc: 'System CPU and RAM use in percent; hover to see what Zelvo itself uses.' } },
  { key: 'panel.railStatsDetail', category: 'tools', type: 'boolean', default: false, dependsOn: 'panel.railStats',
    tr: { label: 'Şeritte disk doluluğu ve ağ hızı da görünsün' }, en: { label: 'Also show disk use and network speed' } },
  { key: 'panel.railClock', category: 'tools', type: 'boolean', default: false, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte saat ve pil durumu görünsün' }, en: { label: 'Show clock and battery on the strip' } },
  { key: 'panel.railAutoHide', category: 'tools', type: 'boolean', default: false, dependsOn: 'panel.rail',
    tr: { label: 'Şerit dar dursun, imleci üstüne getirince açılsın' }, en: { label: 'Keep the strip thin and open it on hover' } },
  { key: 'panel.railOrder', category: 'tools', type: 'text', default: '', hidden: true,
    tr: { label: 'Şerit sırası' }, en: { label: 'Strip order' } },
  { key: 'panel.railCustom', category: 'tools', type: 'text', default: '[]', hidden: true,
    tr: { label: 'Şeride eklenen siteler' }, en: { label: 'Sites added to the strip' } },
  { key: 'panel.railSize', category: 'tools', type: 'range', default: 36, min: 28, max: 52, step: 2, unit: 'px', dependsOn: 'panel.rail',
    tr: { label: 'Simge boyutu' }, en: { label: 'Icon size' } },
  { key: 'panel.railLabels', category: 'tools', type: 'boolean', default: false, dependsOn: 'panel.rail',
    tr: { label: 'Simgelerin altında yazı göster' }, en: { label: 'Show labels under icons' } },
  { key: 'panel.railHistory', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: Geçmiş' }, en: { label: 'On the strip: History' } },
  { key: 'panel.railBookmarks', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: Yer imleri' }, en: { label: 'On the strip: Bookmarks' } },
  { key: 'panel.railDownloads', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: İndirmeler' }, en: { label: 'On the strip: Downloads' } },
  { key: 'panel.railReading', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: Okuma listesi' }, en: { label: 'On the strip: Reading list' } },
  { key: 'panel.railTasks', category: 'tools', type: 'boolean', default: false, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: Görev yöneticisi' }, en: { label: 'On the strip: Task manager' } },
  { key: 'panel.railSettings', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.rail',
    tr: { label: 'Şeritte: Ayarlar' }, en: { label: 'On the strip: Settings' } },
  { key: 'panel.scale', category: 'tools', type: 'select', default: 'auto', dependsOn: 'panel.enabled',
    options: [{ value: 'auto', tr: 'Otomatik (panele sığdır)', en: 'Automatic (fit the panel)' }, { value: '100', tr: '%100', en: '100%' }, { value: '90', tr: '%90', en: '90%' }, { value: '80', tr: '%80', en: '80%' }, { value: '70', tr: '%70', en: '70%' }, { value: '60', tr: '%60', en: '60%' }],
    tr: { label: 'Panel içindeki sitelerin ölçeği', desc: 'Geniş siteler dar panele sığmazsa küçültülür.' }, en: { label: 'Scale of sites in the panel', desc: 'Wide sites are shrunk when the panel is narrow.' } },
  { key: 'panel.width', category: 'tools', type: 'range', default: 400, min: 280, max: 760, step: 10, unit: 'px', dependsOn: 'panel.enabled',
    tr: { label: 'Panel genişliği' }, en: { label: 'Panel width' } },
  { key: 'panel.whatsapp', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.enabled',
    tr: { label: 'WhatsApp Web' }, en: { label: 'WhatsApp Web' } },
  { key: 'panel.spotify', category: 'tools', type: 'boolean', default: true, dependsOn: 'panel.enabled',
    tr: { label: 'Spotify', desc: 'Spotify korumalı içerik (Widevine) ister; bu yapı Widevine içermediği için çalma çalışmayabilir.' },
    en: { label: 'Spotify', desc: 'Spotify needs protected content (Widevine), which this build does not include, so playback may not work.' } },
  { key: 'panel.custom', category: 'tools', type: 'text', default: '', dependsOn: 'panel.enabled',
    tr: { label: 'Panele eklenecek siteler', desc: 'Adresleri virgülle ayırın (ör. https://web.telegram.org, https://calendar.google.com).' },
    en: { label: 'Extra panel sites', desc: 'Comma separated addresses (e.g. https://web.telegram.org, https://calendar.google.com).' } },
  { key: 'reader.theme', category: 'tools', type: 'select', default: 'auto',
    options: [{ value: 'auto', tr: 'Temaya uy', en: 'Follow theme' }, { value: 'light', tr: 'Açık', en: 'Light' }, { value: 'sepia', tr: 'Sepya', en: 'Sepia' }, { value: 'dark', tr: 'Koyu', en: 'Dark' }],
    tr: { label: 'Okuma modu renkleri', desc: 'Okuma modu: Alt+R veya sağ tık → Okuma modu.' }, en: { label: 'Reader mode colors', desc: 'Reader mode: Alt+R or right-click → Reader mode.' } },
  { key: 'reader.font', category: 'tools', type: 'select', default: 'serif',
    options: [{ value: 'serif', tr: 'Tırnaklı', en: 'Serif' }, { value: 'sans', tr: 'Tırnaksız', en: 'Sans-serif' }, { value: 'mono', tr: 'Eş aralıklı', en: 'Monospace' }],
    tr: { label: 'Okuma modu yazı tipi' }, en: { label: 'Reader font' } },
  { key: 'reader.size', category: 'tools', type: 'range', default: 19, min: 14, max: 30, step: 1, unit: 'px',
    tr: { label: 'Okuma modu yazı boyutu' }, en: { label: 'Reader font size' } },
  { key: 'reader.width', category: 'tools', type: 'range', default: 720, min: 480, max: 1100, step: 20, unit: 'px',
    tr: { label: 'Okuma modu satır genişliği' }, en: { label: 'Reader line width' } },
  { key: 'focus.minutes', category: 'tools', type: 'number', default: 25, min: 0, max: 600, unit: 'dk',
    tr: { label: 'Odak modu süresi (0 = süresiz)', desc: 'Odak modu: F10 veya menü. Sekme çubuğu gizlenir, isteğe bağlı olarak dikkat dağıtan siteler engellenir.' },
    en: { label: 'Focus mode duration (0 = no limit)', desc: 'Focus mode: F10 or the menu. Hides the tab strip and can block distracting sites.' } },
  { key: 'focus.block', category: 'tools', type: 'boolean', default: true,
    tr: { label: 'Odak modunda dikkat dağıtan siteleri engelle' }, en: { label: 'Block distracting sites in focus mode' } },
  { key: 'focus.sites', category: 'tools', type: 'text', default: 'youtube.com, instagram.com, x.com, twitter.com, facebook.com, tiktok.com, reddit.com, twitch.tv', dependsOn: 'focus.block',
    tr: { label: 'Engellenecek siteler' }, en: { label: 'Sites to block' } },
  { key: 'stats.enabled', category: 'tools', type: 'boolean', default: true,
    tr: { label: 'Gezinme istatistiklerini tut', desc: 'Hangi sitede ne kadar vakit geçirdiğin yalnızca bu bilgisayarda sayılır. Menü → İstatistikler.' },
    en: { label: 'Keep browsing statistics', desc: 'Time spent per site is counted on this computer only. Menu → Statistics.' } },
  { key: 'offline.game', category: 'tools', type: 'boolean', default: true,
    tr: { label: 'İnternet yokken mini oyun', desc: 'Bağlantı kesildiğinde hata sayfasında küçük bir oyun gösterilir.' },
    en: { label: 'Mini game when offline', desc: 'Shows a small game on the error page when the connection is down.' } },
  { key: 'tabs.showMemory', category: 'tabs', type: 'boolean', default: true,
    tr: { label: 'Sekme ipucunda bellek kullanımını göster', desc: 'Ayrıntılar için menü → Görev yöneticisi.' },
    en: { label: 'Show memory use in tab tooltips', desc: 'See menu → Task manager for details.' } },

  // Downloads
  { key: 'downloads.speedLimit', category: 'downloads', type: 'number', default: 0, min: 0, max: 100000, unit: 'KB/sn',
    tr: { label: 'İndirme hız sınırı', desc: '0 sınırsız demektir. Sınır, indirmeyi kısa aralarla durdurup sürdürerek sağlanır; ortalama hız bu değere yakın kalır, anlık hız dalgalanabilir.' },
    en: { label: 'Download speed limit', desc: '0 means unlimited. The limit works by pausing and resuming for short moments, so the average stays near this value while the instant speed may vary.' } },
  { key: 'downloads.scheduleOn', category: 'downloads', type: 'boolean', default: false,
    tr: { label: 'İndirmeleri belirli saatte başlat', desc: 'Açıkken indirmeler beklemeye alınır ve aşağıdaki saatte başlar. Sunucu bağlantıyı bu sürede keserse indirme devam edemeyip hata verebilir; İndirmeler sayfasından yeniden sürdürebilirsin.' },
    en: { label: 'Start downloads at a set time', desc: 'When on, downloads wait and start at the time below. If the server drops the connection meanwhile, the download may fail; resume it from the Downloads page.' } },
  { key: 'downloads.scheduleAt', category: 'downloads', type: 'text', default: '02:00', dependsOn: 'downloads.scheduleOn',
    tr: { label: 'İndirme başlangıç saati', desc: '24 saat biçiminde, örneğin 02:00.' }, en: { label: 'Start time', desc: '24-hour format, for example 02:00.' } },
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
      if (def.key === 'search.mode' && typeof value === 'string' && /^c:.{1,24}$/.test(value)) return value;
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
    case 'date':
      return typeof value === 'string' && /^(\d{4}-\d{2}-\d{2})?$/.test(value) ? value : undefined;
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
  const listed = SETTINGS.filter(d => !d.hidden);
  const q = query.trim().toLocaleLowerCase(lang);
  if (!q) return listed;
  return listed.filter(s => {
    const hay = [s.tr.label, s.tr.desc, s.en.label, s.en.desc, s.key,
      CATEGORIES.find(c => c.id === s.category)?.[lang]].filter(Boolean).join(' ').toLocaleLowerCase(lang);
    return q.split(/\s+/).every(w => hay.includes(w));
  });
}

/** Rarely changed settings; the settings page lists them only on request (search always finds them). */
export const DETAIL_KEYS = new Set([
  'appearance.colorFrame', 'appearance.colorTab', 'appearance.colorPanel', 'appearance.colorText', 'appearance.iconSize', 'appearance.font',
  'appearance.uiOpacity', 'appearance.animations', 'appearance.startupAnimation', 'appearance.sounds', 'appearance.toolbarOrder', 'appearance.forceDarkExclude',
  'newtab.logoSize', 'newtab.searchWidth', 'newtab.tileSize', 'newtab.position', 'sites.defaultZoom', 'sites.rememberZoom',
  'search.dateFrom', 'search.dateTo', 'search.lessonSites', 'search.workSites', 'search.codeSites', 'search.blacklistEnabled', 'search.blacklist',
  'background.blur', 'background.dim', 'background.brightness', 'background.fit', 'background.rotate', 'background.videoMuted', 'background.behindUI',
  'tabs.verticalWidth', 'tabs.memoryLimit', 'tabs.netLimit', 'tabs.minWidth', 'tabs.maxWidth', 'tabs.sleepPinned', 'tabs.showGroupNames', 'tabs.showMemory',
  'privacy.adblockAllow', 'privacy.adblockUpdate', 'privacy.adblockBadge', 'privacy.historyDays', 'privacy.lockIdle', 'history.fullText', 'privacy.rememberPermissions',
  'advanced.hardwareAcceleration', 'advanced.smoothScrolling', 'updates.prerelease',
  'panel.width', 'reader.theme', 'reader.font', 'reader.size', 'reader.width', 'focus.minutes', 'focus.block', 'focus.sites',
]);
