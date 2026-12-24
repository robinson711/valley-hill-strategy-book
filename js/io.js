// Backup, setup and CSV formats. Pure functions: the caller decides when to save.
import { APP, SCHEMA, NINES, FAIRWAY, APPROACH, nineName, cleanData, cleanHole, cleanClub, cleanRound, holeMap, isoDate, uid } from './model.js';

export const exportJson = (data, now = new Date()) => JSON.stringify({ app: APP, schema: SCHEMA, kind: 'backup', exportedAt: now.toISOString(), data }, null, 2);

export function parseJson(text) {
  let f;
  try { f = JSON.parse(text); } catch { throw new Error('This file is not readable JSON. It may be damaged or incomplete.'); }
  if (f?.app !== APP) throw new Error('This file was not made for Valley Hill Strategy Book.');
  if (!(f.schema <= SCHEMA)) throw new Error('This file comes from a newer version of the app. Update the app first.');
  if (f.kind === 'backup') return { kind: 'backup', exportedAt: f.exportedAt, data: cleanData(f.data) };
  if (f.kind === 'setup') return { kind: 'setup', setup: f.data ?? {} };
  throw new Error('This file is neither a backup nor a setup file.');
}

// A setup file fills in course and club details. It never removes rounds, plans or diagrams.
export function applySetup(data, setup) {
  const next = structuredClone(data);
  if (setup.tees) next.tees = setup.tees;
  for (const h of setup.holes ?? []) {
    const c = cleanHole(h), mine = next.holes.find(x => x.id === c.id);
    if (c.par !== null) mine.par = c.par;
    if (c.handicap !== null) mine.handicap = c.handicap;
    Object.assign(mine.yards, c.yards);
    for (const k of Object.keys(c.plan)) if (c.plan[k].length && !mine.plan[k].length) mine.plan[k] = c.plan[k];
    // `replaces` names an earlier draft sketch. Only an untouched draft is replaced; an edited sketch stays.
    const untouched = h.replaces && JSON.stringify(mine.diagram) === JSON.stringify(cleanHole({ ...h, diagram: h.replaces }).diagram);
    if (c.diagram.length && (!mine.diagram.length || untouched)) mine.diagram = c.diagram;
  }
  if (setup.clubs) {
    const incoming = setup.clubs.map(cleanClub), ids = new Set(incoming.map(c => c.id));
    const inUse = new Set([...next.rounds, ...(next.draft ? [next.draft] : [])].flatMap(r => r.holes.flatMap(e => [e.teeClub, e.approachClub])));
    const merged = incoming.map(c => { const old = next.clubs.find(o => o.id === c.id); return old ? { ...c, carry: c.carry ?? old.carry, miss: c.miss || old.miss, note: c.note || old.note } : c; });
    next.clubs = [...merged, ...next.clubs.filter(c => !ids.has(c.id) && inUse.has(c.id)).map(c => ({ ...c, active: false }))];
  }
  if (setup.settings) for (const k of ['index', 'goals', 'nines', 'tee']) if (setup.settings[k] !== undefined) next.settings[k] = setup.settings[k];
  return cleanData(next);
}

