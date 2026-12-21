export interface Counts { pages: number; searches: number; blocked: number; days: number; notes: number; bookmarks: number; downloads: number; todos: number; themes: number }

export interface Badge { id: string; count: keyof Counts; need: number; tr: string; en: string; trDesc: string; enDesc: string }

const b = (id: string, count: keyof Counts, need: number, tr: string, en: string, trDesc: string, enDesc: string): Badge => ({ id, count, need, tr, en, trDesc, enDesc });

/** E3: what can be earned. The counts come from statistics kept since they were turned on. */
export const BADGES: Badge[] = [
  b('walk', 'pages', 100, 'Gezgin', 'Explorer', '100 sayfa gez', 'Visit 100 pages'),
  b('trip', 'pages', 1000, 'Seyyah', 'Voyager', '1000 sayfa gez', 'Visit 1000 pages'),
  b('ask', 'searches', 50, 'Meraklı', 'Curious', '50 arama yap', 'Search 50 times'),
  b('scholar', 'searches', 500, 'Araştırmacı', 'Researcher', '500 arama yap', 'Search 500 times'),
  b('shield', 'blocked', 1000, 'Kalkan', 'Shield', '1000 reklam ya da takipçi engellensin', 'Have 1000 ads or trackers blocked'),
  b('wall', 'blocked', 10000, 'Kale', 'Fortress', '10.000 reklam ya da takipçi engellensin', 'Have 10,000 ads or trackers blocked'),
  b('week', 'days', 7, 'Bir hafta', 'One week', '7 farklı gün Zelvo kullan', 'Use Zelvo on 7 different days'),
  b('month', 'days', 30, 'Sadık', 'Loyal', '30 farklı gün Zelvo kullan', 'Use Zelvo on 30 different days'),
  b('note', 'notes', 10, 'Not defteri', 'Notebook', '10 not al', 'Write 10 notes'),
  b('mark', 'bookmarks', 25, 'Koleksiyoncu', 'Collector', '25 yer imi ekle', 'Add 25 bookmarks'),
  b('get', 'downloads', 20, 'İndirici', 'Downloader', '20 dosya indir', 'Download 20 files'),
  b('done', 'todos', 10, 'Becerikli', 'Achiever', 'Yapılacaklardan 10 işi bitir', 'Finish 10 to-do items'),
  b('style', 'themes', 3, 'Tasarımcı', 'Designer', '3 tema kaydet', 'Save 3 themes'),
];

export const earned = (c: Counts): string[] => BADGES.filter(x => c[x.count] >= x.need).map(x => x.id);
