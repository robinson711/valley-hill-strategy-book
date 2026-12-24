// Original schematic hole sketches: simple shapes the player places. Not to scale, no slope or contour information.
import { uid } from './model.js';
import { h, ask } from './ui.js';
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };
export const TYPE_NAMES = { tee: 'Tee', green: 'Green', bend: 'Fairway point', bunker: 'Bunker', water: 'Water', trees: 'Trees', target: 'Target', layup: 'Layup', fairway: 'Fairway' };
export const starter = () => [{ type: 'tee', x: 50, y: 148 }, { type: 'bend', x: 50, y: 85 }, { type: 'green', x: 50, y: 20 }].map(i => ({ id: uid(), s: 1, r: 0, label: '', ...i }));

export const outlined = items => items.some(i => i.pts);
function shape(i) {
  if (i.pts) return [s('path', { d: `M${i.pts.map(p => p.join(' ')).join('L')}Z`, class: i.type === 'fairway' ? 'd-turf' : `d-${i.type}` }), ...(i.type === 'green' ? [s('path', { d: 'M0 2V-5L4 -3.5L0 -2', class: 'd-flag' })] : [])];
  switch (i.type) {
    case 'tee': return [s('rect', { x: -5, y: -3, width: 10, height: 6, rx: 1, class: 'd-tee' })];
    case 'green': return [s('ellipse', { rx: 11, ry: 9, class: 'd-green' }), s('path', { d: 'M0 3V-7L5 -5L0 -3', class: 'd-flag' })];
    case 'bend': return [s('circle', { r: 2.5, class: 'd-bend' })];
    case 'bunker': return [s('path', { d: 'M-6 0C-6 -5 -1 -3 1 -4C5 -5 7 -1 5 2C3 5 -5 5 -6 0Z', class: 'd-bunker' })];
    case 'water': return [s('path', { d: 'M-10 0C-10 -7 -3 -5 2 -6C8 -7 12 -2 9 3C6 8 -9 8 -10 0Z', class: 'd-water' }), s('path', { d: 'M-6 0q2 -2 4 0t4 0t4 0', class: 'd-wave' })];
    case 'trees': return [[-4, 1], [3, -2], [2, 4]].map(([x, y]) => s('circle', { cx: x, cy: y, r: 4, class: 'd-tree' }));
    case 'target': return [s('circle', { r: 4, class: 'd-target' }), s('path', { d: 'M-6 0H6M0 -6V6', class: 'd-target' })];
    case 'layup': return [s('path', { d: 'M-12 0H12', class: 'd-layup' })];
  }
}
export function draw(items, { selected, editing } = {}) {
  const svg = s('svg', { viewBox: '0 0 100 160', class: 'diagram', role: 'img', 'aria-label': 'Hole sketch, not to scale' });
  const tee = items.find(i => i.type === 'tee'), green = items.find(i => i.type === 'green');
  const pts = [tee, ...items.filter(i => i.type === 'bend').sort((a, b) => b.y - a.y), green].filter(Boolean);
  if (pts.length > 1 && !items.some(i => i.type === 'fairway')) svg.append(s('polyline', { points: pts.map(p => `${p.x},${p.y}`).join(' '), class: 'd-fairway' }));
  const order = ['fairway', 'water', 'trees', 'bunker', 'green', 'tee', 'layup', 'bend', 'target'];
  for (const i of [...items].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))) {
    if (i.type === 'bend' && !editing) continue;
    const g = s('g', { transform: `translate(${i.x} ${i.y})`, 'data-id': i.id });
    if (editing) g.append(s('circle', { r: 10, class: i.id === selected ? 'd-hit on' : 'd-hit' }));
    g.append(s('g', { transform: `rotate(${i.r}) scale(${i.s})` }, ...shape(i)));
    if (i.label) { const left = i.x > 60; g.append(s('text', { x: left ? -13 : 13, y: 2, 'text-anchor': left ? 'end' : 'start', class: 'd-label' }, i.label)); }
    svg.append(g);
  }
  return svg;
}
export function editor(hole, save) {
  let items = structuredClone(hole.diagram.length ? hole.diagram : starter()), sel = null; const undo = [];
  const root = h('div', { class: 'editor' });
  const commit = () => { hole.diagram = structuredClone(items); save(); };
  const change = fn => { undo.push(structuredClone(items)); fn(); commit(); paint(); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const add = type => change(() => { const i = { id: uid(), type, x: 50, y: 80, s: 1, r: 0, label: '' }; items.push(i); sel = i.id; });
  function paint() {
    const svg = draw(items, { editing: true, selected: sel }), it = items.find(i => i.id === sel);
    svg.addEventListener('pointerdown', e => {
      const at = ev => { const m = svg.getScreenCTM().inverse(); return new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); };
      const p = at(e), near = items.map(i => [Math.hypot(i.x - p.x, i.y - p.y), i]).sort((a, b) => a[0] - b[0])[0];
      if (!near || near[0] > 13) { sel = null; paint(); return; }
      e.preventDefault(); const i = near[1]; sel = i.id;
      const before = structuredClone(items), g = svg.querySelector(`[data-id="${i.id}"]`), off = [i.x - p.x, i.y - p.y]; let moved = false;
      svg.setPointerCapture(e.pointerId);
      svg.onpointermove = ev => { const q = at(ev); moved ||= Math.hypot(q.x - p.x, q.y - p.y) > 1; if (!moved) return; i.x = Math.round(clamp(q.x + off[0], 0, 100)); i.y = Math.round(clamp(q.y + off[1], 0, 160)); g.setAttribute('transform', `translate(${i.x} ${i.y})`); };
      svg.onpointerup = svg.onpointercancel = () => { svg.onpointermove = null; if (moved) { undo.push(before); commit(); } paint(); };
    });
    const label = it && h('input', { value: it.label, maxlength: 60, placeholder: 'Example: 215 carry', onchange: e => change(() => { it.label = e.target.value.trim(); }) });
    root.replaceChildren(svg,
      it ? h('div', { class: 'card' }, h('div', { class: 'split' }, h('strong', {}, TYPE_NAMES[it.type]), h('button', { class: 'quiet', onclick: () => { sel = null; paint(); } }, 'Done')),
        h('div', { class: 'row' },
          h('button', { onclick: () => change(() => { it.s = clamp(+(it.s - 0.2).toFixed(1), 0.4, 4); }) }, 'Smaller'), h('button', { onclick: () => change(() => { it.s = clamp(+(it.s + 0.2).toFixed(1), 0.4, 4); }) }, 'Bigger'),
          h('button', { onclick: () => change(() => { it.r = (it.r + 30) % 360; }) }, 'Turn'), h('button', { class: 'danger', onclick: () => change(() => { items = items.filter(i => i !== it); sel = null; }) }, 'Remove')),
        h('label', { class: 'field' }, h('span', { class: 'label' }, 'Label'), label))
      : h('p', { class: 'hint' }, 'Drag a shape to move it. Tap it to resize, turn, label or remove it.'),
      h('h2', {}, 'Add'), h('div', { class: 'chips' }, Object.entries(TYPE_NAMES).filter(([t]) => t !== 'fairway' && !(t === 'bend' && items.some(i => i.type === 'fairway')) && (!['tee', 'green'].includes(t) || !items.some(i => i.type === t))).map(([t, n]) => h('button', { class: 'chip', onclick: () => add(t) }, n))),
      h('div', { class: 'row' }, h('button', { disabled: !undo.length, onclick: () => { items = undo.pop(); sel = null; commit(); paint(); } }, 'Undo'),
        h('button', { onclick: async () => { if (await ask({ title: 'Clear this sketch?', body: 'You can still tap Undo while this page is open.', yes: 'Clear', danger: true })) { undo.push(structuredClone(items)); items = []; sel = null; commit(); paint(); } } }, 'Clear')));
  }
  paint();
  return root;
}
