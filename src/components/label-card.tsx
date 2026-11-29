import type { Label, Scenario, Step } from "@/lib/engine";

const R = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}R`;

// The strategy's "shelf-life label": the thing a trader actually reads.
export function LabelCard({ sc, step, lab, final, showFinal }: {
  sc: Scenario; step: Step; lab: Label;
  final: { naive: number; stop: number; bb: number }; showFinal: boolean;
}) {
  const tone = lab.verdict === "FRESH" ? "text-fresh" : lab.verdict === "EXPIRED" ? "text-stamp" : "text-ink";
  return (
    <aside className="slab relative overflow-hidden" aria-live="polite">
      <div className="bg-ink px-5 py-3 text-label">
        <div className="narrow text-2xl font-black leading-none">{sc.name}</div>
        <div className="mt-1 font-mono text-xs opacity-80">{sc.market}</div>
      </div>
      <div className="px-5 pb-5 pt-4">
        <div className="flex items-end justify-between gap-3 border-b-4 border-ink pb-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Chance the edge is still alive</div>
            <div className={`wide tnum text-6xl font-black leading-none ${tone}`}>{Math.round(step.pAlive * 100)}%</div>
          </div>
          <span key={lab.verdict} className={`stamp stamp-anim text-xl ${tone}`}>{lab.verdict}</span>
        </div>

        <dl className="mt-3 divide-y-2 divide-ink/15 font-mono text-sm">
          <Row k="Best before" v={lab.bestBefore === null ? "not yet" : `trade #${lab.bestBefore}`} strong={lab.bestBefore !== null} />
          <Row k="Edge now (per trade)" v={`${step.edge >= 0 ? "+" : "−"}${Math.abs(step.edge).toFixed(2)}R`} />
          <Row k="Position size" v={step.size === 0 ? "benched · paper only" : `${Math.round(step.size * 100)}% of normal`} />
          <Row k="Trade" v={`#${step.i + 1} of ${sc.n}`} />
        </dl>

        <ul className="mt-4 space-y-1.5 text-[15px] leading-snug">
          {lab.lines.map((l) => (
            <li key={l} className="flex gap-2"><span className="font-black">→</span><span>{l}</span></li>
          ))}
        </ul>

        {showFinal && (
          <div className="mt-5 border-2 border-ink bg-paper p-3">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">After {sc.n} trades</div>
            <div className="mt-1 grid grid-cols-3 gap-2 text-center">
              <Final t="Left alone" v={final.naive} />
              <Final t="Stop-loss" v={final.stop} />
              <Final t="Quantro" v={final.bb} hero />
            </div>
          </div>
        )}
      </div>
      <div className="perf bg-card" />
    </aside>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="text-muted">{k}</dt>
      <dd className={`tnum text-right font-bold ${strong ? "bg-label px-1" : ""}`}>{v}</dd>
    </div>
  );
}

function Final({ t, v, hero }: { t: string; v: number; hero?: boolean }) {
  return (
    <div className={hero ? "bg-ink px-1 py-1.5 text-label" : "py-1.5"}>
      <div className="text-[11px] font-bold">{t}</div>
      <div className={`wide tnum text-xl font-black ${!hero && v < 0 ? "text-stamp" : ""}`}>{R(v)}</div>
    </div>
  );
}