// ---- CSV ---------------------------------------------------------------
export const CSV_COLUMNS = ['round_id', 'date', 'tee', 'position', 'nine', 'hole', 'par', 'score', 'to_par', 'tee_club', 'fairway', 'approach_club', 'approach_result', 'putts', 'penalties', 'hole_note', 'round_note'];
const cell = v => { const s = v == null ? '' : String(v); return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export const csvText = rows => [CSV_COLUMNS, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';

export function exportCsv(data) {
  const club = id => data.clubs.find(c => c.id === id)?.name ?? id, tee = id => data.tees.find(t => t.id === id)?.name ?? id, holes = holeMap(data);
  return csvText(data.rounds.flatMap(r => r.holes.map((e, i) => {
    const h = holes.get(e.holeId), par = e.par ?? h.par;
    return [r.id, r.date, tee(r.tee), i + 1, nineName(h.nine), h.number, par, e.score, par !== null && e.score !== null ? e.score - par : '', club(e.teeClub), e.fairway, club(e.approachClub), e.approachMiss, e.putts, e.penalties, e.note, r.note];
  })));
}
export function csvTemplate(data) {
  const s = data.settings, tee = data.tees.find(t => t.id === s.tee).name, holes = holeMap(data);
  return csvText(s.nines.flatMap((n, k) => Array.from({ length: 9 }, (_, i) => ['round-1', '', tee, k * 9 + i + 1, nineName(n), i + 1, holes.get(`${n}-${i + 1}`).par, '', '', '', '', '', '', '', '', '', ''])));
}
export function parseCsvRows(text) {
  const rows = [[]]; let cur = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  const endCell = () => { rows.at(-1).push(cur); cur = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (c === ',') endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else if (c !== '\r') cur += c;
  }
  if (q) throw new Error('The CSV file ends in the middle of a quoted value.');
  endCell();
  return rows.filter(r => r.some(v => v !== ''));
}
export function parseCsv(text, data) {
  const [head, ...rows] = parseCsvRows(text);
  const missing = ['round_id', 'date', 'position', 'nine', 'hole', 'score'].filter(c => !head?.includes(c));
  if (missing.length) throw new Error(`The CSV is missing these columns: ${missing.join(', ')}.`);
  const recs = rows.map((r, i) => ({ line: i + 2, ...Object.fromEntries(head.map((h, k) => [h, r[k] ?? ''])) }));
  const lookup = (list, v, what, line) => {
    if (!v) return '';
    const t = v.trim().toLowerCase(), hit = list.find(x => [x.name, x.short, x.id].some(n => n?.toLowerCase() === t));
    if (!hit) throw new Error(`Line ${line}: "${v}" is not one of your ${what}.`);
    return hit.id;
  };
  const word = (v, allowed, line) => { if (!v) return ''; const t = v.trim().toLowerCase(), hit = allowed.find(([k, n]) => k === t || n.toLowerCase() === t); if (!hit) throw new Error(`Line ${line}: "${v}" is not a known result.`); return hit[0]; };
  const groups = Map.groupBy ? Map.groupBy(recs, r => r.round_id) : recs.reduce((m, r) => m.set(r.round_id, [...(m.get(r.round_id) ?? []), r]), new Map());
  return [...groups].map(([rid, list]) => {
    list.sort((a, b) => a.position - b.position);
    if (list.length !== 18 || list.some((r, i) => Number(r.position) !== i + 1)) throw new Error(`Round "${rid}" needs 18 rows, with positions 1 through 18.`);
    const nineOf = r => NINES.find(n => n.name.toLowerCase() === r.nine.trim().toLowerCase())?.id ?? (() => { throw new Error(`Line ${r.line}: unknown nine "${r.nine}".`); })();
    const nines = [nineOf(list[0]), nineOf(list[9])];
    // "round-1" is the template's sample ID, so give those rounds a fresh one.
    return cleanRound({ id: !rid || /^round-\d+$/.test(rid) ? uid() : rid, date: isoDate(list[0].date, `Line ${list[0].line}: date`), nines, tee: lookup(data.tees, list[0].tee, 'tees', list[0].line), note: list[0].round_note ?? '', savedAt: new Date().toISOString(),
      holes: list.map(r => ({ holeId: `${nineOf(r)}-${Number(r.hole)}`, par: r.par, score: r.score, teeClub: lookup(data.clubs, r.tee_club, 'clubs', r.line), fairway: word(r.fairway, FAIRWAY, r.line),
        approachClub: lookup(data.clubs, r.approach_club, 'clubs', r.line), approachMiss: word(r.approach_result, APPROACH, r.line), putts: r.putts, penalties: r.penalties, note: r.hole_note ?? '' })) });
  });
}
