import { useSyncExternalStore } from 'react';
import type { ProviderId, ProviderPick } from './ai/providers';
import type { Lang } from './i18n';
import { DEFAULT_SETTINGS, type Settings } from './model/quantities';
import { sampleProject, sampleVilla } from './model/sample';
import type { Project } from './model/types';

export type Tab = 'plan' | 'd3' | 'qty' | 'design' | 'ai';
export type Underlay = { src: string; widthM: number; x: number; y: number; opacity: number; aspect: number };
export type AiFile = { name: string; kind: 'image' | 'pdf'; data: string; mime: string; pages?: string[]; textLayer?: string };
export type ChatMsg = { role: 'user' | 'assistant'; text: string; files?: AiFile[]; applied?: boolean; error?: boolean; via?: string; retry?: { text: string } };

export type State = {
  lang: Lang;
  view: 'home' | 'project';
  tab: Tab;
  projects: Project[];
  currentId: string | null;
  selectedRoomId: string | null;
  settings: Settings;
  /** One key per AI service; they stay on this device */
  keys: Partial<Record<ProviderId, string>>;
  /** Preferred service; 'auto' tries every service that has a key */
  provider: ProviderPick;
  /** What the assistant is doing right now (e.g. which service it is trying) */
  aiStatus: string | null;
  underlays: Record<string, Underlay>;
  /** The uploaded plan file per project, kept for the AI to read */
  planFiles: Record<string, AiFile>;
  toast: string | null;
  aiBusy: boolean;
  planFloor: number;
  showSettings: boolean;
  chats: Record<string, ChatMsg[]>;
  d3: { roof: boolean; labels: boolean; furniture: boolean; site: boolean; time: 'day' | 'sunset' | 'night'; finish: 'stone' | 'plaster'; view: 'persp' | 'front' | 'side' | 'back' | 'top' | 'street'; walk: boolean; floor: number; hour: number; focus: number | null; bands: boolean; windowView: boolean };
};

const LS = 'mimar.v1';
const load = (): Partial<State> => {
  try {
    return JSON.parse(localStorage.getItem(LS) ?? '{}');
  } catch {
    return {};
  }
};

const saved = load() as Partial<State> & { apiKey?: string; model?: string };
// Older versions kept a single key.
const migratedKeys = (): Partial<Record<ProviderId, string>> => {
  if (saved.keys) return saved.keys;
  if (!saved.apiKey) return {};
  return { [saved.apiKey.startsWith('sk-ant-') ? 'claude' : 'gemini']: saved.apiKey };
};
let state: State = {
  lang: saved.lang ?? 'ar',
  view: 'home',
  tab: 'plan',
  projects: saved.projects?.length ? saved.projects : [sampleVilla(saved.lang ?? 'ar'), sampleProject(saved.lang ?? 'ar')],
  currentId: null,
  selectedRoomId: null,
  settings: { ...DEFAULT_SETTINGS, ...saved.settings, prices: { ...DEFAULT_SETTINGS.prices, ...saved.settings?.prices } },
  keys: migratedKeys(),
  provider: saved.keys ? (saved.provider ?? 'auto') : 'auto',
  aiStatus: null,
  underlays: {},
  planFiles: {},
  toast: null,
  aiBusy: false,
  planFloor: 0,
  showSettings: false,
  chats: saved.chats ?? {},
  d3: { roof: true, labels: false, furniture: true, site: true, time: 'day', finish: 'stone', view: 'persp', walk: false, floor: 0, hour: 10, focus: null, bands: false, windowView: false },
};

const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((l) => l());
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const { lang, projects, settings, keys, provider } = state;
      // Chats are saved without attachments (too large for storage).
      const chats = Object.fromEntries(Object.entries(state.chats).map(([k, v]) => [k, v.slice(-30).map((m) => ({ ...m, files: undefined }))]));
      localStorage.setItem(LS, JSON.stringify({ lang, projects, settings, keys, provider, chats }));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, 400);
}

export const getState = () => state;

export function useApp<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}

export function currentProject(s: State = state): Project | null {
  return s.projects.find((p) => p.id === s.currentId) ?? null;
}

export function updateProject(fn: (p: Project) => Project) {
  setState((s) => ({
    projects: s.projects.map((p) => (p.id === s.currentId ? { ...fn(p), updatedAt: Date.now() } : p)),
  }));
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string) {
  setState({ toast: msg });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => setState({ toast: null }), 4000);
}
