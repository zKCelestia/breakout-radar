// Undervisited Radar: rank the eligible games (< 25,000 visits) likeliest to reach
// 100,000 total visits within the 30 days after the snapshot.
import fs from 'node:fs';
import path from 'node:path';

type Game = {
  id: string; visits: number; favorites: number; avg_session_min: number;
  days_since_release: number; daily_visits: number[];
};
type Snap = { games: Game[] };

const median = (a: number[]): number => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);

// OLS slope of log(v + 10) against the day index.
const slope = (v: number[]): number => {
  const n = v.length;
  if (n < 2) return 0;
  const y = v.map((x) => Math.log(x + 10));
  const mx = (n - 1) / 2, my = sum(y) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (i - mx) * (y[i] - my); sxx += (i - mx) * (i - mx); }
  return sxy / sxx;
};

// Platform drift: median relative change, first week to second, of established games.
export function drift(games: Game[]): number {
  const rel: number[] = [];
  for (const g of games) {
    if (g.visits < 25000 || g.days_since_release < 30 || g.daily_visits.length < 14) continue;
    const a = sum(g.daily_visits.slice(0, 7)), b = sum(g.daily_visits.slice(7));
    rel.push(b / Math.max(a, 1) - 1);
  }
  return rel.length ? median(rel) : 0;
}

// The days since release (at most 14), with one-day spikes clipped. A sudden jump
// to over 3x the level of the days before it is a spike that fades: the series is
// then cut just before it, so level and growth come from the days before the spike.
function series(g: Game): { dv: number[]; h: number; spike: number } {
  const raw = g.daily_visits.slice(-14);
  const dv = Array(14 - raw.length).fill(0).concat(raw);
  const h = Math.max(1, Math.min(14, g.days_since_release, raw.length));
  let live = dv.slice(14 - h);
  let spike = 0;
  for (let j = 3; j < live.length; j++) {
    const base = median(live.slice(j - 3, j));
    if (live[j] > 3 * Math.max(base, 20)) { spike = 1; live = live.slice(0, j); break; }
  }
  const n = live.length;
  const clean = live.map((x, i) => {
    const w = live.slice(Math.max(0, i - 2), Math.min(n, i + 3));
    return Math.min(x, 1.6 * median(w) + 5);
  });
  return { dv: clean, h: n, spike };
}

export function features(g: Game, D: number): number[] {
  const { dv, h, spike } = series(g);
  const lvl = h >= 3 ? median(dv.slice(-3)) : sum(dv) / h;
  const g7 = h >= 3 ? slope(dv.slice(-Math.min(7, h))) : 0;
  const gall = h >= 3 ? slope(dv) : 0;
  const gb = Math.max(-0.1, Math.min(GCAP, 0.5 * g7 + 0.5 * gall));
  let F = 0;
  for (let t = 1; t <= 30; t++) F += lvl * Math.exp(gb * t);
  const isNew = g.days_since_release <= 4 ? 1 : 0;
  const fav = Math.log(g.favorites / Math.max(g.visits, 1) + 0.005);
  const ses = Math.log(g.avg_session_min + 1);
  const ll = Math.log(lvl + 1);
  return [
    1,
    Math.log((g.visits + F) / 1e5),
    ll,
    g7,
    gall,
    fav,
    ses,
    isNew,
    isNew * ll,
    D,
    D * isNew,
    Math.log(g.visits + 1),
    D * gb,
    spike,
    // 14.. candidates
    h >= 8 ? slope(dv.slice(-4)) - slope(dv.slice(-8, -4)) : 0,
    Math.log(g.days_since_release),
    D * ll,
    D * fav,
    D * ses,
    isNew * fav,
    isNew * ses,
    D * Math.log((g.visits + F) / 1e5),
    gb * 30 + ll,
  ];
}
const GCAP = 0.12;

// Ridge regression of log(visits in the next 30 days + 100) on the features above,
// fitted on the 12 practice snapshots; SIG is the residual spread (established, launch).
const W: number[] = [4.13938, 0.0292982, 0.838742, -2.32239, 5.02594, 0.108049, 0.132561, 0.0345322,
  -0.110647, -0.0103103, 1.34285, -0.0785027, 10.0426, 0.283193, -0.313131, 0.0458981, -0.0575612,
  0.27493, 0.853632, 0.0554667, 0.250334, 0.18541, 0.134681];
const SIG = [0.532352, 0.967959];

// z: how many residual spreads the predicted 30-day visits stand above what the game still needs.
export function scoreGames(snap: Snap): { D: number; list: { id: string; z: number }[] } {
  const D = drift(snap.games);
  const list = snap.games
    .filter((g) => g.visits < 25000)
    .map((g) => {
      const x = features(g, D);
      let y = 0;
      for (let i = 0; i < x.length; i++) y += W[i] * x[i];
      return { id: g.id, z: (y - Math.log(100000 - g.visits + 1)) / SIG[x[7]] };
    })
    .sort((a, b) => b.z - a.z || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { D, list };
}

// How many to list, from the kind of week the platform drift points to:
// null (empty list), quiet, normal or viral.
export function rank(snap: Snap): string[] {
  const { D, list } = scoreGames(snap);
  const top = list.length ? list[0].z : -9;
  let k: number;
  if (D + 0.02 * (top + 0.4) < -0.1) k = 0;
  else if (D < -0.02) k = 3;
  else if (D < 0.1) k = 6;
  else k = 10;
  return list.slice(0, k).map((x) => x.id);
}

function main(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const f of fs.readdirSync(inDir).sort()) {
    if (!f.endsWith('.in')) continue;
    const snap = JSON.parse(fs.readFileSync(path.join(inDir, f), 'utf8')) as Snap;
    const ranked = rank(snap);
    fs.writeFileSync(path.join(outDir, f.slice(0, -3) + '.out'), JSON.stringify({ ranked }) + '\n');
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === 'main.ts') main();
