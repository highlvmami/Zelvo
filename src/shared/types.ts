export interface TabState {
  id: number;
  title: string;
  url: string;
  favicon: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  audible: boolean;
  muted: boolean;
  pinned: boolean;
  crashed: boolean;
  zoom: number;
  sleeping: boolean;
  groupId: string;
  private: boolean;
  blocked: number;
  speed: number;
  volume: number;
  /** The user's own tab name, color and close protection. */
  name?: string;
  color?: string;
  /** A3: a short reminder stuck on the tab, such as "read later". */
  note?: string;
  locked?: boolean;
  /** S1: the tab whose link opened this one. */
  openerId?: number;
}

export interface TabGroup {
  id: string;
  name: string;
  color: string;
  collapsed: boolean;
}

export interface TabsSnapshot {
  tabs: TabState[];
  activeId: number;
  groups: TabGroup[];
  /** S2: `more` holds the third and fourth pages. */
  split: { a: number; b: number; ratio: number; more: number[] } | null;
  /** Current workspace; '' when workspaces are off. */
  space: string;
  /** B1: the workspace has its own sign-ins. */
  isolated: boolean;
  /** Some tab has media to control. */
  media: boolean;
}

export interface SavedSession {
  id: string;
  name: string;
  savedAt: number;
  tabs: { url: string; title: string; pinned: boolean; group: string }[];
}

export interface HistoryEntry {
  id: number;
  url: string;
  title: string;
  visitedAt: number;
  visits: number;
}

export interface Bookmark {
  id: string;
  url: string;
  title: string;
  folder: string;
  tags?: string[];
  createdAt: number;
}

export type DownloadState = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted';

export interface DownloadInfo {
  id: string;
  /** F2: when a held download will start (ms), if it waits for the night schedule. */
  scheduledFor?: number;
  url: string;
  filename: string;
  savePath: string;
  received: number;
  total: number;
  state: DownloadState;
  startedAt: number;
  speed: number;
  canResume: boolean;
  /** Data needed to resume after a restart (H3). */
  urlChain?: string[];
  mime?: string;
  etag?: string;
  lastModified?: string;
  startTime?: number;
}

export interface Suggestion {
  type: 'history' | 'bookmark' | 'search' | 'url' | 'calc' | 'tab' | 'page';
  url: string;
  title: string;
}

export interface UpdateStatus {
  state: 'idle' | 'dev' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
