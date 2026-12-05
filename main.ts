// Undervisited Radar: rank the games under 25,000 visits likeliest to pass 100,000 within 30 days.
import fs from 'node:fs';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

// Least-squares line through log(v + 10) by day: [slope, R^2].
const fit = (v) => {
  const n = v.length, y = v.map((x) => Math.log(x + 10)), m = sum(y) / n, c = (n - 1) / 2;
  let a = 0, b = 0, d = 0;
  y.forEach((t, i) => { a += (i - c) * (t - m); b += (i - c) ** 2; d += (t - m) ** 2; });
  return [a / b, d ? (a * a) / b / d : 0];
};

// Platform drift: median change, first week to second, of established games.
export const drift = (games) => {
  const r = games.filter((g) => g.visits >= 25000 && g.days_since_release >= 30 && g.daily_visits.length > 13)
    .map((g) => sum(g.daily_visits.slice(7)) / Math.max(sum(g.daily_visits.slice(0, 7)), 1) - 1);
  return r.length ? median(r) : 0;
};

// A jump to over 3x the days before is a spike that fades: the series is cut there.
// Each day is then clipped to 1.6x the median of the 5 days around it.
const clean = (v) => {
  for (let j = 3; j < v.length; j++) if (v[j] > 3 * Math.max(median(v.slice(j - 3, j)), 20)) { v = v.slice(0, j); break; }
  return v.map((x, i) => Math.min(x, 1.6 * median(v.slice(Math.max(0, i - 2), i + 3)) + 5));
};

// [2] marks a launch (4 days old or less), [3] is log(visits), [4] the drift.
export const features = (g, D) => {
  const all = g.daily_visits.slice(-g.days_since_release), dv = clean(all), h = dv.length;
  const lvl = h > 2 ? median(dv.slice(-3)) : sum(dv) / h;
  const gall = h > 2 ? fit(dv)[0] : 0;
  const gb = Math.max(-0.1, Math.min(0.12, h > 2 ? (fit(dv.slice(-7))[0] + gall) / 2 : 0));
  let F = 0;
  for (let t = 1; t <= 30; t++) F += lvl * Math.exp(gb * t);
  const [b, r2] = all.length > 4 ? fit(all) : [0, 0];
  const n = g.days_since_release < 5 ? 1 : 0;
  const fav = Math.log(g.favorites / Math.max(g.visits, 1) + 0.005);
  const ses = Math.log(g.avg_session_min + 1), ll = Math.log(lvl + 1);
  return [1, Math.log(Math.max(g.visits + F, 1) / 1e5), n, Math.log(g.visits + 1), D, ll, gall, n * ll,
    D * gb, Math.log(g.days_since_release), D * ses, n * ses, gb * fav, gb * ses, r2 > 0.8 ? b : 0];
};

// Ridge regressions of log(next 30 days' visits + 100) on the features, fitted on the practice
// weeks, then the residual spreads of established games and of launches.
const VIRAL = [5.66804, 0.159358, 0.0391258, 0.081608, -4.41631, 0.640627, 5.31117, -0.0868575, -0.209425,
  -0.154276, 1.5262, 0.257, 1.47407, 1.91811, 2.72872, 0.640449, 1.18696];
const OTHER = [4.40253, 0.0691762, -0.358035, 0.0519838, 2.37416, 0.804356, 1.42356, -0.0880249, 11.1263,
  -0.0603832, -0.485237, 0.294358, 0.670412, 1.90743, 4.12735, 0.467766, 0.852653];

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input', O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const f of fs.readdirSync(I)) {
  if (!f.endsWith('.in')) continue;
  const { games } = JSON.parse(fs.readFileSync(`${I}/${f}`, 'utf8'));
  const D = drift(games), w = D > 0.1 ? VIRAL : OTHER;
  // z: residual spreads by which the predicted visits exceed what the game still needs.
  const z = games.filter((g) => g.visits < 25000).map((g) => {
    const x = features(g, D);
    return { id: g.id, z: (sum(x.map((v, i) => v * w[i])) - Math.log(100001 - g.visits)) / w[15 + x[2]] };
  }).sort((a, b) => b.z - a.z);
  // A week where nothing breaks out is slower (drift), weaker (fewer growing games) and has no
  // strong candidate: it gets no picks. Else 2 in a quiet week, 4 to 6 in a normal one, 10 in a viral one.
  const old = games.filter((g) => g.days_since_release > 13);
  const grow = old.filter((g) => fit(g.daily_visits)[0] > 0.05).length / (old.length || 1);
  const k = D + 0.5 * grow + 0.03 * z[0]?.z < -0.065 ? 0 : D < -0.02 ? 2
    : D < 0.1 ? Math.min(6, Math.max(4, z.filter((x) => x.z > -1).length)) : 10;
  fs.writeFileSync(`${O}/${f.slice(0, -3)}.out`, JSON.stringify(z.slice(0, k).map((x) => x.id)));
}
