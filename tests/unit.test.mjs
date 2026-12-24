import test from 'node:test';
import assert from 'node:assert/strict';
import { blankData, newRound, cleanData, playingHoles, backupDue, isoDate, toPar, showTime } from '../js/model.js';
import { byHole, overview, suggestions, roundSummary, missesByClub } from '../js/analysis.js';
import { applyCourse, COURSE_VERSION } from '../js/course.js';
import { exportJson, parseJson, applySetup, exportCsv, csvTemplate, parseCsv, parseCsvRows } from '../js/io.js';

function sample(rounds = 1, edit = () => {}) {
  const d = blankData(); d.holes.forEach(h => { h.par = 4; }); d.clubs.forEach((c, i) => { c.total = 250 - i * 12; });
  for (let k = 0; k < rounds; k++) {
    const r = newRound(d, { date: `2026-05-0${k + 1}`, nines: ['hillside', 'lakeside'], tee: 'tee1' }); r.savedAt = '2026-05-09T20:00:00.000Z';
    r.holes.forEach((e, i) => { Object.assign(e, { score: 5, putts: 2, penalties: 0, teeClub: 'dr', fairway: 'hit', approachClub: '7i', approachMiss: 'green' }); edit(e, i, k); }); d.rounds.push(r);
  }
  return d;
}
test('all 27 holes exist and start without invented values', () => {
  const d = blankData(); assert.equal(d.holes.length, 27); assert.equal(new Set(d.holes.map(h => h.id)).size, 27);
  assert.ok(d.holes.every(h => h.par === null && h.handicap === null && !Object.keys(h.yards).length && !h.diagram.length)); assert.ok(d.clubs.every(c => c.carry === null && c.total === null));
});
test('any two nines make 18 holes', () => { const d = blankData(); for (const a of ['hillside', 'valleyside', 'lakeside']) for (const b of ['hillside', 'valleyside', 'lakeside']) assert.equal(playingHoles(d, [a, b]).length, 18); });
test('JSON backup restores exactly', () => { const d = sample(3, (e, i) => { e.note = i === 2 ? 'Wind, "gusty"\nfrom left <b>' : ''; }); d.draft = newRound(d, { date: '2026-06-01', nines: ['lakeside', 'lakeside'], tee: 'tee1' }); assert.deepEqual(parseJson(exportJson(d)).data, d); });
test('damaged files are refused with a reason', () => {
  assert.throws(() => parseJson('{oops'), /not readable/); assert.throws(() => parseJson('{"app":"x"}'), /not made for/);
  const change = f => { const j = JSON.parse(exportJson(sample())); f(j.data); return JSON.stringify(j); };
  assert.throws(() => parseJson(change(d => d.holes.pop())), /26 holes/); assert.throws(() => parseJson(change(d => { d.rounds[0].holes[3].score = 99; })), /hole 4 score/);
  assert.throws(() => parseJson(change(d => { d.rounds.push(d.rounds[0]); })), /same ID twice/); assert.throws(() => parseJson(change(d => { d.rounds[0].holes[0].holeId = 'lakeside-9'; })), /does not match/);
});
test('CSV round trip keeps every field, including commas, quotes and line breaks', () => {
  const d = sample(2, (e, i) => { if (i === 4) e.note = 'Left, "long"\nand wet'; if (i === 5) Object.assign(e, { score: null, putts: null, penalties: null, teeClub: '', fairway: '', approachClub: '', approachMiss: '' }); });
  assert.deepEqual(parseCsv(exportCsv(d), d).map(r => ({ ...r, savedAt: null })), d.rounds.map(r => ({ ...r, savedAt: null })));
});
test('CSV template imports once dated, and bad rows name their line', () => {
  const d = sample(0), t = csvTemplate(d); assert.throws(() => parseCsv(t, d), /Line 2: date/);
  const rows = parseCsvRows(t); assert.equal(rows.length, 19); const filled = t.replaceAll('round-1,,', 'round-1,2026-05-01,'); assert.equal(parseCsv(filled, d)[0].holes.length, 18);
  assert.throws(() => parseCsv(filled.replace('Hillside,3,4,,,,', 'Hillside,3,4,5,,9 Wedge,'), d), /Line 4: "9 Wedge"/);
});
test('setup import keeps rounds, written plans and logged clubs', () => {
  const d = sample(1); d.holes[0].plan.target = 'Mine'; d.clubs[0].carry = 240;
  const n = applySetup(d, { holes: [{ nine: 'hillside', number: 1, par: 5, plan: { target: 'Theirs', greenNotes: 'New' } }], clubs: [{ id: 'dr', name: 'Driver', short: 'Dr', total: 260 }] });
  assert.equal(n.holes[0].par, 5); assert.equal(n.holes[0].plan.target, 'Mine'); assert.equal(n.holes[0].plan.greenNotes, 'New'); assert.deepEqual(n.rounds, d.rounds);
  assert.equal(n.clubs[0].carry, 240); assert.deepEqual(n.clubs.map(c => [c.id, c.active]), [['dr', true], ['7i', false]]);
});
test('review math', () => {
  const d = sample(2, (e, i) => { if (i === 0) Object.assign(e, { score: 7, penalties: 1, putts: 3, fairway: 'right' }); });
  const o = overview(d); assert.equal(o.avgScore, 92); assert.equal(o.avgOver, 20); assert.equal(o.penalties, 2); assert.equal(o.threePutts, 2); assert.equal(o.fairwaysHit, 34); assert.equal(o.greensHit, 0);
  assert.equal(byHole(d)[0].hole.id, 'hillside-1'); assert.equal(byHole(d)[0].avgOver, 3); assert.equal(missesByClub(d).find(m => m.club.id === 'dr').tee.right, 2);
});
test('unknown par never turns into a made-up number', () => { const d = sample(1); d.holes[0].par = null; d.rounds[0].holes[0].par = null; assert.equal(roundSummary(d, d.rounds[0]).over, null); assert.equal(byHole(d).find(b => b.hole.id === 'hillside-1').avgOver, null); });
test('suggestions need three rounds and show their evidence', () => {
  const miss = (e, i) => { if (i === 0) { e.fairway = 'left'; e.approachMiss = 'short'; } };
  assert.equal(suggestions(sample(2, miss)).length, 0); const s = suggestions(sample(3, miss)); assert.deepEqual(s.map(x => x.field), ['target', 'greenNotes']); assert.match(s[0].reason, /3 of 3/);
});
test('suggestions never change the plan, and stay quiet after a decision', () => {
  const d = sample(3, (e, i) => { if (i === 0) e.fairway = 'left'; }), before = structuredClone(d), [s] = suggestions(d); assert.deepEqual(d, before);
  d.decisions.push({ id: 'x', key: s.key, action: 'dismissed', evidence: s.evidence }); assert.equal(suggestions(d).length, 0); d.decisions[0].action = 'undone'; assert.equal(suggestions(d).length, 1);
});
test('repeat penalties suggest the next shorter club', () => { const s = suggestions(sample(3, (e, i) => { if (i === 0) e.penalties = 1; })); assert.equal(s[0].to, '3 Wood'); });
test('the better-scoring club is suggested when both have enough use', () => { const s = suggestions(sample(6, (e, i, k) => { if (i === 0 && k > 2) Object.assign(e, { teeClub: '5w', score: 4 }); })); assert.equal(s[0].to, '5 Wood'); });
test('dates, 12-hour time and backup reminder', () => {
  assert.throws(() => isoDate('2026-02-30')); assert.equal(toPar(0), 'E'); assert.match(showTime('2026-05-09T20:00:00.000Z'), /(AM|PM)$/);
  const d = blankData(new Date('2026-01-01')); assert.equal(backupDue(d, new Date('2026-01-30')), false); assert.equal(backupDue(d, new Date('2026-01-31')), true); d.settings.lastBackupAt = '2026-01-31T00:00:00.000Z'; assert.equal(backupDue(d, new Date('2026-02-20')), false);
  assert.deepEqual(cleanData(d), d);
});

