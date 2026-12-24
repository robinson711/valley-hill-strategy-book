// Post-round review only. Round mode never imports this file (a test enforces it).
import { holeMap, nineName } from './model.js';
export const MIN_ROUNDS = 3;
const count = (list, f) => list.filter(f).length;
const avg = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;

export function entries(data) {
  const holes = holeMap(data);
  return data.rounds.flatMap(r => r.holes.filter(e => e.score !== null).map(e => {
    const par = e.par ?? holes.get(e.holeId).par;
    return { ...e, roundId: r.id, date: r.date, par, over: par === null ? null : e.score - par };
  }));
}
export function roundSummary(data, r) {
  const holes = holeMap(data), played = r.holes.filter(e => e.score !== null);
  const known = played.map(e => ({ e, par: e.par ?? holes.get(e.holeId).par })).filter(x => x.par !== null);
  return { played: played.length, score: played.reduce((a, e) => a + e.score, 0), over: known.length === played.length && played.length ? known.reduce((a, x) => a + x.e.score - x.par, 0) : null,
    putts: played.reduce((a, e) => a + (e.putts ?? 0), 0), puttsKnown: played.every(e => e.putts !== null), penalties: played.reduce((a, e) => a + (e.penalties ?? 0), 0) };
}
export function byHole(data) {
  const all = entries(data);
  return data.holes.map(h => {
    const list = all.filter(e => e.holeId === h.id), over = list.filter(e => e.over !== null).map(e => e.over);
    return { hole: h, name: `${nineName(h.nine)} ${h.number}`, times: list.length, avgOver: avg(over), totalOver: over.reduce((a, b) => a + b, 0),
      penalties: list.reduce((a, e) => a + (e.penalties ?? 0), 0), threePutts: count(list, e => e.putts >= 3), fairwayMisses: count(list, e => e.fairway && e.fairway !== 'hit') };
  }).filter(x => x.times).sort((a, b) => (b.avgOver ?? -99) - (a.avgOver ?? -99) || b.times - a.times);
}
export function overview(data) {
  const all = entries(data), full = data.rounds.map(r => roundSummary(data, r)).filter(s => s.played === 18);
  const fw = all.filter(e => e.fairway), gir = all.filter(e => e.putts !== null && e.par !== null), putts = all.filter(e => e.putts !== null);
  return { rounds: data.rounds.length, fullRounds: full.length, avgScore: avg(full.map(s => s.score)), avgOver: avg(full.filter(s => s.over !== null).map(s => s.over)),
    penalties: all.reduce((a, e) => a + (e.penalties ?? 0), 0), threePutts: count(putts, e => e.putts >= 3),
    fairwaysHit: count(fw, e => e.fairway === 'hit'), fairways: fw.length, greensHit: count(gir, e => e.score - e.putts <= e.par - 2), greens: gir.length };
}
// Tee shots on par 3s are aimed at the green, so their miss counts with approaches.
export function missesByClub(data) {
  const out = new Map(data.clubs.map(c => [c.id, { club: c, tee: {}, teeN: 0, approach: {}, approachN: 0 }]));
  for (const e of entries(data)) {
    const t = out.get(e.teeClub);
    if (t && e.fairway) { t.teeN++; t.tee[e.fairway] = (t.tee[e.fairway] ?? 0) + 1; }
    const a = out.get(e.par === 3 ? (e.approachClub || e.teeClub) : e.approachClub);
    if (a && e.approachMiss) { a.approachN++; a.approach[e.approachMiss] = (a.approach[e.approachMiss] ?? 0) + 1; }
  }
  return [...out.values()].filter(x => x.teeN || x.approachN);
}

const append = (old, line) => old.trim() ? `${old.trim()}\n${line}` : line;
const other = { left: 'right', right: 'left' };

