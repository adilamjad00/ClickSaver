import { createContext, useContext } from 'react';
import type { PageData } from '../shared/messages';

export type Toast = { text: string; undo?: () => void; bad?: boolean };
export type Page = {
  data: PageData;
  reload(): Promise<void>;
  toast(toast: Toast): void;
  go(route: string): void;
};

export const PageContext = createContext<Page | null>(null);
export function usePage(): Page {
  const page = useContext(PageContext);
  if (!page) throw new Error('Used outside the dashboard.');
  return page;
}

export function download(name: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
