import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { PROVIDERS, type ProviderId, type ProviderPick } from './ai/providers';
import { ask } from './ai/run';
import { DICTS, LANG_LABEL, LANGS, RTL, type Dict, type Lang } from './i18n';
import { totalArea } from './model/geometry';
import { relocalize } from './model/relocalize';
import { takeoff } from './model/quantities';
import { emptyProject, sampleVilla } from './model/sample';
import type { Project } from './model/types';
import { currentProject, getState, setState, useApp, type Tab } from './store';
import { fileToAi } from './ui/Assistant';
import { Btn, Field, Icon } from './ui/kit';
import Landing from './ui/Landing';
import { money } from './ui/Quantities';

const PlanEditor = lazy(() => import('./ui/PlanEditor'));
const View3D = lazy(() => import('./ui/View3D'));
const Quantities = lazy(() => import('./ui/Quantities'));
const DesignStudio = lazy(() => import('./ui/DesignStudio'));
const Assistant = lazy(() => import('./ui/Assistant'));

export default function App() {
  const lang = useApp((s) => s.lang);
  const view = useApp((s) => s.view);
  const toastMsg = useApp((s) => s.toast);
  const showSettings = useApp((s) => s.showSettings);
  const t = DICTS[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL[lang] ? 'rtl' : 'ltr';
    document.title = t.app;
  }, [lang, t.app]);

  return (
    <>
      {view === 'home' ? <Landing t={t} lang={lang} /> : <Workspace t={t} lang={lang} />}
      {showSettings && <SettingsModal t={t} lang={lang} />}
      {toastMsg && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl border border-white/10 bg-[#1a2030]/95 px-4 py-3 text-sm shadow-2xl backdrop-blur">{toastMsg}</div>
      )}
    </>
  );
}

export function LangSwitch({ lang }: { lang: Lang }) {
  return (
    <div role="group" aria-label="Language" className="flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} onClick={() => setState((s) => ({ lang: l, projects: s.projects.map((p) => relocalize(p, l)) }))}
          className={`min-h-9 min-w-11 rounded-lg px-2.5 text-sm font-semibold ${l === lang ? 'bg-white text-[#0b0f16]' : 'text-muted hover:text-text'}`}>{LANG_LABEL[l]}</button>
      ))}
    </div>
  );
}

export function openProject(p: Project) {
  setState((s) => ({
    projects: s.projects.some((x) => x.id === p.id) ? s.projects : [p, ...s.projects],
    currentId: p.id,
    view: 'project',
    tab: 'plan',
    selectedRoomId: null,
  }));
}

export function newProject(t: Dict) {
  openProject(emptyProject(t.untitled));
}

export function openSample() {
  const existing = getState().projects.find((p) => p.id === 'villa');
  openProject(existing ?? sampleVilla(getState().lang));
}

const TABS: { id: Tab; icon: string }[] = [
  { id: 'plan', icon: 'plan' },
  { id: 'd3', icon: 'cube' },
  { id: 'qty', icon: 'calc' },
  { id: 'design', icon: 'palette' },
  { id: 'ai', icon: 'chat' },
];

