// Normal mode, for casual and practice rounds. Shows the live plan with club distances, past results and scoring.
// It still uses no location, compass or slope. Tournament mode (round.js) never loads this file.
import { PLAN_FIELDS, nineName, holeMap, newRound, localDate, showDate, toPar } from './model.js';
import { byHole } from './analysis.js';
import { h, needs, swipe } from './ui.js';
import { draw } from './diagram.js';

export function startNormal(app) {
  const { data } = app, s = data.settings;
  data.draft ??= newRound(data, { date: localDate(), nines: s.nines, tee: s.tee });
  app.save(); app.go(`#/play/${Math.max(0, data.draft.holes.findIndex(e => e.score === null))}`);
}
export function playView(app, posText) {
  const { data } = app, d = data.draft, pos = Number(posText);
  if (!d || !d.holes[pos]) { app.go('#/start'); return h('div'); }
  const e = d.holes[pos], x = holeMap(data).get(e.holeId), p = x.plan, yards = x.yards[d.tee], past = byHole({ ...data }).find(b => b.hole.id === x.id);
  const move = n => { if (pos + n >= 0 && pos + n <= 17) location.replace(`#/play/${pos + n}`); };
  const carries = p.carries.filter(c => !c.tee || c.tee === d.tee);
  const line = (k, cls = '') => p[k] && h('div', { class: `r-line ${cls}` }, h('span', {}, PLAN_FIELDS.find(f => f[0] === k)[1]), h('strong', {}, p[k]));
  const el = h('div', { class: 'round normal' },
    h('header', { class: 'r-head' }, h('div', {}, h('div', { class: 'r-nine' }, nineName(x.nine)), h('h1', {}, h('span', { class: 'sr' }, 'Hole '), String(pos + 1), pos > 8 && h('small', {}, ` (${x.number})`))),
      h('dl', {}, [['Par', x.par], ['Yards', yards], ['Hcp', x.handicap]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, needs(v)))))),
    h('div', { class: 'row' }, h('a', { class: 'button primary', href: `#/entry/${pos}` }, e.score === null ? 'Score this hole' : `Score: ${e.score}`), h('a', { class: 'button', href: `#/edit/${x.id}` }, 'Edit plan')),
    line('teeClub', 'r-club'), line('target'), line('preferredMiss'), line('avoid', 'r-avoid'), line('layup'),
    carries.length > 0 && h('div', { class: 'r-line' }, h('span', {}, 'Carries'), h('table', {}, carries.map(c => h('tr', {}, h('th', {}, c.label || 'Carry'), h('td', {}, needs(c.yards)))))),
    line('greenNotes'),
    past && h('p', {}, `Past rounds here: ${past.times}${past.avgOver === null ? '' : `, average ${toPar(+past.avgOver.toFixed(1))}`}. ${past.penalties} penalties, ${past.threePutts} three-putts.`),
    h('details', { class: 'card' }, h('summary', {}, h('strong', {}, 'My club distances')), h('table', { class: 'miss' }, data.clubs.filter(c => c.active && c.id !== 'pt').map(c => h('tr', {}, h('th', {}, c.name), h('td', {}, c.carry !== null ? `${c.carry} carry` : c.total !== null ? `${c.total} total` : needs(null)))))),
    x.diagram.length > 0 && draw(x.diagram),
    h('p', { class: 'hint' }, `Normal mode, ${showDate(d.date)}. For competition, use tournament mode.`),
    h('div', { class: 'row' }, h('a', { class: 'button', href: '#/' }, 'Leave round'), h('a', { class: 'button', href: '#/finish' }, 'Finish round')),
    h('nav', { class: 'r-nav', 'aria-label': 'Holes' }, h('button', { disabled: pos === 0, onclick: () => move(-1) }, 'Back'),
      h('select', { 'aria-label': 'Go to hole', value: String(pos), onchange: ev => move(Number(ev.target.value) - pos) }, d.holes.map((_, i) => h('option', { value: String(i) }, `Hole ${i + 1}`))),
      h('button', { class: 'primary', disabled: pos === 17, onclick: () => move(1) }, 'Next')));
  return swipe(el, move);
}
