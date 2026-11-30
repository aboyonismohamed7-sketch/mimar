import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { newProject, openProject, openSample } from '../App';
import { ask } from '../ai/run';
import type { Dict, Lang } from '../i18n';
import { totalArea } from '../model/geometry';
import { emptyProject } from '../model/sample';
import { setState, useApp, type AiFile } from '../store';
import { Composer } from './Composer';
import { Btn, Icon } from './kit';

gsap.registerPlugin(ScrollTrigger);
const BlueprintScene = lazy(() => import('../three/BlueprintScene'));
const FEATURE_ICONS = ['upload', 'cube', 'calc', 'palette', 'chat', 'sparkle'];

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#lg)" />
      <path d="M8 23V13l8-5 8 5v10M12 23v-6h8v6" stroke="#1b1206" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffd98f" /><stop offset="1" stopColor="#e8962c" /></linearGradient></defs>
    </svg>
  );
}

export default function Landing({ t }: { t: Dict; lang: Lang }) {
  const projects = useApp((s) => s.projects);
  const [confirming, setConfirming] = useState<string | null>(null);
  const pick = useRef<(() => void) | null>(null);

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lenis = reduce ? null : new Lenis({ autoRaf: false });
    const raf = (time: number) => lenis?.raf(time * 1000);
    if (lenis) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(raf);
    }
    const ctx = gsap.context(() => {
      if (reduce) return;
      gsap.from('[data-hero] > *', { y: 28, opacity: 0, filter: 'blur(8px)', duration: 1.1, ease: 'power3.out', stagger: 0.12, delay: 0.2 });
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) =>
        gsap.from(el.children, { y: 34, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.07, scrollTrigger: { trigger: el, start: 'top 88%', once: true } }),
      );
    });
    return () => {
      ctx.revert();
      gsap.ticker.remove(raf);
      lenis?.destroy();
    };
  }, []);

  /** Anything sent from the home page starts a new project and opens the assistant. */
  const start = (text: string, files: AiFile[]) => {
    const plan = files.find((f) => f.kind === 'pdf' || f.kind === 'image');
    const name = plan ? plan.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 40) : text.split(/\s+/).slice(0, 5).join(' ').slice(0, 40) || t.untitled;
    openProject({ ...emptyProject(name), name });
    setState({ tab: 'ai' });
    ask(text, files);
  };

  return (
    <div className="min-h-screen overflow-x-clip">
      {/* First screen: a cinematic drawing table with the chat box on top, like a chat app. */}
      <section className="relative isolate flex min-h-[100dvh] flex-col">
        <Suspense fallback={<div className="absolute inset-0 -z-10 bg-[#070a12]" />}>
          <BlueprintScene className="absolute inset-0 -z-10" />
        </Suspense>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_50%_100%,rgba(7,10,18,.96),rgba(7,10,18,.55)_60%,transparent),linear-gradient(to_bottom,rgba(7,10,18,.7),transparent_25%)]" />

        <header className="flex items-center gap-3 px-4 pt-[max(.75rem,env(safe-area-inset-top))] pb-2">
          <div className="flex flex-1 items-center gap-2.5 text-lg font-extrabold"><Logo /> {t.app}</div>
          <Btn icon="gear" label={t.common.settings} className="border-white/15 bg-black/30 backdrop-blur" onClick={() => setState({ showSettings: true })} />
        </header>

        <div className="flex flex-1 flex-col justify-end px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:justify-center">
          <div data-hero className="mx-auto w-full max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#f0a63a]/30 bg-black/40 px-3 py-1.5 text-sm text-[#ffcf7a] backdrop-blur"><Icon name="sparkle" size={16} /> {t.tagline}</div>
            <h1 className="text-[40px] leading-[1.08] font-extrabold tracking-tight drop-shadow-[0_4px_30px_rgba(0,0,0,.9)] sm:text-6xl">
              <span className="bg-gradient-to-l from-[#fff3dc] via-[#ffd98f] to-[#f0a63a] bg-clip-text text-transparent">{t.home.hello}</span>
            </h1>
            <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-soft drop-shadow-[0_2px_12px_rgba(0,0,0,.9)]">{t.home.sub}</p>
            <div className="mt-5">
              <Composer t={t} big pickRef={pick} placeholder={t.home.placeholder} onSend={start} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.home.chips.map((c, i) => (
                <button key={c} type="button" onClick={() => (i === 0 ? pick.current?.() : start(c, []))}
                  className="min-h-10 rounded-full border border-white/12 bg-black/35 px-3.5 text-sm text-soft backdrop-blur transition-colors hover:border-[#f0a63a]/60 hover:text-text">{c}</button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{t.home.recent}</h2>
          <div className="flex gap-2">
            <Btn icon="eye" onClick={() => openSample()}>{t.openSample}</Btn>
            <Btn icon="plus" onClick={() => newProject(t)}>{t.newProject}</Btn>
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id} className="relative">
              <button type="button" onClick={() => openProject(p)} className="glass flex w-full items-center gap-3 rounded-2xl p-4 pe-14 text-start transition-transform hover:-translate-y-0.5">
                <div className="flex size-12 flex-none items-center justify-center rounded-xl bg-[#f0a63a]/15 text-[#ffcf7a]"><Icon name="plan" size={22} /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{p.name}</div>
                  <div className="num text-sm text-muted"><bdi>{totalArea(p).toFixed(0)} m²</bdi> · {p.rooms.length} {t.rooms}</div>
                </div>
              </button>
              <button type="button" aria-label={`${t.common.delete} ${p.name}`}
                onClick={() => { if (confirming === p.id) { setState((s) => ({ projects: s.projects.filter((x) => x.id !== p.id) })); setConfirming(null); } else setConfirming(p.id); }}
                className={`absolute end-2 top-1/2 flex h-11 -translate-y-1/2 items-center justify-center gap-1 rounded-xl px-3 text-sm font-semibold ${confirming === p.id ? 'bg-[#ff6b6b] text-white' : 'text-muted hover:bg-white/5 hover:text-[#ff8a8a]'}`}>
                <Icon name="trash" />{confirming === p.id && t.common.delete}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="mb-4 text-2xl font-bold">{t.home.more}</h2>
        <div data-reveal className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {t.features.map((f, i) => (
            <div key={f.t} className="glass relative overflow-hidden rounded-3xl p-5">
              <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f0a63a]/30 to-[#5a78ff]/20 text-[#ffcf7a]"><Icon name={FEATURE_ICONS[i]} size={24} /></div>
              <h3 className="text-lg font-bold">{f.t}</h3>
              <p className="mt-1.5 text-soft">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-10 pb-20">
        <h2 className="mb-6 text-3xl font-bold">{t.pricingTitle}</h2>
        <div data-reveal className="grid gap-4 md:grid-cols-2">
          <div className="glass flex flex-col rounded-3xl p-6">
            <h3 className="text-2xl font-bold">{t.free}</h3>
            <div className="mt-3 mb-5 text-4xl font-extrabold">$0</div>
            <ul className="flex flex-1 flex-col gap-2.5">{t.freeF.map((f) => <Feat key={f}>{f}</Feat>)}</ul>
            <Btn className="mt-6 min-h-12" onClick={() => newProject(t)}>{t.start}</Btn>
          </div>
          <div className="relative flex flex-col overflow-hidden rounded-3xl border border-[#f0a63a]/50 bg-gradient-to-b from-[#2a1d0a] to-[#121722] p-6 shadow-[0_20px_60px_-25px_rgba(240,166,58,.6)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-2xl font-bold">{t.pro}</h3>
              <span className="rounded-full bg-[#f0a63a] px-3 py-1 text-xs font-bold text-[#1b1206]">{t.popular}</span>
            </div>
            <div className="mt-3 mb-5 text-4xl font-extrabold">{t.proPrice} <span className="text-base font-normal text-muted">{t.perMonth}</span></div>
            <ul className="flex flex-1 flex-col gap-2.5">{t.proF.map((f) => <Feat key={f}>{f}</Feat>)}</ul>
            <Btn primary className="mt-6 min-h-12" onClick={() => openSample()}>{t.choose}</Btn>
          </div>
        </div>
      </section>
    </div>
  );
}

function Feat({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-soft">
      <span className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-[#f0a63a]/20 text-[#ffcf7a]"><Icon name="check" size={12} /></span>
      {children}
    </li>
  );
}