export function suggestions(data) {
  const all = entries(data), out = [], clubName = id => data.clubs.find(c => c.id === id)?.name;
  for (const hole of data.holes) {
    const list = all.filter(e => e.holeId === hole.id), rounds = new Set(list.map(e => e.roundId)).size;
    if (rounds < MIN_ROUNDS) continue;
    const add = (rule, field, to, reason) => out.push({ key: `${hole.id}:${rule}`, holeId: hole.id, field, from: hole.plan[field], to, reason, evidence: list.length });

    const fw = list.filter(e => e.fairway);
    if (fw.length >= MIN_ROUNDS) for (const side of ['left', 'right']) {
      const n = count(fw, e => e.fairway === side);
      if (n / fw.length >= 0.6) add(`tee-${side}`, 'target', append(hole.plan.target, `Aim farther ${other[side]} off the tee.`), `${n} of ${fw.length} tee shots missed ${side}.`);
    }

    // Tee club: compare clubs you have actually used here; otherwise step down after repeated penalties.
    const used = new Map();
    for (const e of list) if (e.teeClub && e.over !== null && clubName(e.teeClub)) used.set(e.teeClub, [...(used.get(e.teeClub) ?? []), e]);
    const ranked = [...used].filter(([, l]) => l.length >= MIN_ROUNDS).map(([id, l]) => ({ id, n: l.length, avg: avg(l.map(e => e.over)) })).sort((a, b) => a.avg - b.avg);
    const best = ranked[0], worst = ranked.at(-1);
    if (ranked.length > 1 && worst.avg - best.avg >= 0.5) {
      if (hole.plan.teeClub !== clubName(best.id)) add(`club-${best.id}`, 'teeClub', clubName(best.id), `Average ${best.avg.toFixed(1)} over par with ${clubName(best.id)} (${best.n} times), ${worst.avg.toFixed(1)} with ${clubName(worst.id)} (${worst.n} times).`);
    } else if (hole.par !== 3) {
      const [id, l] = [...used].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
      const pen = l ? count(l, e => e.penalties > 0) : 0;
      if (l && l.length >= MIN_ROUNDS && pen >= 2 && pen / l.length >= 0.4) {
        const from = data.clubs.find(c => c.id === id), dist = c => c.carry ?? c.total;
        const next = data.clubs.filter(c => c.active && c.id !== 'pt' && dist(c) !== null && dist(from) !== null && dist(c) < dist(from)).sort((a, b) => dist(b) - dist(a))[0];
        if (next && hole.plan.teeClub !== next.name) add(`penalty-${id}`, 'teeClub', next.name, `Penalties in ${pen} of ${l.length} rounds hitting ${from.name} here. ${next.name} is your next shorter club.`);
      }
    }

    const ap = list.filter(e => e.approachMiss);
    if (ap.length >= MIN_ROUNDS) {
      const n = d => count(ap, e => e.approachMiss === d);
      if (n('short') / ap.length >= 0.5) add('approach-short', 'greenNotes', append(hole.plan.greenNotes, 'Take one more club into this green.'), `${n('short')} of ${ap.length} approaches finished short.`);
      if (n('long') / ap.length >= 0.5) add('approach-long', 'greenNotes', append(hole.plan.greenNotes, 'Take one less club into this green.'), `${n('long')} of ${ap.length} approaches finished long.`);
      for (const side of ['left', 'right']) if (n(side) / ap.length >= 0.6) add(`approach-${side}`, 'greenNotes', append(hole.plan.greenNotes, `Favor the ${other[side]} side on the approach.`), `${n(side)} of ${ap.length} approaches missed ${side}.`);
    }
    const pt = list.filter(e => e.putts !== null), three = count(pt, e => e.putts >= 3);
    if (pt.length >= MIN_ROUNDS && three >= 2 && three / pt.length >= 0.4) add('three-putt', 'greenNotes', append(hole.plan.greenNotes, 'First putt: focus on distance, not the line.'), `Three or more putts in ${three} of ${pt.length} rounds.`);
  }
  // A decided suggestion stays quiet until three more rounds are logged on that hole.
  return out.filter(s => {
    const last = data.decisions.filter(d => d.key === s.key && d.action !== 'undone').at(-1);
    return !last || s.evidence >= last.evidence + MIN_ROUNDS;
  });
}
