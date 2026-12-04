// Datos derivados del dashboard de la Mac, calculados como en el prototipo (`renderVals` de
// Dashboard.dc.html) sobre los seis candidatos de muestra.

import { EXPORT_ROWS } from './sampleData';

const base = EXPORT_ROWS;
const total = base.length;
const avg = Math.round(base.reduce((n, c) => n + c.score, 0) / total);
const top70 = base.filter((c) => c.score >= 70).length;

/** Rol normalizado (prototipo: VB_ROLE). */
const normRole = (r: string): string => {
  const s = r.toLowerCase();
  if (s.includes('full') && s.includes('stack')) return 'Full Stack Dev';
  if (s.includes('front')) return 'Frontend Dev';
  if (s.includes('data')) return 'Data Scientist';
  if (s.includes('qa')) return 'QA Engineer';
  return r;
};

/** Línea de tendencia: un punto por candidato, del último al primero. */
const W = 640;
const yOf = (v: number) => 200 - (v / 100) * 180;
const points = [...base].reverse().map((c, i) => ({ x: Math.round(24 + (i * (W - 48)) / Math.max(1, total - 1)), y: Math.round(yOf(c.score)), day: c.name.split(' ')[0]! }));
const lineD = points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
const areaD = `${lineD} L${points[points.length - 1]!.x} 200 L${points[0]!.x} 200 Z`;

/** Dona de roles: hasta cinco, con su tramo de circunferencia. */
const C = 2 * Math.PI * 66;
const palette = ['#0B7A75', '#E8702A', '#1C4250', '#7FC8BE', '#D9981C'];
const roleCount = new Map<string, number>();
base.forEach((c) => roleCount.set(normRole(c.role), (roleCount.get(normRole(c.role)) ?? 0) + 1));
let acc = 0;
const roles = [...roleCount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, value], i) => {
  const frac = value / total;
  const o = { name, value, color: palette[i]!, dash: `${(frac * C - 2).toFixed(1)} ${C.toFixed(1)}`, off: (-acc * C).toFixed(1) };
  acc += frac;
  return o;
});

/** Barras de calidad: bajo (< 50), medio (50–69) y alto (70+). */
const dcount = [base.filter((c) => c.score < 50).length, base.filter((c) => c.score >= 50 && c.score < 70).length, top70];
const dmax = Math.max(...dcount, 1);
const dist = (['#C2531A', '#D9981C', '#0B7A75'] as const).map((color, i) => ({ color, count: dcount[i]!, h: Math.max(4, Math.round((dcount[i]! / dmax) * 82)) }));

/** Habilidades más frecuentes. */
const skillCount = new Map<string, number>();
base.forEach((c) => c.tags.forEach((k) => skillCount.set(k, (skillCount.get(k) ?? 0) + 1)));
const skills = [...skillCount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count, w: Math.round((count / total) * 100) }));

export const MAC_DATA = {
  rows: base,
  total,
  avg,
  top: base.filter((c) => c.score > 80).length,
  low: base.filter((c) => c.score < 50).length,
  top70,
  eff: Math.min(99, Math.round((top70 / total) * 100) + 30),
  points,
  lineD,
  areaD,
  roles,
  dist,
  skills,
  /** Digital Twin: los primeros cuatro; la simulación abierta es la de María González. */
  twins: base.slice(0, 4),
  twinOn: '2',
};
