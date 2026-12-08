'use client';

import { useInView, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Data: a 10,000-credit balance, two tasks already on the schedule,   */
/* and the new one the person just asked for                           */
/* ------------------------------------------------------------------ */

type Key = 'heavy' | 'over' | 'light';
type Task = {
  label: string;
  title: string;
  daily?: boolean;
  perDay: number; // runs on a weekday
  sched: string;
  first: string;
  cr: number; // credits per run
  msg: string;
  slower?: { perDay: number; sched: string };
};

const TASKS: Record<Key, Task> = {
  heavy: {
    label: 'Heavy',
    title: 'Competitor pricing watch',
    perDay: 1,
    sched: 'Weekdays · 8:00 AM',
    first: 'tomorrow, 8:00 AM',
    cr: 250,
    msg: 'Every weekday at 8am, check our 3 competitors’ pricing pages and summarize what changed.',
  },
  over: {
    label: 'Over limit',
    title: 'Lead enrichment',
    perDay: 6,
    sched: 'Every 2h · weekdays',
    slower: { perDay: 3, sched: 'Every 4h · weekdays' },
    first: 'tomorrow, 8:00 AM',
    cr: 70,
    msg: 'Every 2 hours on weekdays, enrich new CRM leads with data from our 3 providers.',
  },
  light: {
    label: 'Light',
    title: 'Morning AI digest',
    daily: true,
    perDay: 1,
    sched: 'Daily · 7:00 AM',
    first: 'tomorrow, 7:00 AM',
    cr: 30,
    msg: 'Send me a short AI news digest every morning at 7.',
  },
};
const ORDER: Key[] = ['heavy', 'over', 'light'];
const SCHEDULED = [
  { name: 'Inbox triage', cr: 40, runsOn: () => true },
  { name: 'Weekly report', cr: 300, runsOn: (weekday: number) => weekday === 1 },
];
const BALANCE = 10000;
const LIGHT = 0.1; // a task under 10% of the balance schedules itself
const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
const dayLabel = (d: number) => (8 + d <= 31 ? `Dec ${8 + d}` : `Jan ${8 + d - 31}`);

/** Thirty days from tomorrow (Tue, Dec 8): what the schedule spends, and the day the balance runs dry. */
function forecast(t: Task, slower: boolean) {
  const perDay = slower && t.slower ? t.slower.perDay : t.perDay;
  let other = 0;
  let task = 0;
  let runs = 0;
  let covered = 0;
  let spent = 0;
  let outDay = -1;
  const otherRuns = SCHEDULED.map(() => 0);
  for (let d = 0; d < 30; d++) {
    const weekday = (2 + d) % 7;
    SCHEDULED.forEach((o, i) => {
      if (!o.runsOn(weekday)) return;
      other += o.cr;
      spent += o.cr;
      otherRuns[i]++;
    });
    const today = t.daily ? 1 : weekday === 0 || weekday === 6 ? 0 : perDay;
    for (let k = 0; k < today; k++) {
      runs++;
      task += t.cr;
      spent += t.cr;
      if (spent <= BALANCE) covered++;
      else if (outDay < 0) outDay = d;
    }
  }
  const total = other + task;
  const over = total > BALANCE;
  return {
    other,
    task,
    total,
    runs,
    covered,
    over,
    outDay,
    otherRuns,
    light: task / BALANCE <= LIGHT,
    tone: over ? ('over' as const) : total / BALANCE <= 0.6 ? ('ok' as const) : ('warn' as const),
    sched: slower && t.slower ? t.slower.sched : t.sched,
  };
}

/* ------------------------------------------------------------------ */
/* Motion helpers                                                      */
/* ------------------------------------------------------------------ */

type Nums = { other: number; task: number; span: number };
const EMPTY: Nums = { other: 0, task: 0, span: BALANCE };

/** Tweens the bar's numbers together, so the widths and the figures always agree. */
function useTween() {
  const reduce = useReducedMotion();
  const [n, setN] = useState<Nums>(EMPTY);
  const cur = useRef<Nums>(EMPTY);
  const raf = useRef(0);
  const to = useCallback(
    (target: Nums, ms: number) => {
      cancelAnimationFrame(raf.current);
      if (reduce || ms === 0) {
        cur.current = target;
        setN(target);
        return;
      }
      const from = cur.current;
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - k, 3);
        const mix = (a: number, b: number) => a + (b - a) * e;
        cur.current = { other: mix(from.other, target.other), task: mix(from.task, target.task), span: mix(from.span, target.span) };
        setN(cur.current);
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [reduce],
  );
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return [n, to] as const;
}

/** Text that swaps with a short blur, so a changed status reads as the same line updating. */
function Swap({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <span key={id} className={cn('tc-swap', className)}>
      {children}
    </span>
  );
}

/** The agent's pass before it answers: what it's checking, then how long it took. */
function Thinking({ live }: { live: boolean }) {
  const steps = ['Reading the schedule', 'Pricing each run', 'Counting your other tasks'];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!live) return;
    setI(0);
    const id = window.setInterval(() => setI((n) => Math.min(n + 1, steps.length - 1)), 460);
    return () => window.clearInterval(id);
  }, [live, steps.length]);
  return (
    <div className="flex h-5 items-center gap-2 text-[13px] text-[var(--tc-mute)]" aria-live="polite">
      <span aria-hidden className={cn('size-1.5 rounded-full bg-[var(--tc-faint)] transition-opacity duration-200', live ? 'tc-breathe' : 'opacity-60')} />
      {live ? <Swap id={`s${i}`} className="tc-shimmer">{steps[i]}</Swap> : <Swap id="done">Thought for 2s</Swap>}
    </div>
  );
}

