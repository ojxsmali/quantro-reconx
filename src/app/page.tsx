import { Lab } from "@/components/lab";
import { SpotGame } from "@/components/spot-game";
import evidence from "@/lib/evidence.json";

const R = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}R`;

export default function Home() {
  const [decay, healthy, comeback] = evidence.mc;
  const total = (k: "naive" | "stop" | "bb") => decay[k] + healthy[k] + comeback[k];
  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-20 sm:px-6">
      {/* top bar */}
      <header className="flex items-center justify-between border-b-4 border-ink py-4">
        <div className="flex items-baseline gap-3">
          <span className="wide text-xl font-black tracking-tight sm:text-2xl">Quantro</span>
          <span className="hidden font-mono text-xs font-bold text-muted sm:inline">by Team ReconX</span>
        </div>
        <nav className="flex gap-3 text-xs font-bold sm:gap-4 sm:text-sm">
          <a href="#lab" className="hover:underline">Lab</a>
          <a href="#game" className="hover:underline">Game</a>
          <a href="#how" className="hover:underline">How</a>
          <a href="#proof" className="hover:underline">Proof</a>
          <a href="/live" className="bg-label px-1.5 hover:underline">● Live</a>
        </nav>
      </header>

      {/* hero */}
      <section className="grid items-center gap-10 py-12 lg:grid-cols-[1.25fr_1fr] lg:py-16">
        <div>
          <p className="font-mono text-sm font-bold text-muted">Delta Exchange AlgoHub · Trading Bot + Trade Data</p>
          <h1 className="narrow mt-3 text-[clamp(52px,9vw,124px)] font-black leading-[0.86] tracking-tight">
            Every strategy has a <span className="whitespace-nowrap bg-label px-2">best&#8209;before</span> date.
          </h1>
          <p className="mt-6 max-w-xl text-xl leading-snug text-muted">
            Bots don&apos;t warn you when their edge dies. They keep trading, and you find out from the drawdown.
            Quantro watches every fill, puts a number on <b className="text-ink">&ldquo;is this still working?&rdquo;</b>,
            and turns the size down <i>before</i> the losses do the talking.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#lab" className="press bg-ink px-6 py-3 text-lg font-black text-label">Open the lab</a>
            <a href="#game" className="press bg-card px-6 py-3 text-lg font-black">Try to beat it</a>
            <a href="/live" className="press bg-label px-6 py-3 text-lg font-black">● On live Delta data</a>
          </div>
        </div>
        <HeroLabel />
      </section>

      {/* the problem in numbers */}
      <section className="grid gap-4 border-y-4 border-ink py-6 sm:grid-cols-3">
        <Fact n="87.7%" t="of individual F&O traders in India lost money in FY26 (SEBI)." />
        <Fact n={`${decay.delay} trades`} t="median time for Quantro to cut size after an edge dies." />
        <Fact n={`${(healthy.benchTime * 100).toFixed(1)}%`} t="of trades a healthy bot spends benched by mistake." />
      </section>

      <section id="lab" className="scroll-mt-6 pt-14">
        <SectionHead k="01 · The lab" t="One bot. Three ways to run it." s="Same trades, same luck. Black: left alone. Grey: a 10R drawdown stop. Green: Quantro sizing it. Press play and watch the label." />
        <Lab />
      </section>

      <section id="game" className="scroll-mt-6 pt-16">
        <SectionHead k="02 · The game" t="Think you'd notice?" s="Humans are terrible at this: a dead edge looks exactly like a bad week. Pull the plug when you think this bot died." />
        <SpotGame />
      </section>

      <section id="how" className="scroll-mt-6 pt-16">
        <SectionHead k="03 · How it works" t="Watch. Weigh. Throttle." s="No price prediction, no strategy writing, no backtest. Quantro only answers one question about a bot that's already live." />
        <div className="grid gap-5 md:grid-cols-3">
          <Step n="1" t="Watch every fill" b="Each closed trade's net result, in R, comes from Delta's fills and order APIs. Slippage and win rate are tracked beside it, so the label can explain itself." />
          <Step n="2" t="Weigh the evidence" b="Bayesian online changepoint detection keeps a probability for every possible break point. A fresh regime has to prove its edge again, which gives one number: P(edge alive)." />
          <Step n="3" t="Throttle, don't kill" b={`Size slides from 100% down to 0% as P(edge alive) falls from ${POLICY_TEXT}. At 0% the bot is benched: it keeps trading on paper, so it can win its size back.`} />
        </div>
      </section>

      <section id="proof" className="scroll-mt-6 pt-16">
        <SectionHead k="04 · Proof" t={`${(evidence.runs * 3).toLocaleString()} simulated bots.`} s="Three kinds of bot life, 1,000 seeded runs each, 500 trades per bot. Average final result in R (1R = the bot's risk per trade). Reproducible with scripts/evidence.ts." />
        <div className="slab overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead className="bg-ink text-label">
              <tr className="text-sm">
                <th className="px-4 py-3">What happens to the edge</th>
                <th className="px-4 py-3 text-right">Left alone</th>
                <th className="px-4 py-3 text-right">10R stop-loss</th>
                <th className="px-4 py-3 text-right">Quantro</th>
              </tr>
            </thead>
            <tbody className="tnum font-mono">
              {evidence.mc.map((m) => {
                const best = Math.max(m.naive, m.stop, m.bb);
                return (
                  <tr key={m.label} className="border-t-2 border-ink/15">
                    <td className="px-4 py-3 font-sans font-bold">{m.label}</td>
                    {[m.naive, m.stop, m.bb].map((v, j) => (
                      <td key={j} className={`px-4 py-3 text-right text-lg font-bold ${v === best ? "bg-label" : ""}`}>{R(v)}</td>
                    ))}
                  </tr>
                );
              })}
              <tr className="border-t-4 border-ink bg-paper">
                <td className="px-4 py-3 font-sans font-black">All three together</td>
                <td className="px-4 py-3 text-right text-lg font-black">{R(total("naive"))}</td>
                <td className="px-4 py-3 text-right text-lg font-black">{R(total("stop"))}</td>
                <td className="px-4 py-3 text-right text-lg font-black text-fresh">{R(total("bb"))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-3xl text-muted">
          The stop-loss looks fine when the edge dies, but it kills healthy bots on ordinary losing streaks and gives up
          {" "}{Math.round((1 - healthy.stop / healthy.naive) * 100)}% of their profit. Quantro keeps
          {" "}{Math.round((healthy.bb / healthy.naive) * 100)}% of a healthy bot&apos;s profit, and finishes best overall: first in two worlds, a close second in the third.
          Simulated data, not live results.
        </p>
      </section>

      <section className="pt-16">
        <SectionHead k="05 · Inside AlgoHub" t="Where it plugs in." s="It sits between the signal and the order, so it works for any bot: Delta's own, marketplace copies, or a trader's API script." />
        <div className="grid gap-5 md:grid-cols-2">
          <div className="slab p-5">
            <h4 className="narrow text-2xl font-black">Trading Bot</h4>
            <p className="mt-2 text-muted">Every running bot gets a shelf-life label and a live size multiplier. Benched bots keep running on paper. Re-promotion is automatic, or needs one tap if the trader prefers.</p>
          </div>
          <div className="slab p-5">
            <h4 className="narrow text-2xl font-black">Trade Data</h4>
            <p className="mt-2 text-muted">Fills, slippage and funding are the evidence. The label explains every cut in plain English: what changed, since when, and by how much.</p>
          </div>
        </div>
      </section>

      <footer className="mt-20 flex flex-wrap items-center justify-between gap-3 border-t-4 border-ink pt-5 text-sm">
        <span><b className="wide font-black">Quantro</b> · Team ReconX · built on APLISS, our entrepreneurship platform</span>
        <span className="text-muted">Algo Trading Innovation Challenge · Delta Exchange × Techfest, IIT Bombay · 2026</span>
      </footer>
    </main>
  );
}

const POLICY_TEXT = "75% to 35%";

function HeroLabel() {
  return (
    <div className="relative mx-auto w-full max-w-sm rotate-[1.5deg]">
      <div className="slab">
        <div className="bg-ink px-5 py-3 text-label">
          <div className="narrow text-2xl font-black">BTC perp mean-reversion</div>
          <div className="font-mono text-xs opacity-80">BTCUSD perpetual · 15m · live 500 trades</div>
        </div>
        <div className="space-y-2 px-5 py-4 font-mono text-sm">
          <div className="flex justify-between border-b-2 border-ink/15 pb-2"><span className="text-muted">Edge alive</span><b className="text-stamp">5%</b></div>
          <div className="flex justify-between border-b-2 border-ink/15 pb-2"><span className="text-muted">Best before</span><b className="bg-label px-1">trade #221</b></div>
          <div className="flex justify-between border-b-2 border-ink/15 pb-2"><span className="text-muted">Win rate</span><b>48% → 36%</b></div>
          <div className="flex justify-between"><span className="text-muted">Size</span><b>benched · paper</b></div>
        </div>
        <div className="perf bg-card" />
      </div>
      <span className="stamp stamp-anim absolute -bottom-7 right-0 bg-transparent text-3xl sm:-right-4 sm:text-4xl text-stamp" style={{ ["--rot" as string]: "-14deg" }}>
        EXPIRED
      </span>
    </div>
  );
}

function SectionHead({ k, t, s }: { k: string; t: string; s: string }) {
  return (
    <div className="mb-6">
      <div className="font-mono text-sm font-bold text-muted">{k}</div>
      <h2 className="narrow mt-1 text-5xl font-black leading-none tracking-tight sm:text-6xl">{t}</h2>
      <p className="mt-3 max-w-2xl text-lg text-muted">{s}</p>
    </div>
  );
}

function Fact({ n, t }: { n: string; t: string }) {
  return (
    <div>
      <div className="wide tnum text-5xl font-black">{n}</div>
      <p className="mt-1 text-muted">{t}</p>
    </div>
  );
}

function Step({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <div className="slab p-5">
      <div className="flex size-11 items-center justify-center bg-label text-2xl font-black outline-[2.5px] outline-ink outline">{n}</div>
      <h4 className="narrow mt-4 text-3xl font-black">{t}</h4>
      <p className="mt-2 text-muted">{b}</p>
    </div>
  );
}
