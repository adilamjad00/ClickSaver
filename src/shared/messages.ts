import type { ListView } from './list';
import type { ProView } from './pro';
import type { Policy, Settings } from './settings';
import type { ShortcutView, RunView, SuggestionView } from './shortcut';
import type { Stats } from './stats';

/** What the worker tells the extension's own pages. */
export type SyncStatus = { at: number; error?: string; tooLarge?: number };
export type SiteView = { origin: string; enabled: boolean; pausedUntil?: number };

export type PageData = {
  shortcuts: ShortcutView[];
  unreadable: number;
  sites: SiteView[];
  stats: Stats;
  settings: Settings;
  pro: ProView;
  policy: Policy;
  list: ListView | null;
  sync: SyncStatus | null;
  version: string;
};

export type TabData = {
  route: string | null;
  shortcuts: ShortcutView[];
  total: number;
  unreadable: number;
  run: RunView | null;
  suggestion: SuggestionView | null;
  pausedUntil?: number;
};
