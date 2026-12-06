import fs from 'fs';

const { log, max, min } = Math;
const S = (a) => a.reduce((x, y) => x + y, 0);
const M = (a) => {
  const s = [...a].sort((x, y) => x - y), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

const L = (v) => {
  const n = v.length, y = v.map((x) => log(x + 10)), m = S(y) / n, c = (n - 1) / 2;
  let a = 0, b = 0, d = 0;
  y.forEach((t, i) => { a += (i - c) * (t - m); b += (i - c) ** 2; d += (t - m) ** 2; });
  return [a / b, d ? (a * a) / b / d : 0];
};

for (const f of fs.readdirSync('/input')) {
  if (!f.endsWith('.in')) continue;
  const G = JSON.parse(fs.readFileSync('/input/' + f)).games;
  const r = G.filter((g) => g.visits >= 25000 && g.days_since_release >= 30 && g.daily_visits.length > 13)
    .map((g) => S(g.daily_visits.slice(7)) / max(S(g.daily_visits.slice(0, 7)), 1) - 1);
  const D = r.length ? M(r) : 0, w = D > 0.1
    ? [5.668, .16, .04, .0816, -4.42, .641, 5.31, -.08686, -.21, -.1543, 1.526, .257, 1.474, 1.918, 2.729, .6404, 1.187]
    : [4.403, .07, -.36, .052, 2.4, .8044, 1.42, -.088, 10, -.0604, -.485, .294, .67, 1.907, 4.13, .4678, .853];
  const z = G.filter((g) => g.visits < 25000).map((g) => {
    const a = g.days_since_release, u = g.daily_visits.slice(-a);
    let v = u;
    for (let j = 3; j < v.length; j++) if (v[j] > 3 * max(M(v.slice(j - 3, j)), 20)) { v = v.slice(0, j); break; }
    v = v.map((x, i) => min(x, 1.6 * M(v.slice(max(0, i - 2), i + 3)) + 5));
    const h = v.length > 2, l = M(v.slice(-3)), e = h ? L(v)[0] : 0;
    const q = max(-0.1, min(0.12, h ? (L(v.slice(-7))[0] + e) / 2 : 0));
    let F = 0;
    for (let t = 1; t <= 30; t++) F += l * Math.exp(q * t);
    const [b, c] = u.length > 4 ? L(u) : [0, 0];
    const n = +(a < 5), k = log(l + 1), s = log(g.avg_session_min + 1);
    const x = [1, log(max(g.visits + F, 1) / 1e5), n, log(g.visits + 1), D, k, e, n * k,
      D * q, log(a), D * s, n * s, q * log(g.favorites / max(g.visits, 1) + 0.005), q * s, c > 0.8 ? b : 0];
    return { id: g.id, z: (S(x.map((v, i) => v * w[i])) - log(100001 - g.visits)) / w[15 + n] };
  }).sort((a, b) => b.z - a.z);
  const o = G.filter((g) => g.days_since_release > 13);
  const k = D + 0.5 * o.filter((g) => L(g.daily_visits)[0] > 0.05).length / (o.length || 1) + 0.03 * z[0]?.z < -0.065 ? 0
    : D < -0.02 ? 2 : D < 0.1 ? min(6, max(4, z.filter((x) => x.z > -1).length)) : 10;
  fs.writeFileSync('/output/' + f.slice(0, -3) + '.out', JSON.stringify(z.slice(0, k).map((x) => x.id)));
}
