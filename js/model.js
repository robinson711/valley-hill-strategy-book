// Data shapes, defaults and validation. No browser APIs, so tests can run it in Node.
export const APP = 'valley-hill-strategy-book';
export const SCHEMA = 1;
export const NINES = [
  { id: 'hillside', name: 'Hillside' },
  { id: 'valleyside', name: 'Valleyside' },
  { id: 'lakeside', name: 'Lakeside' },
];
export const nineName = id => NINES.find(n => n.id === id)?.name ?? id;
export const FAIRWAY = [['hit', 'Hit'], ['left', 'Left'], ['right', 'Right'], ['short', 'Short']];
export const APPROACH = [['green', 'On green'], ['left', 'Left'], ['right', 'Right'], ['short', 'Short'], ['long', 'Long']];
export const MISSES = [['', 'Needs entry'], ['straight', 'Straight'], ['left', 'Left'], ['right', 'Right'], ['short', 'Short'], ['long', 'Long'], ['both', 'Both ways']];
export const PLAN_FIELDS = [
  ['teeClub', 'Tee club'], ['target', 'Target'], ['preferredMiss', 'Preferred miss'],
  ['avoid', 'Avoid'], ['layup', 'Layup number'], ['greenNotes', 'Green notes'],
];
export const DIAGRAM_TYPES = ['tee', 'green', 'bend', 'bunker', 'water', 'trees', 'target', 'layup', 'fairway'];

const CLUBS = [['dr', 'Driver', 'Dr'], ['3w', '3 Wood', '3W'], ['5w', '5 Wood', '5W'], ['4h', '4 Hybrid', '4H'],
  ['5i', '5 Iron', '5i'], ['6i', '6 Iron', '6i'], ['7i', '7 Iron', '7i'], ['8i', '8 Iron', '8i'], ['9i', '9 Iron', '9i'],
  ['pw', 'Pitching Wedge', 'PW'], ['gw', 'Gap Wedge', 'GW'], ['sw', 'Sand Wedge', 'SW'], ['lw', 'Lob Wedge', 'LW'], ['pt', 'Putter', 'Pt']];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const blankPlan = () => ({ teeClub: '', target: '', preferredMiss: '', avoid: '', layup: '', greenNotes: '', carries: [] });
export const blankHole = (nine, number) => ({ id: `${nine}-${number}`, nine, number, par: null, handicap: null, yards: {}, plan: blankPlan(), diagram: [] });
export const blankClub = (id, name, short) => ({ id, name, short, carry: null, total: null, low: null, high: null, shots: null, miss: '', note: '', active: true });

export function blankData(now = new Date()) {
  return {
    tees: [{ id: 'tee1', name: 'My tee' }],
    holes: NINES.flatMap(n => Array.from({ length: 9 }, (_, i) => blankHole(n.id, i + 1))),
    clubs: CLUBS.map(c => blankClub(...c)),
    rounds: [],
    decisions: [],
    draft: null,
    settings: { nines: ['hillside', 'valleyside'], tee: 'tee1', index: null, goals: [], firstUseAt: now.toISOString(), lastBackupAt: null, course: 0 },
  };
}

export const blankEntry = hole => ({ holeId: hole.id, par: hole.par, score: null, teeClub: '', fairway: '', approachClub: '', approachMiss: '', putts: null, penalties: null, note: '' });

export function newRound(data, { date, nines, tee }) {
  const byId = holeMap(data);
  return {
    id: uid(), date, nines: [...nines], tee, note: '', savedAt: null,
    holes: nines.flatMap(n => Array.from({ length: 9 }, (_, i) => blankEntry(byId.get(`${n}-${i + 1}`)))),
  };
}
export const holeMap = data => new Map(data.holes.map(h => [h.id, h]));
export const playingHoles = (data, nines) => nines.flatMap(n => data.holes.filter(h => h.nine === n).sort((a, b) => a.number - b.number));

