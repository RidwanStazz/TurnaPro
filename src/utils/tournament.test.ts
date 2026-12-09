import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMatchResult,
  buildDrawSlots,
  buildEmptyDrawSlots,
  buildHybridKnockoutFromStandings,
  computeStandings,
  generateSeedOrder,
  generateTournamentMatches,
  getTournamentPodium,
  hasTournamentStartedMatches,
  isTournamentSetupLocked,
  unlockMatchResult,
} from './bracket';
import {
  applyBadmintonSetInputs,
  applyPointDelta,
  canCompleteMatch,
  commitBadmintonSet,
  evaluateRacketSetStatus,
  getEffectiveBestOf,
  getPresetConfig,
} from './sports';
import {
  formatDateTimeId,
  formatShortDateTimeId,
  formatTimeOnlyId,
  toDateTimeLocalValue,
} from './datetime';
import { Participant, Tournament } from '../types/tournament';

function makeParticipants(count: number): Participant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Team ${idx + 1}`,
    seed: idx + 1,
  }));
}

function makeBaseTournament(
  overrides: Partial<Tournament> = {}
): Tournament {
  const participants = overrides.participants ?? makeParticipants(6);
  const format = overrides.format ?? 'single_elim';
  const groupCount = overrides.groupCount ?? 2;
  return {
    id: 't1',
    name: 'Test Cup',
    createdAt: 1,
    updatedAt: 1,
    sport: getPresetConfig('badminton'),
    format,
    groupCount,
    advancePerGroup: 2,
    includeThirdPlace: true,
    participants,
    drawSlots: buildDrawSlots(participants, format, groupCount),
    drawLocked: true,
    knockoutGenerated: false,
    matches: [],
    pointPenalties: {},
    ...overrides,
  };
}

test('generateSeedOrder produces balanced 8-slot seeding', () => {
  assert.deepEqual(generateSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
});

test('single elimination with 6 participants generates 2 Auto-BYE matches in R1', () => {
  const t = makeBaseTournament({ format: 'single_elim' });
  const matches = generateTournamentMatches(t);
  const r1 = matches.filter((m) => m.section === 'single' && m.round === 1);
  assert.equal(r1.length, 4);
  const byeMatches = r1.filter((m) => m.isByeMatch);
  assert.equal(byeMatches.length, 2);
  // Seed #1 (p1) and Seed #2 (p2) advance automatically to Semifinal
  const semis = matches.filter((m) => m.section === 'single' && m.round === 2);
  assert.equal(semis[0].participantAId, 'p1');
  assert.equal(semis[1].participantAId, 'p2');
  // 3rd place match is included
  assert.equal(matches.some((m) => m.section === 'third_place'), true);
});

test('double elimination builds upper, lower, and grand final and propagates winner/loser', () => {
  const t = makeBaseTournament({
    format: 'double_elim',
    participants: makeParticipants(4),
    sport: getPresetConfig('esports'),
  });
  let matches = generateTournamentMatches(t);
  const ubR1 = matches.filter((m) => m.section === 'upper' && m.round === 1);
  assert.equal(ubR1.length, 2);
  assert.equal(matches.some((m) => m.section === 'lower'), true);
  assert.equal(matches.some((m) => m.section === 'grand_final'), true);

  // Complete UB R1 Match 1 (p1 beats p4)
  matches = matches.map((m) =>
    m.id === ubR1[0].id ? { ...m, scoreA: 2, scoreB: 0 } : m
  );
  matches = applyMatchResult(matches, ubR1[0].id, t.sport);
  const ubFinal = matches.find((m) => m.section === 'upper' && m.round === 2)!;
  const lbR1 = matches.find((m) => m.section === 'lower' && m.round === 1)!;
  assert.equal(ubFinal.participantAId, 'p1');
  assert.equal(lbR1.participantAId, 'p4');
});

test('badminton 21-point deuce, max cap 30, and manual per-set input', () => {
  const sport = getPresetConfig('badminton');
  const deuce = evaluateRacketSetStatus(20, 20, 0, 0, sport);
  assert.equal(deuce.isDeuce, true);
  assert.equal(deuce.setWinner, null);

  const win22 = evaluateRacketSetStatus(22, 20, 0, 0, sport);
  assert.equal(win22.setWinner, 'A');

  const max29 = evaluateRacketSetStatus(29, 29, 0, 0, sport);
  assert.equal(max29.isMaxCap, true);

  const cap30 = evaluateRacketSetStatus(30, 29, 0, 0, sport);
  assert.equal(cap30.setWinner, 'A');

  const t = makeBaseTournament();
  const matches = generateTournamentMatches(t);
  const m2 = matches.find((m) => m.matchNumber === 2)!;
  const manualRes = applyBadmintonSetInputs(m2, sport, [
    { a: 21, b: 15 },
    { a: 21, b: 18 },
    { a: 0, b: 0 },
  ]);
  assert.equal(manualRes.ok, true);
  assert.equal(manualRes.match?.setsA, 2);
  assert.equal(manualRes.match?.setsB, 0);
  assert.equal(canCompleteMatch(manualRes.match!, sport).ok, true);
});

test('badminton live point delta and commit set flow', () => {
  const sport = getPresetConfig('badminton');
  const t = makeBaseTournament();
  const m2 = generateTournamentMatches(t).find((m) => m.matchNumber === 2)!;
  let curr = { ...m2, scoreA: 20, scoreB: 18 };
  curr = applyPointDelta(curr, sport, 'A', 1);
  assert.equal(curr.scoreA, 21);
  curr = commitBadmintonSet(curr, sport);
  assert.equal(curr.setsA, 1);
  assert.equal(curr.scoreA, 0);
  assert.equal(curr.currentSetIndex, 1);
});

test('esports uses finalBestOf and thirdPlaceBestOf overrides', () => {
  const sport = getPresetConfig('esports');
  sport.bestOf = 1;
  sport.finalBestOf = 5;
  sport.thirdPlaceBestOf = 3;

  const t = makeBaseTournament({ sport, format: 'single_elim' });
  const matches = generateTournamentMatches(t);
  const r1 = matches.find((m) => m.matchNumber === 2)!;
  const finalMatch = matches.find((m) => m.section === 'single' && !m.nextMatchId)!;
  const thirdMatch = matches.find((m) => m.section === 'third_place')!;

  assert.equal(getEffectiveBestOf(r1, sport), 1);
  assert.equal(getEffectiveBestOf(finalMatch, sport), 5);
  assert.equal(getEffectiveBestOf(thirdMatch, sport), 3);
});

test('round robin standings calculate points and apply pointPenalties', () => {
  const sport = getPresetConfig('futsal');
  const participants = makeParticipants(4);
  const t = makeBaseTournament({
    sport,
    format: 'round_robin',
    participants,
    pointPenalties: { p1: 2 },
  });
  let matches = generateTournamentMatches(t);
  // Match 1: p1 vs p4 -> p1 wins 2-0
  const m1 = matches[0];
  matches = matches.map((m) =>
    m.id === m1.id ? { ...m, scoreA: 2, scoreB: 0 } : m
  );
  matches = applyMatchResult(matches, m1.id, sport);

  const standings = computeStandings(
    participants,
    matches,
    sport,
    'Liga Utama',
    t.pointPenalties
  );
  const p1Row = standings.find((r) => r.participantId === m1.participantAId)!;
  assert.equal(p1Row.won, 1);
  assert.equal(p1Row.penaltyPoints, 2);
  assert.equal(p1Row.points, 1); // 3 - 2 penalty
});

test('unlockMatchResult restores match and clears downstream propagated slot', () => {
  const t = makeBaseTournament({ format: 'single_elim' });
  let matches = generateTournamentMatches(t);
  const m2 = matches.find((m) => m.matchNumber === 2)!;
  const m2Ready = {
    ...m2,
    setsA: 2,
    setsB: 0,
  };
  matches = matches.map((m) => (m.id === m2.id ? m2Ready : m));
  matches = applyMatchResult(matches, m2.id, t.sport);

  const sf1After = matches.find((m) => m.id === m2.nextMatchId)!;
  assert.equal(sf1After.participantBId, m2.participantAId);

  matches = unlockMatchResult(matches, m2.id);
  const m2Unlocked = matches.find((m) => m.id === m2.id)!;
  const sf1Unlocked = matches.find((m) => m.id === m2.nextMatchId)!;
  assert.equal(m2Unlocked.status, 'live');
  assert.equal(m2Unlocked.winnerId, null);
  assert.equal(sf1Unlocked.participantBId, null);
});

test('hybrid format generates group matches and advances top qualifiers to knockout', () => {
  const sport = getPresetConfig('futsal');
  const participants = makeParticipants(6);
  const t = makeBaseTournament({
    sport,
    format: 'hybrid',
    groupCount: 2,
    advancePerGroup: 2,
    participants,
  });
  let matches = generateTournamentMatches(t);
  assert.equal(matches.every((m) => m.section === 'group'), true);

  // Complete all group matches
  for (const gm of matches) {
    matches = matches.map((m) =>
      m.id === gm.id ? { ...m, scoreA: 1, scoreB: 0 } : m
    );
    matches = applyMatchResult(matches, gm.id, sport);
  }
  const updatedT: Tournament = { ...t, matches };
  const koMatches = buildHybridKnockoutFromStandings(updatedT);
  assert.equal(koMatches.filter((m) => m.section === 'single').length, 3); // 2 SF + 1 Final
  assert.equal(koMatches.some((m) => m.section === 'third_place'), true);
});

test('futsal knockout tie requires penalty shootout before completion', () => {
  const sport = getPresetConfig('futsal');
  const t = makeBaseTournament({ sport, format: 'single_elim' });
  const matches = generateTournamentMatches(t);
  const m2 = matches.find((m) => m.matchNumber === 2)!;
  const tied = { ...m2, scoreA: 2, scoreB: 2 };
  assert.equal(canCompleteMatch(tied, sport).ok, false);
  const withPen = { ...tied, usingPenalties: true, penaltyA: 4, penaltyB: 3 };
  assert.equal(canCompleteMatch(withPen, sport).ok, true);
});

test('getTournamentPodium returns 1st, 2nd, 3rd once finals complete', () => {
  const sport = getPresetConfig('billiard');
  const participants = makeParticipants(4);
  const t = makeBaseTournament({ sport, format: 'single_elim', participants });
  let matches = generateTournamentMatches(t);
  // SF1: p1 vs p4 -> p1 wins 5-2
  const sf1 = matches.find((m) => m.matchNumber === 1)!;
  const sf2 = matches.find((m) => m.matchNumber === 2)!;
  matches = matches.map((m) =>
    m.id === sf1.id ? { ...m, scoreA: 5, scoreB: 2 } : m
  );
  matches = applyMatchResult(matches, sf1.id, sport);
  matches = matches.map((m) =>
    m.id === sf2.id ? { ...m, scoreA: 5, scoreB: 3 } : m
  );
  matches = applyMatchResult(matches, sf2.id, sport);

  const finalM = matches.find((m) => m.section === 'single' && !m.nextMatchId)!;
  const thirdM = matches.find((m) => m.section === 'third_place')!;
  matches = matches.map((m) =>
    m.id === finalM.id ? { ...m, scoreA: 5, scoreB: 4 } : m
  );
  matches = applyMatchResult(matches, finalM.id, sport);
  matches = matches.map((m) =>
    m.id === thirdM.id ? { ...m, scoreA: 5, scoreB: 1 } : m
  );
  matches = applyMatchResult(matches, thirdM.id, sport);

  const podium = getTournamentPodium({ ...t, matches });
  assert.ok(podium);
  assert.equal(podium.first?.id, sf1.participantAId);
  assert.equal(podium.second?.id, sf2.participantAId);
  assert.equal(podium.third?.id, sf1.participantBId);
});

test('datetime helpers format Indonesian date and time strings cleanly', () => {
  const sampleLocal = '2026-12-08T19:30';
  assert.equal(formatDateTimeId(sampleLocal), '8 Des 2026, 19:30');
  assert.equal(formatShortDateTimeId(sampleLocal), '8 Des · 19:30');
  assert.equal(formatTimeOnlyId(sampleLocal), '19:30');
  assert.equal(toDateTimeLocalValue(sampleLocal), '2026-12-08T19:30');
  assert.equal(formatDateTimeId(null), '-');
});

test('matches inherit staggered scheduledAt and record startedAt / completedAt lifecycle', () => {
  const sport = getPresetConfig('futsal');
  const t = makeBaseTournament({
    sport,
    format: 'single_elim',
    scheduledStartAt: '2026-12-08T19:00',
  });
  let matches = generateTournamentMatches(t);
  const nonBye = matches.filter((m) => !m.isByeMatch);
  assert.equal(nonBye[0].scheduledAt, '2026-12-08T19:00');
  assert.equal(nonBye[1].scheduledAt, '2026-12-08T19:30');

  // Scoring starts the match and captures startedAt
  const started = applyPointDelta(nonBye[0], sport, 'A', 1);
  assert.equal(started.status, 'live');
  assert.ok(typeof started.startedAt === 'number' && started.startedAt > 0);

  // Completing records completedAt
  matches = matches.map((m) => (m.id === started.id ? started : m));
  matches = applyMatchResult(matches, started.id, sport);
  const done = matches.find((m) => m.id === started.id)!;
  assert.ok(typeof done.completedAt === 'number' && done.completedAt >= started.startedAt!);

  // Unlocking clears completedAt while preserving startedAt and scheduledAt
  matches = unlockMatchResult(matches, done.id);
  const unlocked = matches.find((m) => m.id === done.id)!;
  assert.equal(unlocked.completedAt, null);
  assert.equal(unlocked.startedAt, done.startedAt);
  assert.equal(unlocked.scheduledAt, '2026-12-08T19:00');
});

test('buildEmptyDrawSlots leaves participantId null by default for single_elim and hybrid', () => {
  const participants = makeParticipants(6);
  const singleEmpty = buildEmptyDrawSlots(participants, 'single_elim', 2);
  assert.equal(singleEmpty.length, 6);
  assert.equal(singleEmpty.every((s) => s.participantId === null), true);
  assert.equal(singleEmpty[0].label, 'Seed #1');

  const hybridEmpty = buildEmptyDrawSlots(participants, 'hybrid', 2);
  assert.equal(hybridEmpty.length, 6);
  assert.equal(hybridEmpty.every((s) => s.participantId === null), true);
  assert.equal(hybridEmpty[0].groupId, 'Grup A');
  assert.equal(hybridEmpty[1].groupId, 'Grup B');
});

test('hasTournamentStartedMatches ignores Auto-BYEs and detects live, scored, or completed matches', () => {
  const sport = getPresetConfig('badminton');
  const t = makeBaseTournament({ sport, format: 'single_elim', participants: makeParticipants(6) });
  const matches = generateTournamentMatches(t);
  // Freshly generated bracket with Auto-BYE matches has not started real matches yet
  assert.equal(hasTournamentStartedMatches(matches), false);

  const playable = matches.find((m) => !m.isByeMatch && m.participantAId && m.participantBId)!;
  const liveMatches = matches.map((m) =>
    m.id === playable.id ? applyPointDelta(m, sport, 'A', 1) : m
  );
  assert.equal(hasTournamentStartedMatches(liveMatches), true);
});

test('isTournamentSetupLocked locks when drawLocked or matches have started', () => {
  const sport = getPresetConfig('badminton');
  const unlocked = makeBaseTournament({ drawLocked: false, matches: [] });
  assert.equal(isTournamentSetupLocked(unlocked), false);

  const lockedViaBracket = makeBaseTournament({ drawLocked: true, matches: [] });
  assert.equal(isTournamentSetupLocked(lockedViaBracket), true);

  const generated = generateTournamentMatches(unlocked);
  const playable = generated.find((m) => !m.isByeMatch && m.participantAId && m.participantBId)!;
  const startedMatches = generated.map((m) =>
    m.id === playable.id ? applyPointDelta(m, sport, 'A', 1) : m
  );
  assert.equal(
    isTournamentSetupLocked({ drawLocked: false, matches: startedMatches }),
    true
  );
});

