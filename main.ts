import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const { log, max, min, exp } = Math;
const s = a => a.reduce((x, y) => x + y, 0);
const I = a => (a.sort((x, y) => x - y)[a.length - 1 >> 1] + a[a.length >> 1]) / 2;
let w;
const O = v => {
  const n = v.length, y = v.map(x => log(x + 10)), e = s(y) / n, c = (n - 1) / 2;
  let a = 0, o = 0, d = 0;
  y.map((t, b) => { b -= c; t -= e; a += b * t; o += b * b; d += t * t; });
  w = a * a / o / d;
  return a / o;
};
for (const f of readdirSync('/input')) if (f.endsWith('.in')) {
  const _ = JSON.parse(readFileSync('/input/' + f)).games;
  const r = _.filter(p => p.visits >= 25000 && p.days_since_release >= 30 && p.daily_visits.length > 13)
    .map(p => s(p.daily_visits.slice(7)) / max(s(p.daily_visits.slice(0, 7)), 1) - 1);
  const D = r.length ? I(r) : 0, T = D > .1
    ? [5.668, .16, .04, .0816, -4.42, .641, 5.31, -.08686, -.21, -.1543, 1.526, .257, 1.474, 1.918, 2.729, .6404, 1.187]
    : [4.403, .07, -.36, .052, 2.4, .8044, 1.42, -.088, 10, -.0604, -.485, .294, .67, 1.907, 4.13, .4678, .853];
  const N = _.filter(p => p.visits < 25000).map(p => {
    let C = p.days_since_release, E = p.daily_visits.slice(-C), v = E, F = 0, s;
    for (let i = 3; i < v.length; i++) if (v[i] > 3 * max(I(v.slice(i - 3, i)), 20)) v = v.slice(0, i);
    v = v.map((x, b) => min(x, 1.6 * I(v.slice(max(0, b - 2), b + 3)) + 5));
    const G = v.length > 2, h = I(v.slice(-3)), a = G ? O(v) : 0;
    const n = C < 5, B = log(h + 1), A = log(p.avg_session_min + 1), o = max(-.1, min(.12, G ? (O(v.slice(-7)) + a) / 2 : 0));
    for (let t = 1; t < 31; t++) F += h * exp(o * t);
    return [([1, log(max(p.visits + F, 1) / 100000), n, log(p.visits + 1), D, B, a, n * B,
      D * o, log(C), D * A, n * A, o * log(p.favorites / max(p.visits, 1) + .005), o * A, E.length > 4 && (s = O(E), w > .8) ? s : 0].reduce((y, v, b) => y + v * T[b], 0) - log(100001 - p.visits)) / T[15 + n], p.id];
  }).sort((x, y) => y[0] - x[0]);
  const l = _.filter(p => p.days_since_release > 13);
  const j = D + .5 * l.filter(p => O(p.daily_visits) > .05).length / (l.length || 1) + .03 * N[0]?.[0] < -.065 ? 0
    : D < -.02 ? 2 : D < .1 ? min(6, max(4, N.filter(x => x[0] > -1).length)) : 10;
  writeFileSync('/output/' + f.slice(0, -3) + '.out', JSON.stringify(N.slice(0, j).map(x => x[1])));
}