// ---- validation -------------------------------------------------------
// Imports are checked completely before anything is written. A bad value stops the import with a readable reason.
const fail = msg => { throw new Error(msg); };
const obj = (v, w) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : fail(`${w} is missing or damaged.`);
const arr = (v, w) => Array.isArray(v) ? v : fail(`${w} is missing or damaged.`);
const str = (v, w, max = 4000) => v == null ? '' : (typeof v === 'string' && v.length <= max) ? v : fail(`${w} is not valid text.`);
const id = (v, w) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v)) ? v : fail(`${w} has an invalid ID.`);
export const int = (v, lo, hi, w) => (v === null || v === undefined || v === '') ? null
  : (Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi) ? Number(v) : fail(`${w} must be a whole number from ${lo} to ${hi}.`);
const num = (v, lo, hi, w) => v == null ? null : (typeof v === 'number' && v >= lo && v <= hi) ? v : fail(`${w} must be from ${lo} to ${hi}.`);
const pick = (v, allowed, w) => (v == null || v === '') ? '' : allowed.includes(v) ? v : fail(`${w} has an unknown value "${v}".`);
const when = (v, w) => v == null ? null : (typeof v === 'string' && !Number.isNaN(Date.parse(v))) ? v : fail(`${w} is not a valid date.`);
export function isoDate(v, w = 'Round date') {
  const ok = typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
  return ok ? v : fail(`${w} "${v}" must look like 2026-05-31.`);
}
const unique = (list, w) => new Set(list.map(x => x.id)).size === list.length ? list : fail(`${w} contains the same ID twice.`);
const nineIds = NINES.map(n => n.id);
const nines2 = (v, w) => (arr(v, w).length === 2 && v.every(n => nineIds.includes(n))) ? [...v] : fail(`${w} must name two nines.`);

export function cleanPlan(p, w) {
  p = obj(p ?? {}, `${w} plan`);
  const out = blankPlan();
  for (const [k] of PLAN_FIELDS) out[k] = str(p[k], `${w} ${k}`);
  out.carries = arr(p.carries ?? [], `${w} carries`).map(c => ({ label: str(c?.label, `${w} carry label`, 200), yards: int(c?.yards, 0, 700, `${w} carry`), tee: str(c?.tee, `${w} carry tee`, 64) }));
  return out;
}
export function cleanHole(h) {
  obj(h, 'A hole');
  const nine = nineIds.includes(h.nine) ? h.nine : fail(`Unknown nine "${h.nine}".`);
  const number = int(h.number, 1, 9, `${nineName(nine)} hole number`) ?? fail('A hole number is missing.');
  const w = `${nineName(nine)} ${number}`;
  const yards = {};
  for (const [k, v] of Object.entries(obj(h.yards ?? {}, `${w} yardages`))) { const y = int(v, 30, 800, `${w} yardage`); if (y !== null) yards[id(k, 'A tee')] = y; }
  return {
    id: `${nine}-${number}`, nine, number, par: int(h.par, 3, 6, `${w} par`), handicap: int(h.handicap, 1, 27, `${w} handicap`), yards,
    plan: cleanPlan(h.plan, w),
    diagram: arr(h.diagram ?? [], `${w} diagram`).map(d => ({
      id: id(d?.id, `${w} diagram item`), type: DIAGRAM_TYPES.includes(d.type) ? d.type : fail(`${w} diagram has an unknown item.`),
      x: num(d.x, 0, 100, `${w} diagram`) ?? 50, y: num(d.y, 0, 160, `${w} diagram`) ?? 80, s: num(d.s, 0.3, 5, `${w} diagram size`) ?? 1,
      r: num(d.r, -360, 360, `${w} diagram angle`) ?? 0, label: str(d.label, `${w} diagram label`, 60),
      // Optional real outline, as points around x and y. Without it the app draws its generic shape.
      ...(d.pts == null ? {} : { pts: arr(d.pts, `${w} diagram outline`).map(p => arr(p, `${w} diagram outline`).length === 2 ? p.map(v => num(v, -200, 200, `${w} diagram outline`) ?? fail(`${w} diagram outline is damaged.`)) : fail(`${w} diagram outline is damaged.`)) }),
    })),
  };
}
export function cleanClub(c) {
  const name = str(obj(c, 'A club').name, 'Club name', 60).trim() || fail('A club has no name.');
  return { id: id(c.id, name), name, short: str(c.short, `${name} short name`, 8) || name.slice(0, 5),
    carry: int(c.carry, 0, 400, `${name} carry`), total: int(c.total, 0, 450, `${name} total`), low: int(c.low, 0, 450, `${name} low`), high: int(c.high, 0, 450, `${name} high`),
    shots: int(c.shots, 0, 100000, `${name} shots`), miss: pick(c.miss, MISSES.map(m => m[0]), `${name} miss`), note: str(c.note, `${name} note`), active: c.active !== false };
}
export function cleanRound(r) {
  obj(r, 'A round');
  const date = isoDate(r.date), nines = nines2(r.nines, `Round ${date}`);
  const holes = arr(r.holes, `Round ${date} holes`);
  if (holes.length !== 18) fail(`Round ${date} must have 18 hole entries.`);
  return {
    id: id(r.id, `Round ${date}`), date, nines, tee: str(r.tee, 'Round tee', 64), note: str(r.note, 'Round note'), savedAt: when(r.savedAt, 'Round save time'),
    holes: holes.map((e, i) => {
      const want = `${nines[Math.floor(i / 9)]}-${i % 9 + 1}`, w = `Round ${date}, hole ${i + 1}`;
      if (obj(e, w).holeId !== want) fail(`${w} does not match its nine.`);
      return { holeId: want, par: int(e.par, 3, 6, `${w} par`), score: int(e.score, 1, 20, `${w} score`), teeClub: str(e.teeClub, w, 64),
        fairway: pick(e.fairway, FAIRWAY.map(f => f[0]), `${w} fairway`), approachClub: str(e.approachClub, w, 64), approachMiss: pick(e.approachMiss, APPROACH.map(f => f[0]), `${w} approach`),
        putts: int(e.putts, 0, 10, `${w} putts`), penalties: int(e.penalties, 0, 10, `${w} penalties`), note: str(e.note, `${w} note`) };
    }),
  };
}
const cleanDecision = d => ({ id: id(obj(d, 'A plan change').id, 'A plan change'), key: str(d.key, 'Plan change', 200), holeId: str(d.holeId, 'Plan change', 64), field: pick(d.field, PLAN_FIELDS.map(f => f[0]), 'Plan change'),
  action: pick(d.action, ['approved', 'dismissed', 'undone'], 'Plan change'), from: str(d.from, 'Plan change', 8000), to: str(d.to, 'Plan change', 8000), reason: str(d.reason, 'Plan change'), evidence: int(d.evidence, 0, 100000, 'Plan change') ?? 0, at: when(d.at, 'Plan change') });
