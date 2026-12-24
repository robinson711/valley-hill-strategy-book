// Builds the pocket version as a real PDF, because Home Screen apps on iPhone cannot open the print dialog.
import { PLAN_FIELDS, nineName, playingHoles } from './model.js';
const W = 306, H = 396, PAD = 18; // 4.25 x 5.5 inches, in points
const WIN = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '−': 45 };
const enc = s => [...String(s)].map(c => { const n = WIN[c] ?? c.charCodeAt(0); return n < 256 && c.length === 1 ? String.fromCharCode(n) : '?'; }).join('').replace(/[\\()]/g, '\\$&').replace(/[\r\n\t]/g, ' ');
const f = n => +n.toFixed(2);
let ctx;
const width = (s, size, bold) => { ctx ??= document.createElement('canvas').getContext('2d'); ctx.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`; return ctx.measureText(s).width * size / 100; };
function wrap(text, size, max) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/)) {
      if (line && width(`${line} ${word}`, size) > max) { out.push(line); line = ''; }
      while (width(word, size) > max) { let n = word.length; while (n > 1 && width(word.slice(0, n), size) > max) n--; out.push(word.slice(0, n)); word = word.slice(n); }
      line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}
const txt = (x, y, size, s, bold) => `BT /F${bold ? 2 : 1} ${f(size)} Tf ${f(x)} ${f(y)} Td (${enc(s)}) Tj ET`;
const rule = (x1, x2, y) => `.7 G .5 w ${f(x1)} ${f(y)} m ${f(x2)} ${f(y)} l S`;
const oval = (x, y, a, b) => { const k = .5523; return `${f(x - a)} ${f(y)} m ${f(x - a)} ${f(y + b * k)} ${f(x - a * k)} ${f(y + b)} ${f(x)} ${f(y + b)} c ${f(x + a * k)} ${f(y + b)} ${f(x + a)} ${f(y + b * k)} ${f(x + a)} ${f(y)} c ${f(x + a)} ${f(y - b * k)} ${f(x + a * k)} ${f(y - b)} ${f(x)} ${f(y - b)} c ${f(x - a * k)} ${f(y - b)} ${f(x - a)} ${f(y - b * k)} ${f(x - a)} ${f(y)} c h`; };
const SHAPES = {
  water: () => `.51 .72 .88 rg .11 .3 .47 RG .8 w ${oval(0, 0, 10, 6)} B -6 0 m -3 -3 -2 3 0 0 c 2 -3 3 3 6 0 c S`,
  trees: () => `.18 .42 .27 rg .08 .21 .12 RG .5 w ${oval(-4, 1, 4, 4)} B ${oval(3, -2, 4, 4)} B ${oval(2, 4, 4, 4)} B`,
  bunker: () => `.95 .87 .68 rg .42 .33 .13 RG .8 w ${oval(0, 0, 6, 4)} B`,
  green: () => `.31 .62 .34 rg 0 G .8 w ${oval(0, 0, 11, 9)} B 1 g 0 3 m 0 -7 l 5 -5 l 0 -3 l B`,
  tee: () => '0 g -5 -3 10 6 re f', layup: () => '0 G 1.4 w [3 2] 0 d -12 0 m 12 0 l S', bend: () => '',
  target: () => `.7 .08 .1 RG 1.4 w ${oval(0, 0, 4, 4)} S -6 0 m 6 0 l S 0 -6 m 0 6 l S`,
};
const FILL = { fairway: '.66 .81 .61 rg .5 .66 .45 RG .4 w', water: '.51 .72 .88 rg .11 .3 .47 RG .5 w', bunker: '.95 .87 .68 rg .42 .33 .13 RG .5 w', green: '.31 .62 .34 rg 0 G .5 w', tee: '0 g 0 G .3 w' };
const outline = i => `${FILL[i.type] ?? FILL.fairway} ${i.pts.map((p, k) => `${f(p[0])} ${f(p[1])} ${k ? 'l' : 'm'}`).join(' ')} h B${i.type === 'green' ? ' 1 g 0 2 m 0 -5 l 4 -3.5 l 0 -2 l B' : ''}`;
function sketch(items, x, top) {
  const out = [`q 1.08 0 0 -1.08 ${f(x)} ${f(top)} cm .87 .91 .86 rg .6 G .8 w 0 0 100 160 re B 0 0 100 160 re W n`];
  const at = t => items.find(i => i.type === t), pts = [at('tee'), ...items.filter(i => i.type === 'bend').sort((a, b) => b.y - a.y), at('green')].filter(Boolean);
  if (pts.length > 1 && !items.some(i => i.type === 'fairway')) out.push(`.66 .81 .61 RG 24 w 1 J 1 j ${pts.map((p, i) => `${p.x} ${p.y} ${i ? 'l' : 'm'}`).join(' ')} S 0 J`);
  for (const type of ['fairway', ...Object.keys(SHAPES)]) for (const i of items.filter(k => k.type === type)) { const r = i.r * Math.PI / 180, c = Math.cos(r) * i.s, s = Math.sin(r) * i.s; out.push(`q ${c.toFixed(4)} ${s.toFixed(4)} ${(-s).toFixed(4)} ${c.toFixed(4)} ${i.x} ${i.y} cm ${i.pts ? outline(i) : SHAPES[type]()} Q`); }
  for (const i of items.filter(k => k.label)) { const w = width(i.label, 6, true), tx = i.x > 60 ? i.x - 13 - w : i.x + 13; out.push(`BT 0 g /F2 6 Tf 1 0 0 -1 ${f(Math.min(98 - w, Math.max(2, tx)))} ${f(i.y + 2)} Tm (${enc(i.label)}) Tj ET`); }
  return out.concat('Q').join('\n');
}
function holeCard(x, i, tee) {
  const top = H - PAD, right = `Par ${x.par ?? '__'}   ${x.yards[tee.id] ?? '____'} yds   Hcp ${x.handicap ?? '__'}`, has = x.diagram.length > 0, textW = W - 2 * PAD - (has ? 116 : 0);
  const head = [txt(PAD, top - 16, 18, String(i + 1), true), txt(PAD + 26, top - 16, 10, `${nineName(x.nine)} ${x.number}`), txt(W - PAD - width(right, 10), top - 16, 10, right)];
  const rows = [...PLAN_FIELDS.map(([k, n]) => [n, x.plan[k]]), ...x.plan.carries.filter(c => !c.tee || c.tee === tee.id).map(c => [`Carry: ${c.label}`, c.yards ?? '____'])];
  // Shrink long plans to fit. If one still does not fit, say so on the card rather than cutting it off silently.
  for (const size of [11, 10, 9, 8, 7, 6]) {
    const out = [...head]; let y = top - 26, full = false;
    for (const [name, value] of rows) {
      const lines = wrap(value || ' ', size, textW), need = 11 + lines.length * size * 1.18 + 5;
      if (y - need < PAD + 6) { if (size > 6) { full = true; break; } out.push(txt(PAD, PAD, 7, 'More in the app: this plan is too long for the card.', true)); break; }
      out.push(rule(PAD, PAD + textW, y), '.35 g', txt(PAD, y - 9, 7.5, name), '0 g'); y -= 11;
      for (const l of lines) { y -= size * 1.18; out.push(txt(PAD, y + 1, size, l)); } y -= 5;
    }
    if (!full) return has ? [...out, sketch(x.diagram, W - PAD - 108, top - 26)] : out;
  }
}
export function pocketPdf(data) {
  const s = data.settings, tee = data.tees.find(t => t.id === s.tee), top = H - PAD;
  const front = [txt(PAD, top - 16, 16, 'Valley Hill Strategy Book', true), txt(PAD, top - 36, 11, `${s.nines.map(nineName).join(' + ')}, ${tee.name}`)];
  wrap('Written before the round. Sketches are not to scale and show no green slopes. Confirm the event’s policy on written notes before play.' + (data.holes.some(x => x.diagram.some(i => i.pts)) ? ' Hole shapes: map data © OpenStreetMap contributors.' : ''), 10, W - 2 * PAD).forEach((l, i) => front.push(txt(PAD, top - 60 - i * 13, 10, l)));
  const clubs = data.clubs.filter(c => c.active && c.id !== 'pt').slice(0, 22), cols = [0, 130, 175, 220].map(n => PAD + n), step = Math.min(17, 320 / Math.max(1, clubs.length));
  const bag = [txt(PAD, top - 16, 16, 'My clubs', true), ...['Club', 'Carry', 'Total', 'Miss'].map((t, i) => txt(cols[i], top - 36, 9, t, true))];
  clubs.forEach((c, i) => { const y = top - 36 - (i + 1) * step; [c.name, c.carry ?? '____', c.total ?? '____', c.miss || '____'].forEach((v, k) => bag.push(txt(cols[k], y, Math.min(10, step - 2), v))); bag.push(rule(PAD, W - PAD, y - 4)); });
  const cards = [front, bag, ...playingHoles(data, s.nines).map((x, i) => holeCard(x, i, tee))], pages = [];
  for (let i = 0; i < cards.length; i += 4) pages.push(['q .6 G .5 w [3 3] 0 d 306 0 m 306 792 l S 0 396 m 612 396 l S Q', ...cards.slice(i, i + 4).map((c, k) => `q 1 0 0 1 ${k % 2 * W} ${k < 2 ? H : 0} cm 0 0 ${W} ${H} re W n 0 g\n${c.join('\n')}\nQ`)].join('\n'));
  const font = n => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`, font('Helvetica'), font('Helvetica-Bold'),
    ...pages.flatMap((p, i) => [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${p.length} >>\nstream\n${p}\nendstream`])];
  let out = '%PDF-1.4\n'; const at = objs.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; }), xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(out, c => c.charCodeAt(0));
}
