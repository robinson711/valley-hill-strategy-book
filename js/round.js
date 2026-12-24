// Tournament mode. Shows a frozen copy of the plan written before the round, and nothing else.
// It has no score entry, location, compass, slope, club advice or analysis, in line with Rule 4.3a.
import { PLAN_FIELDS, nineName, playingHoles, showTime, showDate } from './model.js';
import { h, needs, ask, swipe } from './ui.js';
import { draw } from './diagram.js';

export function startView(app) {
  const { data } = app, s = data.settings, tee = data.tees.find(t => t.id === s.tee), ok = h('input', { type: 'checkbox', id: 'policy' }), greens = h('input', { type: 'checkbox', id: 'greens', checked: true });
  const holes = playingHoles(data, s.nines), empty = holes.filter(x => !x.plan.teeClub && !x.plan.target).length;
  const go = h('button', { class: 'primary big', disabled: true, onclick: async () => {
    await app.setRound({ nines: [...s.nines], tee: tee.name, startedAt: new Date().toISOString(), pos: 0, holes: holes.map(x => structuredClone({ nine: x.nine, number: x.number, par: x.par, handicap: x.handicap, yards: x.yards[tee.id] ?? null, diagram: x.diagram,
      plan: { ...x.plan, greenNotes: greens.checked ? x.plan.greenNotes : '', carries: x.plan.carries.filter(c => !c.tee || c.tee === tee.id) } })) });
  } }, 'Start tournament mode');
  ok.addEventListener('change', () => { go.disabled = !ok.checked; });
  return h('div', {}, h('h1', {}, 'Start a round'),
    h('p', { class: 'lead' }, `${s.nines.map(nineName).join(' + ')}, ${tee.name}`),
    empty > 0 && h('p', { class: 'notice' }, `${empty} of 18 holes have no tee club or target yet.`),
    h('div', { class: 'card' }, h('h2', {}, 'Normal'), h('p', {}, 'For casual and practice rounds. Your plan, club distances, past results and scoring as you play.'),
      data.draft && h('p', { class: 'muted' }, `Continues your unfinished round from ${showDate(data.draft.date)}.`), h('button', { class: 'big', onclick: () => app.startNormal() }, data.draft ? 'Continue in normal mode' : 'Start normal mode')),
    h('div', { class: 'card' }, h('h2', {}, 'Tournament'), h('p', {}, 'Built to follow Rule 4.3. Shows only the plan and yardages you saved before the round.'),
      h('p', {}, 'Ask the committee or pro shop about today’s phone policy. An event can ban phones, distance devices or green notes even where Rule 4.3 allows them.'),
      h('p', {}, 'Your plan locks when you start. Editing, scores and review stay closed until you end the round.'),
      h('label', { class: 'check' }, ok, h('span', {}, 'I checked the phone policy for this round')),
      h('label', { class: 'check' }, greens, h('span', {}, 'Green notes are allowed')), go),
    h('a', { class: 'button', href: '#/' }, 'Not now'));
}
export function roundView(app) {
  const r = app.round, x = r.holes[r.pos], p = x.plan;
  const move = d => { const n = r.pos + d; if (n < 0 || n > 17) return; r.pos = n; app.saveRoundPos(); app.render(); scrollTo(0, 0); };
  const end = async () => { if (await ask({ title: 'End this round?', body: 'Do this only after you finish play. It leaves tournament mode and reopens editing, score entry and review.', yes: 'End round', no: 'Keep playing' })) { await app.setRound(null); app.go('#/log'); } };
  const line = (k, cls) => { const name = PLAN_FIELDS.find(f => f[0] === k)[1]; return p[k] && h('div', { class: `r-line ${cls ?? ''}` }, h('span', {}, name), h('strong', {}, p[k])); };
  const any = PLAN_FIELDS.some(([k]) => p[k]) || p.carries.length;
  const el = h('div', { class: 'round' },
    h('header', { class: 'r-head' }, h('div', {}, h('div', { class: 'r-nine' }, nineName(x.nine)), h('h1', {}, h('span', { class: 'sr' }, 'Hole '), String(r.pos + 1), r.pos > 8 && h('small', {}, ` (${x.number})`))),
      h('dl', {}, h('div', {}, h('dt', {}, 'Par'), h('dd', {}, needs(x.par))), h('div', {}, h('dt', {}, 'Yards'), h('dd', {}, needs(x.yards))), h('div', {}, h('dt', {}, 'Hcp'), h('dd', {}, needs(x.handicap))))),
    line('teeClub', 'r-club'), line('target', 'r-target'), line('preferredMiss'), line('avoid', 'r-avoid'), line('layup'),
    p.carries.length > 0 && h('div', { class: 'r-line' }, h('span', {}, 'Carries'), h('table', {}, p.carries.map(c => h('tr', {}, h('th', {}, c.label || 'Carry'), h('td', {}, needs(c.yards)))))),
    line('greenNotes'), !any && h('p', { class: 'r-empty' }, 'No plan written for this hole.'),
    x.diagram.length > 0 && draw(x.diagram),
    h('p', { class: 'hint' }, `Tournament mode. Plan locked ${showTime(r.startedAt)}. Sketch is not to scale.`),
    h('button', { class: 'quiet', onclick: end }, 'End round'),
    h('nav', { class: 'r-nav', 'aria-label': 'Holes' }, h('button', { disabled: r.pos === 0, onclick: () => move(-1) }, 'Back'),
      h('select', { 'aria-label': 'Go to hole', value: String(r.pos), onchange: e => move(Number(e.target.value) - r.pos) }, r.holes.map((_, i) => h('option', { value: String(i) }, `Hole ${i + 1}`))),
      h('button', { class: 'primary', disabled: r.pos === 17, onclick: () => move(1) }, 'Next')));
  return swipe(el, move);
}