test('real outlines are kept, checked, and replace only an untouched draft', () => {
  const draft = [{ id: 'd', type: 'green', x: 50, y: 50, s: 2, r: 0, label: '' }], real = [{ id: 'f', type: 'fairway', x: 50, y: 80, s: 1, r: 0, label: '', pts: [[-5, 60], [5, 60], [0, -60]] }];
  const hole = (diagram, more = {}) => ({ holes: [{ nine: 'lakeside', number: 1, diagram, ...more }] }), at = d => d.holes.find(h => h.id === 'lakeside-1');
  const old = applySetup(blankData(), hole(draft)); assert.deepEqual(at(applySetup(old, hole(real, { replaces: draft }))).diagram, real);
  at(old).diagram[0].x = 40; assert.equal(at(applySetup(old, hole(real, { replaces: draft }))).diagram[0].x, 40);
  for (const pts of [[[1]], [['a', 2]], [[null, 2]], [[999, 2]], 'x']) assert.throws(() => applySetup(blankData(), hole([{ ...real[0], pts }])), /outline/);
});

test('built-in course fills blanks once and leaves the player\'s own work alone', () => {
  const d = blankData(); d.holes[0].par = 5; d.holes[1].diagram = [{ id: 'mine', type: 'green', x: 50, y: 50, s: 1, r: 0, label: '' }]; assert.equal(applyCourse(d), true);
  assert.equal(d.holes[0].par, 5); assert.equal(d.holes[1].diagram.length, 1); assert.ok(d.holes.slice(2).every(h => h.par && h.diagram.length)); assert.equal(d.settings.course, COURSE_VERSION); assert.deepEqual(cleanData(structuredClone(d)), d);
  d.holes[2].diagram = []; assert.equal(applyCourse(d), false); assert.equal(d.holes[2].diagram.length, 0, 'a cleared sketch stays cleared');
  assert.ok(d.clubs.every(c => c.carry === null && c.total === null && !c.note)); assert.ok(d.holes.every(h => !h.plan.greenNotes)); assert.equal(d.settings.index, null);
});
