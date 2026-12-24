// Review page: where strokes go, common misses, and plan changes that wait for approval.
import { PLAN_FIELDS, nineName, toPar, uid, showDate } from './model.js';
import { byHole, overview, missesByClub, suggestions, roundSummary, MIN_ROUNDS } from './analysis.js';
import { h, ask, toast } from './ui.js';
const one = n => toPar(+n.toFixed(1)), fieldName = f => PLAN_FIELDS.find(p => p[0] === f)[1];

export function decide(data, s, action, to = s.to) {
  const hole = data.holes.find(x => x.id === s.holeId);
  data.decisions.push({ id: uid(), key: s.key, holeId: s.holeId, field: s.field, action, from: hole.plan[s.field], to, reason: s.reason, evidence: s.evidence, at: new Date().toISOString() });
  if (action === 'approved') hole.plan[s.field] = to;
}
export function reviewView(app) {
  const { data } = app, o = overview(data), holes = byHole(data), tips = suggestions(data), miss = missesByClub(data);
  if (!data.rounds.length) return h('div', {}, h('h1', {}, 'Review'), app.banner(), h('p', {}, 'Save a round to see where strokes go. Plan suggestions start after three rounds on a hole.'), h('a', { class: 'button primary', href: '#/log' }, 'Go to rounds'));
  const max = Math.max(1, ...holes.map(x => x.avgOver ?? 0)), pct = (a, b) => b ? `${Math.round(100 * a / b)}%` : '–', s = data.settings;
  const fact = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  const missText = m => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k === 'green' ? 'on green' : k} ${n}`).join(', ');
  const suggestion = t => {
    const x = data.holes.find(k => k.id === t.holeId), select = t.field === 'teeClub';
    const input = select ? h('select', { value: t.to, 'aria-label': 'New tee club' }, data.clubs.filter(c => c.active && c.id !== 'pt').map(c => h('option', { value: c.name }, c.name))) : h('textarea', { rows: 3, value: t.to, 'aria-label': `New ${fieldName(t.field)}` });
    const act = a => { decide(data, t, a, input.value.trim()); app.save(); toast(a === 'approved' ? 'Plan updated.' : 'Dismissed.'); app.render(); };
    return h('div', { class: 'card tip' }, h('h3', {}, `${nineName(x.nine)} ${x.number}: ${fieldName(t.field).toLowerCase()}`), h('p', {}, t.reason), h('p', { class: 'muted' }, `Now: ${t.from || 'nothing written'}`), h('label', { class: 'field' }, h('span', { class: 'label' }, 'Change to'), input),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => act('approved') }, 'Approve'), h('button', { onclick: () => act('dismissed') }, 'Dismiss')));
  };
  const undoable = [...data.decisions].reverse().slice(0, 10);
  return h('div', {}, h('h1', {}, 'Review'), app.banner(),
    h('dl', { class: 'facts four' }, fact('Rounds', String(o.rounds)), fact('Average', o.avgScore === null ? '–' : o.avgScore.toFixed(1)), fact('To par', o.avgOver === null ? '–' : one(o.avgOver)), fact('Fairways', pct(o.fairwaysHit, o.fairways)), fact('Greens', pct(o.greensHit, o.greens)), fact('3-putts', String(o.threePutts)), fact('Penalties', String(o.penalties))),
    s.index !== null && h('p', { class: 'muted' }, `Index ${s.index}${s.goals.length ? `. Goals: ${s.goals.join(', then ')}` : ''}. The app does not calculate your index.`),
    h('h2', {}, 'Suggested plan changes'), tips.length ? tips.map(suggestion) : h('p', { class: 'muted' }, `None now. Each needs at least ${MIN_ROUNDS} rounds on a hole and a clear pattern.`),
    h('h2', {}, 'Strokes over par by hole'), h('ul', { class: 'bars' }, holes.map(x => h('li', {}, h('a', { href: `#/hole/${x.hole.id}` }, h('span', {}, x.name), h('meter', { min: 0, max, value: Math.max(0, x.avgOver ?? 0), 'aria-label': `${x.name} average over par` }), h('strong', {}, x.avgOver === null ? 'par needed' : one(x.avgOver)),
      h('small', {}, [`${x.times}×`, x.penalties && `${x.penalties} penalty`, x.threePutts && `${x.threePutts} three-putt`, x.fairwayMisses && `${x.fairwayMisses} missed fairway`].filter(Boolean).join(', ')))))),
    h('h2', {}, 'Misses by club'), miss.length ? h('table', { class: 'miss' }, miss.map(m => h('tr', {}, h('th', {}, m.club.name), h('td', {}, m.teeN > 0 && h('div', {}, `Tee: ${missText(m.tee)}`), m.approachN > 0 && h('div', {}, `To green: ${missText(m.approach)}`))))) : h('p', { class: 'muted' }, 'Log clubs and results to see this.'),
    undoable.length > 0 && [h('h2', {}, 'Recent decisions'), h('ul', { class: 'list plain' }, undoable.map(d => { const x = data.holes.find(k => k.id === d.holeId);
      return h('li', {}, h('div', {}, h('strong', {}, `${nineName(x.nine)} ${x.number}, ${fieldName(d.field).toLowerCase()}: ${d.action}`), h('div', { class: 'muted' }, d.reason)),
        d.action === 'approved' && x.plan[d.field] === d.to && h('button', { onclick: async () => { if (await ask({ title: 'Undo this change?', body: `${fieldName(d.field)} goes back to: ${d.from || 'nothing written'}`, yes: 'Undo change' })) { x.plan[d.field] = d.from; d.action = 'undone'; app.save(); app.render(); } } }, 'Undo')); }))]);
}
