import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const { log, max, min, exp } = Math;
const sum = a => a.reduce((x, y) => x + y, 0);
const M = (a, n = a.sort((x, y) => x - y).length) => (a[n - 1 >> 1] + a[n >> 1]) / 2;
const fit = v => {
  const n = v.length, y = v.map(x => log(x + 10)), m = sum(y) / n, c = (n - 1) / 2;
  let a = 0, b = 0, d = 0;
  y.forEach((t, i) => { a += (i - c) * (t - m); b += (i - c) ** 2; d += (t - m) ** 2; });
  return [a / b, a * a / b / d];
};
for (const f of readdirSync('/input')) if (f.endsWith('.in')) {
  const G = JSON.parse(readFileSync('/input/' + f)).games;
  const r = G.filter(g => g.visits >= 25000 && g.days_since_release >= 30 && g.daily_visits.length > 13)
    .map(g => sum(g.daily_visits.slice(7)) / max(sum(g.daily_visits.slice(0, 7)), 1) - 1);
  const D = r.length ? M(r) : 0, w = D > .1
    ? [5.668, .16, .04, .0816, -4.42, .641, 5.31, -.08686, -.21, -.1543, 1.526, .257, 1.474, 1.918, 2.729, .6404, 1.187]
    : [4.403, .07, -.36, .052, 2.4, .8044, 1.42, -.088, 10, -.0604, -.485, .294, .67, 1.907, 4.13, .4678, .853];
  const z = G.filter(g => g.visits < 25000).map(g => {
    const A = g.days_since_release, V = g.daily_visits.slice(-A);
    let v = V;
    for (let j = 3; j < v.length; j++) if (v[j] > 3 * max(M(v.slice(j - 3, j)), 20)) { v = v.slice(0, j); break; }
    v = v.map((x, i) => min(x, 1.6 * M(v.slice(max(0, i - 2), i + 3)) + 5));
    const h = v.length > 2, l = M(v.slice(-3)), a = h ? fit(v)[0] : 0;
    const b = max(-.1, min(.12, h ? (fit(v.slice(-7))[0] + a) / 2 : 0));
    let F = 0;
    for (let t = 1; t < 31; t++) F += l * exp(b * t);
    const [s, r2] = V.length > 4 ? fit(V) : [0, 0];
    const n = A < 5, L = log(l + 1), S = log(g.avg_session_min + 1);
    const x = [1, log(max(g.visits + F, 1) / 100000), n, log(g.visits + 1), D, L, a, n * L,
      D * b, log(A), D * S, n * S, b * log(g.favorites / max(g.visits, 1) + .005), b * S, r2 > .8 ? s : 0];
    return [(x.reduce((s, v, i) => s + v * w[i], 0) - log(100001 - g.visits)) / w[15 + n], g.id];
  }).sort((a, b) => b[0] - a[0]);
  const o = G.filter(g => g.days_since_release > 13);
  const k = D + .5 * o.filter(g => fit(g.daily_visits)[0] > .05).length / (o.length || 1) + .03 * z[0]?.[0] < -.065 ? 0
    : D < -.02 ? 2 : D < .1 ? min(6, max(4, z.filter(x => x[0] > -1).length)) : 10;
  writeFileSync('/output/' + f.slice(0, -3) + '.out', JSON.stringify(z.slice(0, k).map(x => x[1])));
}
