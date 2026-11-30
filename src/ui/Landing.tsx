import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { LangSwitch, newProject, openProject, openSample } from '../App';
import type { Dict, Lang } from '../i18n';
import { totalArea } from '../model/geometry';
import { sampleVilla } from '../model/sample';
import { setState, useApp } from '../store';
import { Btn, Icon } from './kit';

gsap.registerPlugin(ScrollTrigger);
const House3D = lazy(() => import('../three/House3D'));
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

export default function Landing({ t, lang }: { t: Dict; lang: Lang }) {
  const projects = useApp((s) => s.projects);
  const [confirming, setConfirming] = useState<string | null>(null);
  const demo = useMemo(() => sampleVilla(lang), [lang]);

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
      gsap.from('[data-hero] > *', { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08 });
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

  return (
    <div className="min-h-screen overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#0b0f16]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <div className="flex flex-1 items-center gap-2.5 text-lg font-extrabold"><Logo /> {t.app}</div>
          <LangSwitch lang={lang} />
          <Btn icon="gear" label={t.common.settings} onClick={() => setState({ showSettings: true })} />
        </div>
      </header>

      <section className="relative isolate">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_10%,rgba(240,166,58,.22),transparent),radial-gradient(50%_50%_at_0%_30%,rgba(90,120,255,.15),transparent)]" />
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-10 pb-12 lg:grid-cols-2 lg:pt-16">
          <div data-hero>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#f0a63a]/30 bg-[#f0a63a]/10 px-3 py-1.5 text-sm text-[#ffcf7a]"><Icon name="sparkle" size={16} /> {t.tagline}</div>
            <h1 className="mt-5 text-[42px] leading-[1.08] font-extrabold tracking-tight sm:text-6xl">
              {t.heroA}{' '}
              <span className="bg-gradient-to-l from-[#ffd98f] via-[#f0a63a] to-[#ff8a5c] bg-clip-text text-transparent">{t.heroB}</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-soft">{t.heroSub}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Btn primary icon="plus" className="min-h-[52px] px-6 text-base" onClick={() => newProject(t)}>{t.start}</Btn>
              <Btn icon="eye" className="min-h-[52px] px-6 text-base" onClick={() => openSample()}>{t.openSample}</Btn>
            </div>
          </div>
          <div className="relative">
            <div aria-hidden="true" className="absolute -inset-6 -z-10 rounded-[48px] bg-[radial-gradient(closest-side,rgba(240,166,58,.25),transparent)] blur-2xl" />
            <div className="overflow-hidden rounded-[28px] border border-white/10 shadow-2xl">
              <Suspense fallback={<div className="h-[380px] animate-pulse bg-white/5" />}>
                <House3D p={demo} opts={{ roof: true, labels: false, furniture: true, autoRotate: true, site: true, time: 'sunset', view: 'persp' }} className="h-[340px] sm:h-[420px]" />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold">{t.projects}</h2>
          <Btn icon="plus" onClick={() => newProject(t)}>{t.newProject}</Btn>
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