const cleanTee = t => ({ id: id(obj(t, 'A tee').id, 'A tee'), name: str(t.name, 'Tee name', 40).trim() || fail('A tee has no name.') });

export function cleanData(d) {
  obj(d, 'The backup data');
  const tees = unique(arr(d.tees, 'The tee list').map(cleanTee), 'The tee list');
  if (!tees.length) fail('The backup has no tees.');
  const holes = unique(arr(d.holes, 'The hole list').map(cleanHole), 'The hole list');
  if (holes.length !== 27) fail(`The backup has ${holes.length} holes instead of 27.`);
  const s = obj(d.settings, 'The settings');
  return {
    tees, holes, clubs: unique(arr(d.clubs, 'The club list').map(cleanClub), 'The club list'),
    rounds: unique(arr(d.rounds, 'The round list').map(cleanRound), 'The round list'),
    decisions: unique(arr(d.decisions ?? [], 'Plan changes').map(cleanDecision), 'Plan changes'),
    draft: d.draft ? cleanRound(d.draft) : null,
    settings: { nines: nines2(s.nines, 'The chosen nines'), tee: tees.some(t => t.id === s.tee) ? s.tee : tees[0].id, index: num(s.index, -10, 54, 'Handicap index'),
      goals: arr(s.goals ?? [], 'Goals').map(g => num(g, -10, 54, 'A goal')), firstUseAt: when(s.firstUseAt, 'First use'), lastBackupAt: when(s.lastBackupAt, 'Last backup'), course: int(s.course, 0, 100000, 'Course version') ?? 0 },
  };
}

// ---- small display helpers ---------------------------------------------
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const showDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const showTime = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const toPar = n => n === 0 ? 'E' : n > 0 ? `+${n}` : `−${Math.abs(n)}`;
export function backupDue(data, now = new Date()) {
  const s = data.settings, last = s.lastBackupAt || s.firstUseAt;
  return !!last && now - new Date(last) >= 30 * 864e5;
}
