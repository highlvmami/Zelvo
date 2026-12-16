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
}

export interface TabsSnapshot {
  tabs: TabState[];
  activeId: number;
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
  createdAt: number;
}

export type DownloadState = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted';

export interface DownloadInfo {
  id: string;
  url: string;
  filename: string;
  savePath: string;
  received: number;
  total: number;
  state: DownloadState;
  startedAt: number;
  speed: number;
  canResume: boolean;
}

export interface Suggestion {
  type: 'history' | 'bookmark' | 'search' | 'url';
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