function Workspace({ t, lang }: { t: Dict; lang: Lang }) {
  const p = useApp((s) => currentProject(s));
  const tab = useApp((s) => s.tab);
  const settings = useApp((s) => s.settings);
  const planFile = useApp((s) => (p ? s.planFiles[p.id] : undefined));
  const fileRef = useRef<HTMLInputElement>(null);
  const [editName, setEditName] = useState(false);
  const total = useMemo(() => (p ? takeoff(p, settings).total : 0), [p, settings]);
  if (!p) return null;

  const aiRead = () => {
    if (planFile) ask(t.ai.readPlanPrompt, [planFile]);
    else fileRef.current?.click();
  };

  return (
    <div className="flex h-[100dvh] flex-col">
      <header className="flex flex-none items-center gap-2 border-b border-white/5 bg-[#0b0f16]/90 px-2 py-2 backdrop-blur-xl">
        <button type="button" aria-label={t.common.back} onClick={() => setState({ view: 'home' })} className="flex size-11 items-center justify-center rounded-xl text-soft hover:bg-white/5">
          <span className="rtl:-scale-x-100"><Icon name="back" /></span>
        </button>
        <div className="min-w-0 flex-1">
          {editName ? (
            <input autoFocus className="input h-10 w-full" defaultValue={p.name} onBlur={(e) => { setState((s) => ({ projects: s.projects.map((x) => (x.id === p.id ? { ...x, name: e.target.value || x.name } : x)) })); setEditName(false); }} />
          ) : (
            <button type="button" onClick={() => setEditName(true)} className="block max-w-full truncate text-start text-[17px] font-bold">{p.name}</button>
          )}
          <div className="num truncate text-xs text-muted"><bdi>{totalArea(p).toFixed(1)} m²</bdi> · {p.rooms.length} {t.rooms} · <bdi>{money(total, settings.currency, lang)}</bdi></div>
        </div>
        <Btn icon="gear" label={t.common.settings} onClick={() => setState({ showSettings: true })} />
      </header>

      <div className="flex min-h-0 flex-1">
      <nav aria-label="Sections" className="hidden w-[92px] flex-none flex-col gap-1 border-e border-white/5 bg-[#0b0f16] p-2 lg:flex">
        {TABS.map(({ id, icon }) => {
          const on = id === tab;
          return (
            <button key={id} type="button" aria-current={on ? 'page' : undefined} onClick={() => setState({ tab: id })} title={t.tabs[id]}
              className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl text-xs font-semibold transition-colors ${on ? 'bg-[#f0a63a]/15 text-[#ffcf7a] ring-1 ring-[#f0a63a]/40' : 'text-muted hover:bg-white/5 hover:text-text'}`}>
              <Icon name={icon} size={22} />
              {t.tabs[id]}
            </button>
          );
        })}
      </nav>
      <main className="relative min-h-0 min-w-0 flex-1">
        <Suspense fallback={<div className="flex h-full items-center justify-center text-muted">{t.common.loading}</div>}>
          {tab === 'plan' && <PlanEditor p={p} t={t} onAiRead={aiRead} />}
          {tab === 'd3' && <View3D p={p} t={t} lang={lang} />}
          {tab === 'qty' && <div className="h-full overflow-y-auto" data-lenis-prevent><Quantities p={p} t={t} lang={lang} /></div>}
          {tab === 'design' && <DesignStudio p={p} t={t} />}
          {tab === 'ai' && <Assistant p={p} t={t} />}
        </Suspense>
        <input ref={fileRef} type="file" accept="application/pdf,image/*" className="hidden"
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) ask(t.ai.readPlanPrompt, [await fileToAi(f)]); }} />
      </main>
      </div>

      <nav aria-label="Sections" className="flex-none border-t lg:hidden border-white/5 bg-[#0b0f16]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map(({ id, icon }) => {
            const on = id === tab;
            return (
              <li key={id}>
                <button type="button" aria-current={on ? 'page' : undefined} onClick={() => setState({ tab: id })}
                  className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold ${on ? 'text-[#ffcf7a]' : 'text-muted'}`}>
                  {on && <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-full bg-[#f0a63a] shadow-[0_0_12px_2px_rgba(240,166,58,.6)]" />}
                  <Icon name={icon} size={22} />
                  {t.tabs[id]}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** In the Android app, links must replace the page so the system opens them in the browser. */
export const extTarget = () => ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ? undefined : '_blank');

function SettingsModal({ t, lang }: { t: Dict; lang: Lang }) {
  const keys = useApp((s) => s.keys);
  const provider = useApp((s) => s.provider);
  const [pv, setPv] = useState<ProviderPick>(provider);
  const [k, setK] = useState<Partial<Record<ProviderId, string>>>(keys);
  const close = () => setState({ showSettings: false });
  const save = () => {
    const clean = Object.fromEntries(Object.entries(k).map(([a, b]) => [a, (b ?? '').trim()]).filter(([, b]) => b)) as Partial<Record<ProviderId, string>>;
    setState({ keys: clean, provider: pv, showSettings: false });
  };
  const choice = (id: ProviderPick, title: string, note: string, badge?: { text: string; free: boolean }) => (
    <button key={id} type="button" aria-pressed={pv === id} onClick={() => setPv(id)}
      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-start ${pv === id ? 'bg-[#f0a63a]/15 ring-2 ring-[#f0a63a]' : 'bg-white/[0.04] ring-1 ring-white/10'}`}>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block text-xs text-muted">{note}</span>
      </span>
      {badge && <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${badge.free ? 'bg-[#7ee2b8]/20 text-[#7ee2b8]' : 'bg-white/10 text-soft'}`}>{badge.text}</span>}
    </button>
  );
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="set-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center" onClick={close}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#121722] p-5" onClick={(e) => e.stopPropagation()} data-lenis-prevent>
        <div className="mb-4 flex items-center justify-between">
          <h2 id="set-title" className="text-xl font-bold">{t.common.settings}</h2>
          <Btn icon="close" label={t.common.close} onClick={close} />
        </div>
        <Field label={t.common.language}><LangSwitch lang={lang} /></Field>

        <h3 className="mt-6 mb-2 font-semibold">{t.ai.keyTitle}</h3>
        <div className="grid gap-2">
          {choice('auto', t.ai.auto, t.ai.autoNote)}
          {PROVIDERS.map((p) => choice(p.id, p.name, p.id === 'gemini' ? t.ai.geminiNote : p.id === 'claude' ? t.ai.claudeNote : !p.needsKey ? t.ai.noKeyNeeded : p.models[0], { text: p.free ? t.ai.free : t.ai.paid, free: p.free }))}
        </div>

        <div className="mt-5 grid gap-4">
          {PROVIDERS.filter((p) => p.needsKey).map((p) => (
            <div key={p.id} className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  <span className={`size-2.5 rounded-full ${k[p.id] ? 'bg-[#7ee2b8]' : 'bg-white/20'}`} aria-hidden="true" />
                  {t.ai.keyFor} {p.name}
                </span>
                {p.keyUrl && <a href={p.keyUrl} target={extTarget()} rel="noopener noreferrer" className="rounded-lg px-2 py-1 text-sm font-semibold text-[#ffcf7a] underline-offset-4 hover:underline">{p.free ? t.ai.getKey : 'console.anthropic.com'} ↗</a>}
              </div>
              <input className="input w-full" type="password" autoComplete="off" value={k[p.id] ?? ''} onChange={(e) => setK({ ...k, [p.id]: e.target.value })} placeholder={p.placeholder} dir="ltr" aria-label={`${t.ai.keyFor} ${p.name}`} />
              {p.id === 'gemini' && <p className="mt-2 text-xs leading-relaxed text-muted">{t.ai.geminiHelp}</p>}
            </div>
          ))}
        </div>
        <div className="sticky bottom-0 mt-5 flex gap-2 bg-[#121722] pt-2">
          <Btn primary icon="check" className="flex-1" onClick={save}>{t.ai.save}</Btn>
          <Btn onClick={close}>{t.common.cancel}</Btn>
        </div>
      </div>
    </div>
  );
}
