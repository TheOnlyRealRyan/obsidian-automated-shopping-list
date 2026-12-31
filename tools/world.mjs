// Makes docs/world.js, the outlines of the countries for the passport map, from Natural Earth's public domain data:
//   npm pack world-atlas, unpack it, then: node tools/world.mjs path/to/countries-110m.json
// The projection is Equal Earth, in a box of 1000 wide. Antarctica is left out. The keys are ISO 3166-1 numeric codes.
import fs from 'node:fs';

const topo = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), { scale, translate } = topo.transform;
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796], M = Math.sqrt(3) / 2, WIDE = 1000, K = WIDE / 5.41326, TOP = 1.2965;
const project = ([lon, lat]) => {
  const t = Math.asin(M * Math.sin((lat * Math.PI) / 180)), t2 = t * t, t6 = t2 ** 3;
  return [WIDE / 2 + (K * ((lon * Math.PI) / 180) * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), K * (TOP - t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)))];
};
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const ring = (list) => list.flatMap((i, n) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]).slice(n ? 1 : 0));
const half = (points, inside) => points.flatMap((p, i) => { // the part of a ring on one side of 180 degrees
  const q = points[(i + 1) % points.length], cut = [180, p[1] + ((q[1] - p[1]) * (180 - p[0])) / (q[0] - p[0])];
  return [...(inside(p) ? [p] : []), ...(inside(p) !== inside(q) ? [cut] : [])];
});
function halves(points) { // Russia and Fiji cross the edge of the map, and are drawn at both ends
  let add = 0;
  const on = points.map(([x, y], i) => { const d = i ? x - points[i - 1][0] : 0; if (d < -180) add += 360; if (d > 180) add -= 360; return [x + add, y]; });
  const shift = Math.min(...on.map((p) => p[0])) < -180 ? 360 : 0, all = on.map(([x, y]) => [x + shift, y]);
  if (all.every((p) => p[0] <= 180)) return [all];
  if (all.every((p) => p[0] >= 180)) return [all.map(([x, y]) => [x - 360, y])];
  return [half(all, (p) => p[0] <= 180), half(all, (p) => p[0] > 180).map(([x, y]) => [x - 360, y])];
}
const draw = (round) => {
  const points = round.map((p) => project(p).map(Math.round));
  const p = points.filter((q, i) => !i || q[0] !== points[i - 1][0] || q[1] !== points[i - 1][1]);
  if (p.length < 3) return '';
  return `M${p[0].join(' ')}l${p.slice(1, -1).map((q, i) => { const dx = q[0] - p[i][0], dy = q[1] - p[i][1]; return `${dx}${dy < 0 ? '' : ' '}${dy}`; }).join(' ')}z`;
};
const out = {};
for (const g of topo.objects.countries.geometries) {
  if (g.id === '010') continue;
  const d = (g.type === 'Polygon' ? [g.arcs] : g.arcs).flatMap((poly) => poly.flatMap((r) => halves(ring(r)).map(draw))).join('');
  const key = g.id ? String(Number(g.id)) : g.properties.name;
  if (d) out[key] = [g.properties.name, (out[key]?.[1] ?? '') + d];
}
const dot = (lon, lat) => project([lon, lat]).map(Math.round);
fs.writeFileSync(new URL('../docs/world.js', import.meta.url), `// The outlines of the countries, made by tools/world.mjs from Natural Earth (public domain). ISO 3166-1 numeric code: [name, path]\nexport const SIZE = [${WIDE}, ${project([0, -57])[1].toFixed(0)}];\nexport const COUNTRIES = ${JSON.stringify(out)};\n`);
console.log(Object.keys(out).length, 'countries');
for (const [n, lon, lat] of [['Trinidad', -61.2, 10.4], ['Barbados', -59.5, 13.2], ['Singapore', 103.8, 1.35], ['Malta', 14.4, 35.9], ['Mauritius', 57.6, -20.3], ['Cape Verde', -23.6, 15.1], ['Hawaii', -157.5, 20.8], ['Samoa', -172.1, -13.8], ['Hong Kong', 114.2, 22.3], ['Tonga', -175.2, -21.2], ['Seychelles', 55.5, -4.7]]) console.log(n, dot(lon, lat).join(' '));
