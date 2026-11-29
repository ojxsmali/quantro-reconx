// Public Delta Exchange (India) market data. No API key needed; CORS is open,
// so this runs straight from the browser.
export const DELTA_API = "https://api.india.delta.exchange";

export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

const SECONDS: Record<string, number> = { "5m": 300, "15m": 900, "1h": 3600 };

// Fetches `days` of candles, oldest first. Delta returns at most ~2000 per call,
// so we page backwards. Zero-volume candles (no trades) are dropped.
export async function fetchCandles(symbol: string, resolution: string, days: number): Promise<Candle[]> {
  const step = SECONDS[resolution] * 2000;
  const end = Math.floor(Date.now() / 1000);
  const start = end - days * 86400;
  const out = new Map<number, Candle>();
  for (let hi = end; hi > start; hi -= step) {
    const lo = Math.max(start, hi - step);
    const url = `${DELTA_API}/v2/history/candles?resolution=${resolution}&symbol=${symbol}&start=${lo}&end=${hi}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Delta API ${res.status} for ${symbol}`);
    const body = (await res.json()) as { success: boolean; result: Candle[] };
    if (!body.success) throw new Error(`Delta API error for ${symbol}`);
    for (const c of body.result) if (c.volume > 0) out.set(c.time, c);
  }
  return [...out.values()].sort((a, b) => a.time - b.time);
}
