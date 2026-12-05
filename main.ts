import fs from 'node:fs';

const { log, max, min } = Math;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

const fit = (v) => {
  const n = v.length, y = v.map((x) => log(x + 10)), m = sum(y) / n, c = (n - 1) / 2;
  let a = 0, b = 0, d = 0;
  y.forEach((t, i) => { a += (i - c) * (t - m); b += (i - c) ** 2; d += (t - m) ** 2; });
  return [a / b, d ? (a * a) / b / d : 0];
};

export const drift = (games) => {
  const r = games.filter((g) => g.visits >= 25000 && g.days_since_release >= 30 && g.daily_visits.length > 13)
    .map((g) => sum(g.daily_visits.slice(7)) / max(sum(g.daily_visits.slice(0, 7)), 1) - 1);
  return r.length ? median(r) : 0;
};

export const features = (g, D) => {
  const age = g.days_since_release, all = g.daily_visits.slice(-age);
  let v = all;
  for (let j = 3; j < v.length; j++) if (v[j] > 3 * max(median(v.slice(j - 3, j)), 20)) { v = v.slice(0, j); break; }
  v = v.map((x, i) => min(x, 1.6 * median(v.slice(max(0, i - 2), i + 3)) + 5));
  const h = v.length, lvl = median(v.slice(-3)), gall = h > 2 ? fit(v)[0] : 0;
  const gb = max(-0.1, min(0.12, h > 2 ? (fit(v.slice(-7))[0] + gall) / 2 : 0));
  let F = 0;
  for (let t = 1; t <= 30; t++) F += lvl * Math.exp(gb * t);
  const [b, r2] = all.length > 4 ? fit(all) : [0, 0];
  const n = age < 5 ? 1 : 0, ll = log(lvl + 1), ses = log(g.avg_session_min + 1);
  const fav = log(g.favorites / max(g.visits, 1) + 0.005);
  return [1, log(max(g.visits + F, 1) / 1e5), n, log(g.visits + 1), D, ll, gall, n * ll,
    D * gb, log(age), D * ses, n * ses, gb * fav, gb * ses, r2 > 0.8 ? b : 0];
};

const VIRAL = [5.668, .16, .04, .0816, -4.42, .641, 5.31, -.08686, -.21, -.1543, 1.526, .257, 1.474, 1.918, 2.729, .6404, 1.187];
const OTHER = [4.403, .07, -.36, .052, 2.4, .8044, 1.42, -.088, 10, -.0604, -.485, .294, .67, 1.907, 4.13, .4678, .853];

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input', O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const f of fs.readdirSync(I)) {
  if (!f.endsWith('.in')) continue;
  const { games } = JSON.parse(fs.readFileSync(`${I}/${f}`));
  const D = drift(games), w = D > 0.1 ? VIRAL : OTHER;
  const z = games.filter((g) => g.visits < 25000).map((g) => {
    const x = features(g, D);
    return { id: g.id, z: (sum(x.map((v, i) => v * w[i])) - log(100001 - g.visits)) / w[15 + x[2]] };
  }).sort((a, b) => b.z - a.z);
  const old = games.filter((g) => g.days_since_release > 13);
  const grow = old.filter((g) => fit(g.daily_visits)[0] > 0.05).length / (old.length || 1);
  const k = D + 0.5 * grow + 0.03 * z[0]?.z < -0.065 ? 0 : D < -0.02 ? 2
    : D < 0.1 ? min(6, max(4, z.filter((x) => x.z > -1).length)) : 10;
  fs.writeFileSync(`${O}/${f.slice(0, -3)}.out`, JSON.stringify(z.slice(0, k).map((x) => x.id)));
}
