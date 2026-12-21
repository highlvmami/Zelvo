// Ready-made layouts applied with one click. Each one sets the same keys, so switching leaves nothing behind.
type Values = Record<string, string | number | boolean>;

export interface Pack { id: string; tr: string; en: string; trDesc: string; enDesc: string; values: Values }

const base: Values = {
  'appearance.theme': 'system', 'appearance.accent': '#5B5FEF', 'appearance.customColors': false, 'appearance.compact': false,
  'appearance.showBookmarksBar': true, 'appearance.toolbarPos': 'top', 'appearance.tabShape': 'rounded', 'appearance.tabEffect': 'none',
  'appearance.tabAnim': 'none', 'appearance.sounds': false, 'appearance.roundedCorners': 10,
  'newtab.simple': false, 'newtab.showTiles': true, 'newtab.modePicker': true, 'newtab.position': 'center', 'newtab.cards': 'frequent|searches|closed|todo|downloads',
  'background.source': 'builtin', 'background.builtin': 'aurora', 'background.effect': 'off',
  'panel.rail': true, 'panel.railStats': true,
};

export const PACKS: Pack[] = [
  { id: 'plain', tr: 'Sade', en: 'Plain', trDesc: 'Az düğme, yalnız arama kutusu', enDesc: 'Few buttons, only the search box',
    values: { ...base, 'appearance.compact': true, 'appearance.showBookmarksBar': false, 'appearance.tabShape': 'flat', 'newtab.simple': true, 'newtab.showTiles': false, 'panel.railStats': false, 'background.source': 'color' } },
  { id: 'student', tr: 'Öğrenci', en: 'Student', trDesc: 'Ders kartları ve yapılacaklar önde', enDesc: 'Study cards and to-dos up front',
    values: { ...base, 'appearance.accent': '#0EA5E9', 'newtab.cards': 'todo|frequent|searches|closed' } },
  { id: 'gamer', tr: 'Oyuncu', en: 'Gamer', trDesc: 'Koyu, neon, sesli', enDesc: 'Dark, neon, with sounds',
    values: { ...base, 'appearance.theme': 'dark', 'appearance.accent': '#22C55E', 'appearance.tabEffect': 'glow', 'appearance.tabAnim': 'pop', 'appearance.sounds': true, 'appearance.roundedCorners': 4, 'background.effect': 'lines', 'panel.railStats': true } },
];