function Check() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--tc-green)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path className="tc-draw" d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* The demo                                                            */
/* ------------------------------------------------------------------ */

type View = {
  key: Key;
  slower: boolean;
  open: boolean;
  done: 'ok' | 'no' | null;
  hover: string | null;
  press: string | null;
  typed: string;
  sent: boolean;
  thinking: boolean;
  card: boolean;
  ready: boolean;
};
const FRESH: Omit<View, 'key'> = { slower: false, open: false, done: null, hover: null, press: null, typed: '', sent: true, thinking: false, card: true, ready: false };
type Cursor = { x: number; y: number; on: boolean; down: boolean };

export function TaskCost() {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const spots = useRef<Record<string, HTMLElement | null>>({});
  const inView = useInView(root, { once: true, amount: 0.35 });
  const [v, setV] = useState<View>({ key: 'heavy', ...FRESH, sent: false, card: false });
  const [auto, setAuto] = useState(true);
  const [cur, setCur] = useState<Cursor>({ x: 0, y: 0, on: false, down: false });
  const [n, tween] = useTween();
  const timers = useRef<number[]>([]);
  const set = (patch: Partial<View>) => setV((p) => ({ ...p, ...patch }));
  const spot = (k: string) => (el: HTMLElement | null) => {
    spots.current[k] = el;
  };

  const t = TASKS[v.key];
  const m = forecast(t, v.slower);

  // the figures count up with the bar's reveal, and ease over when the frequency changes
  const first = useRef(true);
  useEffect(() => {
    if (!v.ready) {
      tween({ ...EMPTY }, 0);
      first.current = true;
      return;
    }
    tween({ other: m.other, task: m.task, span: Math.max(BALANCE, m.total) }, first.current ? 700 : 500);
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.ready, v.key, v.slower]);

  /* ---------------- the auto demo: a cursor types, sends, reads, decides ---------------- */

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const pointAt = (k: string) => {
    const el = spots.current[k];
    const box = root.current?.getBoundingClientRect();
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    const fx = k.startsWith('opt') ? 0.25 : 0.55;
    setCur({ x: r.left - box.left + r.width * fx, y: r.top - box.top + r.height * 0.55, on: true, down: false });
  };
  const tap = (k: string, fn: () => void) => {
    set({ press: k });
    setCur((c) => ({ ...c, down: true }));
    later(150, () => {
      set({ press: null });
      setCur((c) => ({ ...c, down: false }));
      fn();
    });
  };

  const play = (k: Key) => {
    clear();
    const task = TASKS[k];
    let at = 0;
    const step = (dt: number, fn: () => void) => {
      at += reduce ? Math.min(dt, 40) : dt;
      later(at, fn);
    };
    step(0, () => {
      setV({ key: k, ...FRESH, sent: false, card: false });
      const box = root.current?.getBoundingClientRect();
      if (box) setCur({ x: box.width * 0.72, y: box.height - 40, on: false, down: false });
    });
    step(300, () => pointAt('composer'));
    for (let i = 1; i <= task.msg.length; i++) step(i === 1 ? 600 : 22, () => set({ typed: task.msg.slice(0, i) }));
    step(200, () => pointAt('send'));
    step(850, () => tap('send', () => set({ sent: true, typed: '', thinking: true })));
    step(1400, () => set({ thinking: false, card: true }));
    step(650, () => set({ ready: true }));
    if (k === 'heavy') {
      step(1500, () => pointAt('details'));
      step(850, () => tap('details', () => set({ open: true })));
      step(1800, () => pointAt('first'));
    }
    if (k === 'over') {
      step(1800, () => pointAt('opt-slower'));
      step(850, () => set({ hover: 'opt-slower' }));
      step(400, () => tap('opt-slower', () => set({ slower: true, hover: null })));
      step(1700, () => pointAt('first'));
    }
    if (k === 'light') {
      step(1400, () => pointAt('undo'));
      step(2600, () => play(ORDER[0]));
      return;
    }
    step(800, () => set({ hover: 'first' }));
    step(1100, () => tap('first', () => set({ done: 'ok', hover: null })));
    step(2800, () => play(ORDER[(ORDER.indexOf(k) + 1) % ORDER.length]));
  };

  const startAuto = (k: Key) => {
    setAuto(true);
    play(k);
  };
  const stopAuto = (patch?: Partial<View>) => {
    clear();
    setAuto(false);
    setCur((c) => ({ ...c, on: false }));
    setV((p) => ({ ...p, typed: '', sent: true, thinking: false, card: true, press: null, hover: null, ...patch }));
    later(250, () => set({ ready: true }));
  };
  // anything the person does by hand ends the tour and stays where they left it
  const byHand = (fn: () => void) => () => {
    if (auto) stopAuto();
    fn();
  };

  useEffect(() => {
    if (inView) later(400, () => play('heavy'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);
  useEffect(() => clear, []);

  /* ---------------- what the card shows ---------------- */

  const short = Math.max(0, n.other + n.task - BALANCE);
  // the bar is drawn from the final forecast and only ever clipped, so it moves on the compositor
  const span = Math.max(BALANCE, m.total);
  const P = (x: number) => (x / span) * 100;
  const o = P(m.other);
  const u = P(Math.min(m.total, BALANCE));
  const b = P(BALANCE);
  // a 2px seam between parts, so each reads as its own piece without an outline
  const clip = (l: number, r: number) => `inset(0 calc(${100 - r}% + ${r < 99.9 ? 1 : 0}px) 0 calc(${l}% + ${l > 0.1 ? 1 : 0}px))`;
  const committed = (m.light && v.done !== 'no') || v.done === 'ok';
  const state = (k: string) => cn(v.hover === k && 'is-hover', v.press === k && 'is-press');
  const pending = !v.done && !m.light;
  const typing = auto && !v.sent;

  const legend = [
    { cls: 'bg-[var(--tc-other)]', label: 'Scheduled', val: fmt(n.other) },
    { cls: committed ? 'bg-[var(--tc-blue)]' : 'tc-pending', label: 'This task', val: fmt(Math.round(n.task / 10) * 10) },
    m.over ? { cls: 'tc-short', label: 'Short', val: fmt(short) } : { cls: 'bg-[var(--tc-track)]', label: 'Left', val: fmt(Math.max(0, BALANCE - n.other - n.task)) },
  ];

  const asked = forecast(t, false);
  const slower = forecast(t, true);
  const options = t.slower
    ? [
        {
          key: 'opt-asked',
          label: 'Every 2 hours, as asked',
          sub: `Pauses ${dayLabel(asked.outDay)} when credits run out`,
          tag: `${asked.covered} of ${asked.runs} runs`,
          bad: true,
          on: !v.slower,
        },
        { key: 'opt-slower', label: 'Every 4 hours', sub: 'Every run fits your balance', tag: `Leaves ${fmt(BALANCE - slower.total)}`, bad: false, on: v.slower },
      ]
    : [];

  const status = m.over ? `Pauses ${dayLabel(m.outDay)}, out of credits` : `Leaves ${fmt(BALANCE - m.total)} credits`;
  const doneNote = m.over ? `Scheduled · pauses ${dayLabel(m.outDay)} if credits run out` : `Scheduled · first run ${t.first}`;

  return (
    <div ref={root} className="tc relative flex h-[890px] w-full flex-col items-center overflow-hidden bg-[var(--tc-page)] text-[13px] text-[var(--tc-ink)] antialiased sm:h-[780px]">
      {/* the conversation sits on the composer; if it ever runs taller than the stage, the top fades instead of cutting */}
      <div className="tc-feed flex min-h-0 w-full max-w-[600px] flex-1 flex-col justify-end gap-3.5 overflow-hidden px-4 pb-4 pt-8 sm:px-10">
        {v.sent ? (
          <div className="tc-rise tc-bubble max-w-[380px] self-end rounded-[18px] bg-[var(--tc-bubble)] px-3.5 py-[9px] text-[14px] leading-[1.45]">{t.msg}</div>
        ) : null}

        {v.sent ? <Thinking live={v.thinking} /> : null}

        {v.card ? (
          <>
            <p className="tc-rise -mt-1.5 text-[14px]">{m.light ? 'Done. It’s a light task, so it didn’t need your approval.' : 'Before I schedule it, here’s what it will use.'}</p>

            <section aria-label="Approve scheduled task" className="tc-rise tc-card rounded-[18px] bg-[var(--tc-card)] p-4 [animation-delay:80ms]">
              <div className={cn('transition-opacity duration-300 ease-out', v.done === 'no' && 'opacity-40')}>
                <div className="flex items-center justify-between gap-3 text-[var(--tc-mute)]">
                  <span className="flex min-w-0 items-center gap-[7px]">
                    <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0">
                      <circle cx="12" cy="12" r="8.5" />
                      <path d="M12 7.5V12l3 2" />
                    </svg>
                    <span className="truncate">{t.title}</span>
                  </span>
                  <Swap id={m.sched} className="shrink-0 whitespace-nowrap">
                    {m.sched}
                  </Swap>
                </div>

                <div className="mt-3.5 flex flex-wrap items-baseline gap-x-[7px] gap-y-1">
                  <span className="text-[30px] font-semibold leading-9 tracking-[-0.025em] tabular-nums">{fmt(Math.round(n.task / 10) * 10)}</span>
                  <span className="text-[var(--tc-mute)]">credits · next 30 days</span>
                  <Swap id={`${m.covered}-${m.runs}`} className="ml-auto whitespace-nowrap text-[var(--tc-mute)] tabular-nums">
                    {m.over ? `${m.covered} of ${m.runs} runs fit` : `${m.runs} runs · ${t.cr} each`}
                  </Swap>
                </div>

                {/* the bar: scheduled, this task (striped while it's only a forecast, solid once approved), the room left, and what falls short */}
                <div aria-hidden className="relative mt-[26px]">
                  <div className={cn('tc-reveal relative h-4 overflow-hidden rounded-[6px]', v.ready ? 'is-on' : '')}>
                    <span className="tc-part absolute inset-0 bg-[var(--tc-other)]" style={{ clipPath: clip(0, o) }} />
                    <span className="tc-part tc-pending absolute inset-0" style={{ clipPath: clip(o, u) }} />
                    <span className="tc-commit absolute inset-0 bg-[var(--tc-blue)]" style={{ clipPath: clip(o, committed ? u : o) }} />
                    <span className="tc-part absolute inset-0 bg-[var(--tc-track)]" style={{ clipPath: clip(u, b) }} />
                    <span className="tc-part tc-short absolute inset-0" style={{ clipPath: clip(b, m.over ? 100 : b) }} />
                  </div>
                  <span
                    className="absolute -bottom-1 -top-5 w-px bg-[var(--tc-ink)] transition-opacity duration-200 ease-out"
                    style={{ left: `calc(${b}% - 0.5px)`, opacity: m.over && v.ready ? 1 : 0 }}
                  >
                    <span className="absolute right-1.5 top-0 whitespace-nowrap text-[12px] leading-[14px] text-[var(--tc-mute)]">{fmt(BALANCE)} balance</span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[var(--tc-mute)]">
                  {legend.map((l) => (
                    <span key={l.label} className="flex shrink-0 items-center gap-[7px] whitespace-nowrap">
                      <span className={cn('block size-2.5 rounded-[3px] transition-colors duration-300', l.cls)} />
                      {l.label} <span className="text-[var(--tc-ink)] tabular-nums">{l.val}</span>
                    </span>
                  ))}
                  <button
                    ref={spot('details')}
                    type="button"
                    onClick={byHand(() => set({ open: !v.open }))}
                    aria-expanded={v.open}
                    className={cn('tc-btn tc-txt ml-auto h-7 gap-1 rounded-[7px] pl-2.5 pr-2', state('details'))}
                  >
                    Breakdown
                    <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cn('transition-transform duration-200 ease-out', v.open && 'rotate-180')}>
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </div>

                <div className={cn('tc-fold grid', v.open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                  <div className="min-h-0 overflow-hidden">
                    <div className="flex flex-col gap-2.5 pt-4">
                      <Row swatch={committed ? 'bg-[var(--tc-blue)]' : 'tc-pending'} name="This task" sub={`${m.runs} runs × ${t.cr}`} val={fmt(m.task)} strong />
                      {SCHEDULED.map((o, i) => (
                        <Row key={o.name} swatch="bg-[var(--tc-other)]" name={o.name} sub={`${m.otherRuns[i]} runs × ${o.cr}`} val={fmt(m.otherRuns[i] * o.cr)} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {options.length && !v.done ? (
                <div role="radiogroup" aria-label="How to run it" className="mt-4 flex flex-col gap-1.5">
                  {options.map((o) => (
                    <button
                      key={o.key}
                      ref={spot(o.key)}
                      type="button"
                      role="radio"
                      aria-checked={o.on}
                      onClick={byHand(() => set({ slower: o.key === 'opt-slower' }))}
                      className={cn('tc-opt', o.on && 'on', state(o.key))}
                    >
                      <span className="tc-radio" />
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="truncate font-medium">{o.label}</span>
                        {/* on a phone the tag takes the second line; the footer already says when it pauses */}
                        <span className="hidden truncate text-[12px] text-[var(--tc-mute)] sm:block">{o.sub}</span>
                        <span className={cn('truncate text-[12px] tabular-nums sm:hidden', o.bad ? 'text-[var(--tc-red-ink)]' : 'text-[var(--tc-mute)]')}>{o.tag}</span>
                      </span>
                      <span className={cn('hidden shrink-0 pl-2 text-[12px] tabular-nums sm:block', o.bad ? 'text-[var(--tc-red-ink)]' : 'text-[var(--tc-mute)]')}>{o.tag}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {/* footer: one status, then the actions; on a phone the buttons drop to their own row */}
              <div className="mt-[18px] flex min-h-[34px] flex-wrap items-center gap-2">
                {pending ? (
                  <>
                    <span className="flex min-w-[12rem] flex-1 items-center gap-[9px] text-[var(--tc-soft)]">
                      <span className="tc-dot" data-tone={m.tone} />
                      <Swap id={status}>{status}</Swap>
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                      <button ref={spot('second')} type="button" onClick={byHand(() => set({ done: 'no', hover: null }))} className={cn('tc-btn tc-neu', state('second'))}>
                        Cancel
                      </button>
                      <button
                        ref={spot('first')}
                        type="button"
                        onClick={byHand(() => set({ done: 'ok', hover: null }))}
                        onMouseEnter={() => !auto && !v.done && set({ hover: 'first' })}
                        onMouseLeave={() => !auto && !v.done && set({ hover: null })}
                        className={cn('tc-btn tc-pri px-4 font-semibold', state('first'))}
                      >
                        Approve
                      </button>
                    </span>
                  </>
                ) : (
                  <>
                    <span key={`${v.done}-${m.light}`} className="tc-swap flex min-w-0 flex-1 items-center gap-2">
                      {v.done === 'no' ? (
                        <span className="text-[var(--tc-mute)]">Not scheduled</span>
                      ) : (
                        <>
                          <Check />
                          {m.light ? (
                            <span className="truncate">
                              Scheduled automatically <span className="text-[var(--tc-mute)]">· light task</span>
                            </span>
                          ) : (
                            <span className="truncate">{doneNote}</span>
                          )}
                        </>
                      )}
                    </span>
                    <button
                      ref={spot('undo')}
                      type="button"
                      onClick={byHand(() => set({ done: m.light && v.done !== 'no' ? 'no' : null }))}
                      className={cn('tc-btn tc-txt', state('undo'))}
                    >
                      Undo
                    </button>
                  </>
                )}
              </div>
            </section>
          </>
        ) : null}

        <div ref={spot('composer')} className="tc-composer flex min-h-12 items-center gap-2 rounded-[16px] bg-[var(--tc-card)] py-[7px] pl-4 pr-[7px]">
          <span className={cn('flex-1 text-[14px] leading-[1.45]', v.typed ? 'text-[var(--tc-ink)]' : 'text-[var(--tc-faint)]')}>
            {v.typed || (typing ? '' : 'Reply…')}
            {typing ? <span aria-hidden className="tc-caret" /> : null}
          </span>
          <button
            ref={spot('send')}
            type="button"
            aria-label="Send"
            className={cn('tc-btn size-8 shrink-0 rounded-full px-0', v.typed ? 'tc-pri' : 'tc-neu', state('send'))}
          >
            <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </div>
      </div>

      {/* the prototype's controls: the tour, and which task; replay lives in the caption like the other demos */}
      <div className="flex min-h-[64px] flex-none flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 pb-4 pt-1">
        <button type="button" aria-pressed={auto} onClick={() => (auto ? stopAuto() : startAuto(v.key))} className="tc-btn tc-txt h-8 gap-2 rounded-[8px] px-2.5">
          <span className={cn('block size-[7px] rounded-full transition-colors duration-300', auto ? 'bg-[var(--tc-blue)]' : 'bg-[var(--tc-dim)]')} />
          Auto demo
        </button>
        <div role="group" aria-label="Task" className="inline-flex rounded-[10px] bg-surface-3 p-0.5">
          {ORDER.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={v.key === k}
              onClick={() => {
                tween({ ...EMPTY }, 0);
                stopAuto({ ...FRESH, key: k });
              }}
              className="tc-btn tc-txt tc-seg h-7 rounded-[8px] px-3"
            >
              {TASKS[k].label}
            </button>
          ))}
        </div>
      </div>

      {/* the tour's pointer: the wrapper glides between targets, the arrow presses */}
      <div
        aria-hidden
        className="tc-cursor pointer-events-none absolute left-0 top-0 z-10"
        style={{ transform: `translate(${cur.x}px, ${cur.y}px)`, opacity: cur.on && auto ? 1 : 0 }}
      >
        <svg width="22" height="26" viewBox="0 0 22 26" style={{ transform: `scale(${cur.down ? 0.82 : 1})` }}>
          <path d="M3 2.5v18.2l4.6-4.4 2.9 6.6 3.1-1.4-2.9-6.5h6.4z" fill="#FFFFFF" stroke="#000000" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

function Row({ swatch, name, sub, val, strong }: { swatch: string; name: string; sub: string; val: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={cn('block size-2.5 shrink-0 rounded-[3px]', swatch)} />
      <span className={cn('truncate', strong ? 'text-[var(--tc-ink)]' : 'text-[var(--tc-soft)]')}>{name}</span>
      <span className="hidden whitespace-nowrap text-[var(--tc-faint)] sm:inline">{sub}</span>
      <span className="ml-auto tabular-nums">{val}</span>
    </div>
  );
}
