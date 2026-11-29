"use client";

import { useEffect, useMemo, useState } from "react";
import { randomScenario, simulateTrades, run, POLICY } from "@/lib/engine";

const W = 1000, H = 260;

// "Can you tell when it died?" You watch a bot's P&L and pull the plug.
// Then we reveal the truth and when Quantro reacted.
export function SpotGame() {
  const [round, setRound] = useState(1);
  const [at, setAt] = useState(0);
  const [state, setState] = useState<"idle" | "live" | "done">("idle");
  const [plug, setPlug] = useState<number | null>(null);

  const sc = useMemo(() => randomScenario(round * 97 + 3, "decay"), [round]);
  const trades = useMemo(() => simulateTrades(sc), [sc]);
  const steps = useMemo(() => run(trades), [trades]);

  useEffect(() => {
    if (state !== "live") return;
    const id = setInterval(() => setAt((a) => {
      if (a >= sc.n - 1) { setState("done"); return a; }
      return a + 2;
    }), 40);
    return () => clearInterval(id);
  }, [state, sc.n]);

  const start = () => { setAt(0); setPlug(null); setState("live"); };
  const pull = () => { setPlug(at); setState("done"); };
  const next = () => { setRound((r) => r + 1); setAt(0); setPlug(null); setState("idle"); };

  const [lo, hi] = useMemo(() => {
    let lo = 0, hi = 0;
    for (const s of steps) { lo = Math.min(lo, s.naiveEq); hi = Math.max(hi, s.naiveEq); }
    return [lo - 3, hi + 3];
  }, [steps]);
  const x = (i: number) => 6 + (i / (sc.n - 1)) * (W - 12);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 12);
  const shown = state === "done" ? (plug ?? sc.n - 1) : at;
  const d = steps.slice(0, shown + 1).map((s, j) => `${j ? "L" : "M"}${x(s.i).toFixed(1)},${y(s.naiveEq).toFixed(1)}`).join("");

  const decay = sc.decayAt!;
  const detector = steps.find((s) => s.i >= POLICY.warmup && s.size <= 0.5 && s.i >= decay - 10)?.i ?? null;
  // score both on the same thing: R given back after the edge died
  const end = sc.n - 1;
  const early = plug !== null && plug < decay;
  const yours = early ? steps[decay].naiveEq - steps[plug!].naiveEq : steps[decay].naiveEq - steps[plug ?? end].naiveEq;
  const bb = steps[decay].bbEq - steps[end].bbEq;
  const done = state === "done";

  let verdict = "";
  if (done) {
    if (plug === null) verdict = "You never pulled it. You rode the dead bot all the way down.";
    else if (plug < decay) verdict = `Too early: you killed a bot that still worked, ${decay - plug} trades before it died.`;
    else if (yours <= bb) verdict = `Sharp: you gave back ${(bb - yours).toFixed(1)}R less than Quantro on this one. Now do it for 12 bots, around the clock, without ever pulling a healthy one early.`;
    else verdict = `You reacted ${plug - decay} trades after the edge died and gave back ${(yours - bb).toFixed(1)}R more than Quantro${detector !== null ? `, which started cutting size after ${detector - decay}` : ""}.`;
  }

  return (
    <div className="slab p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="narrow text-3xl font-black sm:text-4xl">Round {round}: when did this bot die?</h3>
        <span className="font-mono text-sm font-bold text-muted">trade #{shown + 1} / {sc.n}</span>
      </div>
      <p className="mt-1 text-muted">Its edge dies somewhere between trade 120 and 320. Pull the plug the moment you think it has.</p>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label="The bot's running profit and loss">
        <rect width={W} height={H} fill="#121212" />
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#fffdf7" strokeDasharray="4 6" opacity={0.3} />
        {done && (
          <>
            <rect x={x(decay)} width={W - x(decay)} height={H} fill="#d7261e" opacity={0.22} />
            <line x1={x(decay)} x2={x(decay)} y1={0} y2={H} stroke="#d7261e" strokeWidth={4} />
            <text x={x(decay) + 8} y={22} fill="#ff6a5f" fontWeight={800} fontSize={17}>edge died · #{decay}</text>
            {detector !== null && (
              <>
                <line x1={x(detector)} x2={x(detector)} y1={0} y2={H} stroke="#ffd60a" strokeWidth={4} />
                <text x={x(detector) + 8} y={46} fill="#ffd60a" fontWeight={800} fontSize={17}>Quantro · #{detector}</text>
              </>
            )}
            {plug !== null && (
              <>
                <line x1={x(plug)} x2={x(plug)} y1={0} y2={H} stroke="#fffdf7" strokeWidth={4} strokeDasharray="10 6" />
                <text x={x(plug) + 8} y={70} fill="#fffdf7" fontWeight={800} fontSize={17}>you · #{plug}</text>
              </>
            )}
          </>
        )}
        <path d={d} fill="none" stroke="#fffdf7" strokeWidth={3.5} strokeLinejoin="round" />
      </svg>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        {state === "idle" && <button onClick={start} className="press bg-label px-6 py-3 text-xl font-black">▶ Start the bot</button>}
        {state === "live" && (
          <button onClick={pull} className="press bg-stamp px-8 py-4 text-2xl font-black text-card">⏻ PULL THE PLUG</button>
        )}
        {done && (
          <>
            <div className="grid flex-1 grid-cols-2 gap-3 sm:max-w-md">
              <Score t={early ? "You walked away from" : "You gave back"} v={yours} />
              <Score t="Quantro gave back" v={bb} hero />
            </div>
            <button onClick={next} className="press bg-label px-5 py-3 text-lg font-black">Next bot →</button>
          </>
        )}
      </div>
      {done && <p className="mt-4 text-lg font-bold">{verdict}</p>}
    </div>
  );
}

function Score({ t, v, hero }: { t: string; v: number; hero?: boolean }) {
  return (
    <div className={`border-2 border-ink p-2 ${hero ? "bg-ink text-label" : "bg-card"}`}>
      <div className="text-xs font-bold">{t}</div>
      <div className="wide tnum text-2xl font-black">{v < 0 ? "−" : ""}{Math.abs(v).toFixed(1)}R</div>
    </div>
  );
}
