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

// Least-squares fit of log(v + 10) against the day index: [slope, R^2].
const fit = (v: number[]): number[] => {
  const n = v.length;
  if (n < 2) return [0, 0];
  const y = v.map((x) => Math.log(x + 10));
  const mx = (n - 1) / 2, my = sum(y) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (i - mx) * (y[i] - my); sxx += (i - mx) ** 2; syy += (y[i] - my) ** 2; }
  return [sxy / sxx, syy ? (sxy * sxy) / sxx / syy : 0];
};
const slope = (v: number[]): number => fit(v)[0];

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
function series(live: number[]): number[] {
  for (let j = 3; j < live.length; j++) {
    if (live[j] > 3 * Math.max(median(live.slice(j - 3, j)), 20)) { live = live.slice(0, j); break; }
  }
  return live.map((x, i) => Math.min(x, 1.6 * median(live.slice(Math.max(0, i - 2), i + 3)) + 5));
}

// Features; [2] marks a launch (4 days old or less), [3] is log(visits), [4] the drift.
export function features(g: Game, D: number): number[] {
  const raw = g.daily_visits.slice(-14);
  const pad = Array(14 - raw.length).fill(0).concat(raw);
  const all = pad.slice(14 - Math.max(1, Math.min(14, g.days_since_release, raw.length)));
  const dv = series(all), h = dv.length;
  const lvl = h >= 3 ? median(dv.slice(-3)) : sum(dv) / h;
  const gall = h >= 3 ? slope(dv) : 0;
  const gb = Math.max(-0.1, Math.min(0.12, h >= 3 ? 0.5 * slope(dv.slice(-7)) + 0.5 * gall : 0));
  let F = 0;
  for (let t = 1; t <= 30; t++) F += lvl * Math.exp(gb * t);
  const [b, r2] = all.length >= 5 ? fit(all) : [0, 0];
  const isNew = g.days_since_release <= 4 ? 1 : 0;
  const fav = Math.log(g.favorites / Math.max(g.visits, 1) + 0.005);
  const ses = Math.log(g.avg_session_min + 1);
  const ll = Math.log(lvl + 1);
  return [
    1,
    Math.log(Math.max(g.visits + F, 1) / 1e5),
    isNew,
    Math.log(g.visits + 1),
    D,
    ll,
    gall,
    isNew * ll,
    D * gb,
    Math.log(g.days_since_release),
    D * ses,
    isNew * ses,
    gb * fav,
    gb * ses,
    r2 > 0.8 ? b : 0,
  ];
}

// Ridge regressions of log(visits in the next 30 days + 100) on the features above,
// fitted on the 12 practice snapshots: one on the viral weeks (drift above 0.1), one on
// the others. SIG is each one's residual spread for (established games, launches).
const VIRAL = {
  w: [5.66804, 0.159358, 0.0391258, 0.081608, -4.41631, 0.640627, 5.31117, -0.0868575, -0.209425, -0.154276,
    1.5262, 0.257, 1.47407, 1.91811, 2.72872],
  sig: [0.640449, 1.18696],
};
const OTHER = {
  w: [4.40253, 0.0691762, -0.358035, 0.0519838, 2.37416, 0.804356, 1.42356, -0.0880249, 11.1263, -0.0603832,
    -0.485237, 0.294358, 0.670412, 1.90743, 4.12735],
  sig: [0.467766, 0.852653],
};

// z: how many residual spreads the predicted 30-day visits stand above what the game still needs.
export function scoreGames(snap: Snap): { D: number; list: { id: string; z: number }[] } {
  const D = drift(snap.games);
  const m = D > 0.1 ? VIRAL : OTHER;
  const list = snap.games
    .filter((g) => g.visits < 25000)
    .map((g) => {
      const x = features(g, D);
      let y = 0;
      for (let i = 0; i < x.length; i++) y += m.w[i] * x[i];
      const z = (y - Math.log(100000 - g.visits + 1)) / m.sig[x[2]];
      return { id: g.id, z: Number.isFinite(z) ? z : -1e9 };
    })
    .sort((a, b) => b.z - a.z || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { D, list };
}

// How many to list, from the kind of week the platform drift points to: a null week
// A week where nothing breaks out is slower (drift), weaker (fewer growing games) and
// has no strong candidate (top z): it gets an empty list.
export function rank(snap: Snap): string[] {
  const { D, list } = scoreGames(snap);
  const old = snap.games.filter((g) => g.days_since_release >= 14);
  const grow = old.filter((g) => slope(g.daily_visits) > 0.05).length / Math.max(1, old.length);
  let k: number;
  if (D + 0.5 * grow + 0.03 * (list.length ? list[0].z : 0) < -0.065) k = 0;
  else if (D < -0.02) k = 2;
  else if (D < 0.1) k = Math.min(6, Math.max(4, list.filter((x) => x.z > -1).length));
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
