import {
  DrawSlot,
  Match,
  Participant,
  SportConfig,
  StandingRow,
  Tournament,
  TournamentFormat,
} from '../types/tournament';
import { buildOffsetDateTimeLocal } from './datetime';

export function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export function generateSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const s of order) {
      next.push(s, nextSize + 1 - s);
    }
    order = next;
  }
  return order;
}

function getElimRoundLabel(
  roundIdx: number,
  totalRounds: number,
  prefix = ''
): string {
  const fromEnd = totalRounds - 1 - roundIdx;
  if (fromEnd === 0) return `${prefix}Final`;
  if (fromEnd === 1) return `${prefix}Semifinal`;
  if (fromEnd === 2) return `${prefix}Perempat Final`;
  if (fromEnd === 3) return `${prefix}Babak 16 Besar`;
  if (fromEnd === 4) return `${prefix}Babak 32 Besar`;
  if (fromEnd === 5) return `${prefix}Babak 64 Besar`;
  return `${prefix}Babak ${roundIdx + 1}`;
}

function createEmptyMatch(
  overrides: Partial<Match> & Pick<Match, 'id' | 'matchNumber' | 'round' | 'roundLabel' | 'section'>
): Match {
  return {
    courtName: `Lapangan ${overrides.matchNumber}`,
    participantAId: null,
    participantBId: null,
    status: 'pending',
    scoreA: 0,
    scoreB: 0,
    setsA: 0,
    setsB: 0,
    currentSetIndex: 0,
    setHistory: [],
    servingSide: 'A',
    penaltyA: 0,
    penaltyB: 0,
    usingPenalties: false,
    half: 1,
    elapsedSeconds: 0,
    timerRunning: false,
    timerLastStartedAt: null,
    winnerId: null,
    loserId: null,
    isDraw: false,
    nextMatchId: null,
    undoStack: [],
    ...overrides,
  };
}

export function buildDrawSlots(
  participants: Participant[],
  format: TournamentFormat,
  groupCount: 2 | 4 | 8
): DrawSlot[] {
  if (format === 'hybrid') {
    const letters = 'ABCDEFGH'.slice(0, groupCount);
    const perGroupCount: Record<string, number> = {};
    return participants.map((p, idx) => {
      const gLetter = letters[idx % groupCount];
      const groupId = `Grup ${gLetter}`;
      perGroupCount[groupId] = (perGroupCount[groupId] ?? 0) + 1;
      return {
        index: idx,
        label: `${groupId} · Slot ${perGroupCount[groupId]}`,
        participantId: p.id,
        groupId,
      };
    });
  }

  return participants.map((p, idx) => ({
    index: idx,
    label: `Seed #${idx + 1}`,
    participantId: p.id,
  }));
}

export function buildEmptyDrawSlots(
  participants: Participant[],
  format: TournamentFormat,
  groupCount: 2 | 4 | 8
): DrawSlot[] {
  return buildDrawSlots(participants, format, groupCount).map((slot) => ({
    ...slot,
    participantId: null,
  }));
}

export function hasTournamentStartedMatches(matches: Match[]): boolean {
  return matches.some((m) => {
    if (m.isByeMatch) return false;
    return (
      m.status === 'live' ||
      m.status === 'completed' ||
      Boolean(m.startedAt) ||
      Boolean(m.completedAt) ||
      m.scoreA > 0 ||
      m.scoreB > 0 ||
      m.setsA > 0 ||
      m.setsB > 0 ||
      m.setHistory.length > 0 ||
      m.timerRunning ||
      m.elapsedSeconds > 0 ||
      m.penaltyA > 0 ||
      m.penaltyB > 0 ||
      m.usingPenalties
    );
  });
}

export function isTournamentSetupLocked(
  tournament: Pick<Tournament, 'drawLocked' | 'matches'>
): boolean {
  return tournament.drawLocked || hasTournamentStartedMatches(tournament.matches);
}

function resolveAutoByes(matches: Match[]): Match[] {
  const byId = new Map<string, Match>(matches.map((m) => [m.id, { ...m }]));

  const propagateBye = (m: Match) => {
    const aReal = Boolean(m.participantAId);
    const bReal = Boolean(m.participantBId);
    const aBye = Boolean(m.isByeA);
    const bBye = Boolean(m.isByeB);

    // Both slots are BYEs -> no winner advances, propagate BYE forward
    if (aBye && bBye && m.status !== 'completed') {
      m.isByeMatch = true;
      m.status = 'completed';
      m.winnerId = null;
      m.loserId = null;
      if (m.nextMatchId && m.nextSlot) {
        const nextM = byId.get(m.nextMatchId);
        if (nextM) {
          if (m.nextSlot === 'A') nextM.isByeA = true;
          else nextM.isByeB = true;
          propagateBye(nextM);
        }
      }
      return;
    }

    // One real participant vs one BYE
    if ((aReal && bBye) || (bReal && aBye)) {
      const winnerId = aReal ? m.participantAId : m.participantBId;
      m.isByeMatch = true;
      m.status = 'completed';
      m.winnerId = winnerId;
      m.loserId = null;

      if (m.nextMatchId && m.nextSlot && winnerId) {
        const nextM = byId.get(m.nextMatchId);
        if (nextM) {
          if (m.nextSlot === 'A') {
            nextM.participantAId = winnerId;
            nextM.isByeA = false;
          } else {
            nextM.participantBId = winnerId;
            nextM.isByeB = false;
          }
          propagateBye(nextM);
        }
      }

      if (m.loserNextMatchId && m.loserNextSlot) {
        const loserM = byId.get(m.loserNextMatchId);
        if (loserM) {
          if (m.loserNextSlot === 'A') loserM.isByeA = true;
          else loserM.isByeB = true;
          propagateBye(loserM);
        }
      }
    }
  };

  for (const m of byId.values()) {
    propagateBye(m);
  }

  return Array.from(byId.values()).sort((a, b) => a.matchNumber - b.matchNumber);
}

function buildSingleElimMatches(
  seededIds: (string | null)[],
  includeThirdPlace: boolean,
  startMatchNumber = 1,
  idPrefix = 'm-se'
): Match[] {
  const count = seededIds.length;
  if (count < 2) return [];
  const bracketSize = nextPowerOfTwo(Math.max(2, count));
  const totalRounds = Math.log2(bracketSize);
  const seedOrder = generateSeedOrder(bracketSize);

  const rounds: Match[][] = [];
  let matchCounter = startMatchNumber;

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r + 1);
    const roundMatches: Match[] = [];
    const label = getElimRoundLabel(r, totalRounds);
    for (let i = 0; i < matchCount; i++) {
      const m = createEmptyMatch({
        id: `${idPrefix}-r${r + 1}-${i + 1}`,
        matchNumber: matchCounter++,
        round: r + 1,
        roundLabel: label,
        section: 'single',
      });
      roundMatches.push(m);
    }
    rounds.push(roundMatches);
  }

  // Wire nextMatchId
  for (let r = 0; r < totalRounds - 1; r++) {
    rounds[r].forEach((m, idx) => {
      const target = rounds[r + 1][Math.floor(idx / 2)];
      m.nextMatchId = target.id;
      m.nextSlot = idx % 2 === 0 ? 'A' : 'B';
    });
  }

  // Assign Round 1 slots from balanced seedOrder
  rounds[0].forEach((m, idx) => {
    const seedA = seedOrder[idx * 2] - 1;
    const seedB = seedOrder[idx * 2 + 1] - 1;
    const pA = seedA < count ? seededIds[seedA] : null;
    const pB = seedB < count ? seededIds[seedB] : null;

    if (pA) m.participantAId = pA;
    else m.isByeA = true;

    if (pB) m.participantBId = pB;
    else m.isByeB = true;

    if (m.isByeA || m.isByeB) {
      m.isByeMatch = true;
    }
  });

  const allMatches = rounds.flat();

  // Optional 3rd Place Match
  if (includeThirdPlace && totalRounds >= 2 && rounds[totalRounds - 2].length === 2) {
    const thirdMatch = createEmptyMatch({
      id: `${idPrefix}-3rd`,
      matchNumber: matchCounter++,
      round: totalRounds,
      roundLabel: 'Perebutan Juara 3',
      section: 'third_place',
    });
    const semis = rounds[totalRounds - 2];
    semis[0].loserNextMatchId = thirdMatch.id;
    semis[0].loserNextSlot = 'A';
    semis[1].loserNextMatchId = thirdMatch.id;
    semis[1].loserNextSlot = 'B';
    allMatches.push(thirdMatch);
  }

  return resolveAutoByes(allMatches);
}

function buildDoubleElimMatches(seededIds: (string | null)[]): Match[] {
  const count = seededIds.length;
  if (count < 3) return buildSingleElimMatches(seededIds, false, 1, 'm-de');

  const bracketSize = nextPowerOfTwo(Math.max(4, count));
  const k = Math.log2(bracketSize); // e.g., 8 -> k=3
  const seedOrder = generateSeedOrder(bracketSize);
  let matchCounter = 1;

  // 1. Upper Bracket (k rounds)
  const ubRounds: Match[][] = [];
  for (let r = 0; r < k; r++) {
    const mCount = bracketSize / Math.pow(2, r + 1);
    const label = `Upper ${getElimRoundLabel(r, k)}`;
    const col: Match[] = [];
    for (let i = 0; i < mCount; i++) {
      col.push(
        createEmptyMatch({
          id: `m-ub-r${r + 1}-${i + 1}`,
          matchNumber: matchCounter++,
          round: r + 1,
          roundLabel: label,
          section: 'upper',
        })
      );
    }
    ubRounds.push(col);
  }

  for (let r = 0; r < k - 1; r++) {
    ubRounds[r].forEach((m, idx) => {
      const target = ubRounds[r + 1][Math.floor(idx / 2)];
      m.nextMatchId = target.id;
      m.nextSlot = idx % 2 === 0 ? 'A' : 'B';
    });
  }

  // Assign UB R1 seeds
  ubRounds[0].forEach((m, idx) => {
    const seedA = seedOrder[idx * 2] - 1;
    const seedB = seedOrder[idx * 2 + 1] - 1;
    const pA = seedA < count ? seededIds[seedA] : null;
    const pB = seedB < count ? seededIds[seedB] : null;

    if (pA) m.participantAId = pA;
    else m.isByeA = true;

    if (pB) m.participantBId = pB;
    else m.isByeB = true;

    if (m.isByeA || m.isByeB) {
      m.isByeMatch = true;
    }
  });

  // 2. Lower Bracket: 2*(k-1) rounds
  const lbRounds: Match[][] = [];
  const totalLbRounds = 2 * (k - 1);
  let currentCount = bracketSize / 4;

  for (let lr = 0; lr < totalLbRounds; lr++) {
    const isLastLb = lr === totalLbRounds - 1;
    const label = isLastLb ? 'Lower Final' : `Lower Babak ${lr + 1}`;
    const col: Match[] = [];
    for (let i = 0; i < currentCount; i++) {
      col.push(
        createEmptyMatch({
          id: `m-lb-r${lr + 1}-${i + 1}`,
          matchNumber: matchCounter++,
          round: lr + 1,
          roundLabel: label,
          section: 'lower',
        })
      );
    }
    lbRounds.push(col);
    // Halve match count after every even-indexed (0-based) major/drop-down round except R1
    if (lr % 2 === 1 && currentCount > 1) {
      currentCount = currentCount / 2;
    }
  }

  // Wire LB internal progression
  for (let lr = 0; lr < totalLbRounds - 1; lr++) {
    const curr = lbRounds[lr];
    const next = lbRounds[lr + 1];
    if (curr.length === next.length) {
      curr.forEach((m, idx) => {
        m.nextMatchId = next[idx].id;
        m.nextSlot = 'A';
      });
    } else {
      curr.forEach((m, idx) => {
        m.nextMatchId = next[Math.floor(idx / 2)].id;
        m.nextSlot = idx % 2 === 0 ? 'A' : 'B';
      });
    }
  }

  // Wire UB losers into LB
  // UB R1 losers -> LB R1 (pairs)
  ubRounds[0].forEach((ubM, idx) => {
    const target = lbRounds[0][Math.floor(idx / 2)];
    ubM.loserNextMatchId = target.id;
    ubM.loserNextSlot = idx % 2 === 0 ? 'A' : 'B';
  });

  // UB R2..Rk losers -> LB even-numbered rounds (1-based: LB R2, R4, ...)
  for (let r = 1; r < k; r++) {
    const lbTargetIdx = 2 * r - 1; // r=1 -> lbRounds[1], r=2 -> lbRounds[3]
    const targetCol = lbRounds[lbTargetIdx];
    const ubCol = ubRounds[r];
    if (targetCol && ubCol) {
      ubCol.forEach((ubM, idx) => {
        // Reverse order on odd drop-ins to avoid immediate rematches
        const targetPos = r % 2 === 1 ? targetCol.length - 1 - idx : idx;
        const target = targetCol[targetPos] ?? targetCol[idx];
        ubM.loserNextMatchId = target.id;
        ubM.loserNextSlot = 'B';
      });
    }
  }

  // 3. Grand Final
  const grandFinal = createEmptyMatch({
    id: 'm-gf-1',
    matchNumber: matchCounter++,
    round: k + 1,
    roundLabel: 'Grand Final',
    section: 'grand_final',
  });

  const ubFinal = ubRounds[ubRounds.length - 1][0];
  ubFinal.nextMatchId = grandFinal.id;
  ubFinal.nextSlot = 'A';

  const lbFinal = lbRounds[lbRounds.length - 1][0];
  lbFinal.nextMatchId = grandFinal.id;
  lbFinal.nextSlot = 'B';

  const allMatches = [...ubRounds.flat(), ...lbRounds.flat(), grandFinal];
  return resolveAutoByes(allMatches);
}

function buildRoundRobinMatchesForGroup(
  participantIds: string[],
  groupId: string,
  startMatchNumber: number
): Match[] {
  const list: (string | null)[] = [...participantIds];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push(null);

  const n = list.length;
  const totalWeeks = n - 1;
  const half = n / 2;
  const matches: Match[] = [];
  let matchCounter = startMatchNumber;

  const rotating = list.slice(1);
  const fixed = list[0];

  for (let week = 0; week < totalWeeks; week++) {
    const roundParticipants = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const pA = roundParticipants[i];
      const pB = roundParticipants[n - 1 - i];
      if (!pA || !pB) continue;

      const swapHome = week % 2 === 1 && i === 0;
      const aId = swapHome ? pB : pA;
      const bId = swapHome ? pA : pB;

      matches.push(
        createEmptyMatch({
          id: `m-grp-${groupId.replace(/\s+/g, '')}-w${week + 1}-${matchCounter}`,
          matchNumber: matchCounter++,
          round: week + 1,
          roundLabel: `Pekan ${week + 1}`,
          section: 'group',
          groupId,
          participantAId: aId,
          participantBId: bId,
        })
      );
    }

    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  return matches;
}

function applyScheduleDefaults(
  matches: Match[],
  scheduledStartAt?: string,
  slotIndexOffset = 0
): Match[] {
  if (!scheduledStartAt) return matches;
  const baseDate = new Date(scheduledStartAt);
  if (Number.isNaN(baseDate.getTime())) return matches;
  const baseMs = baseDate.getTime();

  let slotIdx = slotIndexOffset;
  return matches.map((m) => {
    if (m.isByeMatch || m.scheduledAt) return m;
    const scheduledAt = buildOffsetDateTimeLocal(baseMs, slotIdx * 30);
    slotIdx += 1;
    return { ...m, scheduledAt };
  });
}

export function generateTournamentMatches(tournament: Tournament): Match[] {
  const { participants, drawSlots, format, groupCount, includeThirdPlace } =
    tournament;
  if (participants.length < 3) return [];

  const effectiveSlots =
    drawSlots.length === participants.length &&
    drawSlots.every((s) => s.participantId)
      ? drawSlots
      : buildDrawSlots(participants, format, groupCount);

  if (format === 'single_elim') {
    const seededIds = effectiveSlots.map((s) => s.participantId);
    return applyScheduleDefaults(
      buildSingleElimMatches(seededIds, includeThirdPlace),
      tournament.scheduledStartAt
    );
  }

  if (format === 'double_elim') {
    const seededIds = effectiveSlots.map((s) => s.participantId);
    return applyScheduleDefaults(
      buildDoubleElimMatches(seededIds),
      tournament.scheduledStartAt
    );
  }

  if (format === 'round_robin') {
    const ids = effectiveSlots
      .map((s) => s.participantId)
      .filter(Boolean) as string[];
    return applyScheduleDefaults(
      buildRoundRobinMatchesForGroup(ids, 'Liga Utama', 1),
      tournament.scheduledStartAt
    );
  }

  // Hybrid: group stage matches (+ optional existing knockout if already generated)
  const byGroup = new Map<string, string[]>();
  effectiveSlots.forEach((slot) => {
    const gId = slot.groupId ?? 'Grup A';
    if (!byGroup.has(gId)) byGroup.set(gId, []);
    if (slot.participantId) byGroup.get(gId)!.push(slot.participantId);
  });

  const groupMatches: Match[] = [];
  let matchCounter = 1;
  for (const gName of Array.from(byGroup.keys()).sort()) {
    const gList = byGroup.get(gName) ?? [];
    const built = buildRoundRobinMatchesForGroup(gList, gName, matchCounter);
    matchCounter += built.length;
    groupMatches.push(...built);
  }

  return applyScheduleDefaults(groupMatches, tournament.scheduledStartAt);
}

export function computeStandings(
  participants: Participant[],
  matches: Match[],
  sport: SportConfig,
  groupId?: string,
  pointPenalties?: Record<string, number>
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const p of participants) {
    rows.set(p.id, {
      participantId: p.id,
      participantName: p.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      diff: 0,
      penaltyPoints: Math.max(0, pointPenalties?.[p.id] ?? 0),
      points: -Math.max(0, pointPenalties?.[p.id] ?? 0),
    });
  }

  const relevant = matches.filter(
    (m) =>
      m.section === 'group' &&
      m.status === 'completed' &&
      (!groupId || m.groupId === groupId)
  );

  for (const m of relevant) {
    if (!m.participantAId || !m.participantBId) continue;
    const rowA = rows.get(m.participantAId);
    const rowB = rows.get(m.participantBId);
    if (!rowA || !rowB) continue;

    const valA = sport.presetId === 'badminton' ? m.setsA : m.scoreA;
    const valB = sport.presetId === 'badminton' ? m.setsB : m.scoreB;

    rowA.played += 1;
    rowB.played += 1;
    rowA.goalsFor += valA;
    rowA.goalsAgainst += valB;
    rowB.goalsFor += valB;
    rowB.goalsAgainst += valA;

    if (m.isDraw) {
      rowA.drawn += 1;
      rowB.drawn += 1;
      rowA.points += 1;
      rowB.points += 1;
    } else if (m.winnerId === m.participantAId) {
      rowA.won += 1;
      rowB.lost += 1;
      rowA.points += 3;
    } else if (m.winnerId === m.participantBId) {
      rowB.won += 1;
      rowA.lost += 1;
      rowB.points += 3;
    }
  }

  for (const row of rows.values()) {
    row.diff = row.goalsFor - row.goalsAgainst;
  }

  return Array.from(rows.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.participantName.localeCompare(b.participantName);
  });
}

export function buildHybridKnockoutFromStandings(
  tournament: Tournament
): Match[] {
  const groupNames = Array.from(
    new Set(
      tournament.matches
        .filter((m) => m.section === 'group' && m.groupId)
        .map((m) => m.groupId as string)
    )
  ).sort();

  const qualifiersByGroup: string[][] = groupNames.map((gName) => {
    const gParticipants = tournament.participants.filter((p) =>
      tournament.drawSlots.some(
        (s) => s.groupId === gName && s.participantId === p.id
      )
    );
    const standings = computeStandings(
      gParticipants,
      tournament.matches,
      tournament.sport,
      gName,
      tournament.pointPenalties
    );
    return standings
      .slice(0, tournament.advancePerGroup)
      .map((r) => r.participantId);
  });

  // Cross-seed: A1, B1, C1... interleaved with runners-up reversed
  const seededQualifiers: string[] = [];
  for (let rank = 0; rank < tournament.advancePerGroup; rank++) {
    const groupIndices =
      rank % 2 === 0
        ? qualifiersByGroup.map((_, idx) => idx)
        : qualifiersByGroup.map((_, idx) => qualifiersByGroup.length - 1 - idx);
    for (const gIdx of groupIndices) {
      const id = qualifiersByGroup[gIdx]?.[rank];
      if (id) seededQualifiers.push(id);
    }
  }

  const maxExistingNum = tournament.matches.reduce(
    (max, m) => Math.max(max, m.matchNumber),
    0
  );

  const existingNonByeCount = tournament.matches.filter((m) => !m.isByeMatch).length;
  return applyScheduleDefaults(
    buildSingleElimMatches(
      seededQualifiers,
      tournament.includeThirdPlace,
      maxExistingNum + 1,
      'm-ko'
    ),
    tournament.scheduledStartAt,
    existingNonByeCount
  );
}

export function applyMatchResult(
  matches: Match[],
  matchId: string,
  sport: SportConfig
): Match[] {
  const byId = new Map<string, Match>(matches.map((m) => [m.id, { ...m }]));
  const target = byId.get(matchId);
  if (!target || !target.participantAId || !target.participantBId) {
    return matches;
  }

  let winnerId: string | null = null;
  let loserId: string | null = null;
  let isDraw = false;

  if (sport.presetId === 'badminton') {
    if (target.setsA > target.setsB) {
      winnerId = target.participantAId;
      loserId = target.participantBId;
    } else if (target.setsB > target.setsA) {
      winnerId = target.participantBId;
      loserId = target.participantAId;
    } else if (target.scoreA >= target.scoreB) {
      winnerId = target.participantAId;
      loserId = target.participantBId;
    } else {
      winnerId = target.participantBId;
      loserId = target.participantAId;
    }
  } else if (sport.presetId === 'futsal') {
    if (target.scoreA > target.scoreB) {
      winnerId = target.participantAId;
      loserId = target.participantBId;
    } else if (target.scoreB > target.scoreA) {
      winnerId = target.participantBId;
      loserId = target.participantAId;
    } else if (target.usingPenalties && target.penaltyA !== target.penaltyB) {
      if (target.penaltyA > target.penaltyB) {
        winnerId = target.participantAId;
        loserId = target.participantBId;
      } else {
        winnerId = target.participantBId;
        loserId = target.participantAId;
      }
    } else {
      isDraw = true;
    }
  } else {
    if (target.scoreA > target.scoreB) {
      winnerId = target.participantAId;
      loserId = target.participantBId;
    } else if (target.scoreB > target.scoreA) {
      winnerId = target.participantBId;
      loserId = target.participantAId;
    } else {
      isDraw = true;
    }
  }

  const finalElapsed =
    target.timerRunning && target.timerLastStartedAt
      ? target.elapsedSeconds +
        Math.max(0, Math.floor((Date.now() - target.timerLastStartedAt) / 1000))
      : target.elapsedSeconds;

  const now = Date.now();
  target.status = 'completed';
  target.startedAt = target.startedAt ?? now;
  target.completedAt = now;
  target.winnerId = winnerId;
  target.loserId = loserId;
  target.isDraw = isDraw;
  target.timerRunning = false;
  target.timerLastStartedAt = null;
  target.elapsedSeconds = finalElapsed;

  if (winnerId && target.nextMatchId && target.nextSlot) {
    const nextM = byId.get(target.nextMatchId);
    if (nextM) {
      if (target.nextSlot === 'A') {
        nextM.participantAId = winnerId;
        nextM.isByeA = false;
      } else {
        nextM.participantBId = winnerId;
        nextM.isByeB = false;
      }
    }
  }

  if (loserId && target.loserNextMatchId && target.loserNextSlot) {
    const loserM = byId.get(target.loserNextMatchId);
    if (loserM) {
      if (target.loserNextSlot === 'A') {
        loserM.participantAId = loserId;
        loserM.isByeA = false;
      } else {
        loserM.participantBId = loserId;
        loserM.isByeB = false;
      }
    }
  }

  return resolveAutoByes(Array.from(byId.values()));
}

export function unlockMatchResult(matches: Match[], matchId: string): Match[] {
  const byId = new Map<string, Match>(matches.map((m) => [m.id, { ...m }]));

  const clearDownstreamSlot = (
    targetMatchId: string | null | undefined,
    slot: 'A' | 'B' | undefined,
    oldParticipantId: string | null
  ) => {
    if (!targetMatchId || !slot || !oldParticipantId) return;
    const nextM = byId.get(targetMatchId);
    if (!nextM) return;

    const currentInSlot =
      slot === 'A' ? nextM.participantAId : nextM.participantBId;
    if (currentInSlot !== oldParticipantId) return;

    if (slot === 'A') nextM.participantAId = null;
    else nextM.participantBId = null;

    if (nextM.status === 'completed') {
      const prevWinner = nextM.winnerId;
      const prevLoser = nextM.loserId;
      nextM.status = 'pending';
      nextM.winnerId = null;
      nextM.loserId = null;
      nextM.completedAt = null;
      nextM.isDraw = false;
      nextM.isByeMatch = false;
      clearDownstreamSlot(nextM.nextMatchId, nextM.nextSlot, prevWinner);
      clearDownstreamSlot(
        nextM.loserNextMatchId,
        nextM.loserNextSlot,
        prevLoser
      );
    } else if (nextM.status === 'live') {
      nextM.status = 'pending';
    }
  };

  const target = byId.get(matchId);
  if (!target) return matches;

  const prevWinner = target.winnerId;
  const prevLoser = target.loserId;

  target.status = 'live';
  target.startedAt = target.startedAt ?? Date.now();
  target.completedAt = null;
  target.winnerId = null;
  target.loserId = null;
  target.isDraw = false;

  clearDownstreamSlot(target.nextMatchId, target.nextSlot, prevWinner);
  clearDownstreamSlot(target.loserNextMatchId, target.loserNextSlot, prevLoser);

  return Array.from(byId.values()).sort((a, b) => a.matchNumber - b.matchNumber);
}

export function getTournamentPodium(tournament: Tournament): {
  first: Participant | null;
  second: Participant | null;
  third: Participant | null;
} | null {
  const participantMap = new Map(
    tournament.participants.map((p) => [p.id, p])
  );

  if (tournament.format === 'round_robin') {
    const groupMatches = tournament.matches.filter(
      (m) => m.section === 'group'
    );
    if (
      groupMatches.length === 0 ||
      !groupMatches.every((m) => m.status === 'completed')
    ) {
      return null;
    }
    const standings = computeStandings(
      tournament.participants,
      tournament.matches,
      tournament.sport,
      undefined,
      tournament.pointPenalties
    );
    if (standings.length === 0) return null;
    return {
      first: participantMap.get(standings[0]?.participantId) ?? null,
      second: participantMap.get(standings[1]?.participantId) ?? null,
      third: participantMap.get(standings[2]?.participantId) ?? null,
    };
  }

  if (tournament.format === 'double_elim') {
    const gf = tournament.matches.find((m) => m.section === 'grand_final');
    if (!gf || gf.status !== 'completed' || !gf.winnerId) return null;
    const lbFinal = tournament.matches
      .filter((m) => m.section === 'lower')
      .sort((a, b) => b.round - a.round)[0];
    return {
      first: participantMap.get(gf.winnerId) ?? null,
      second: gf.loserId ? participantMap.get(gf.loserId) ?? null : null,
      third:
        lbFinal && lbFinal.status === 'completed' && lbFinal.loserId
          ? participantMap.get(lbFinal.loserId) ?? null
          : null,
    };
  }

  // Single Elim or Hybrid KO
  const finalMatch = tournament.matches.find(
    (m) => m.section === 'single' && !m.nextMatchId
  );
  if (!finalMatch || finalMatch.status !== 'completed' || !finalMatch.winnerId) {
    return null;
  }

  const thirdMatch = tournament.matches.find(
    (m) => m.section === 'third_place'
  );
  return {
    first: participantMap.get(finalMatch.winnerId) ?? null,
    second: finalMatch.loserId
      ? participantMap.get(finalMatch.loserId) ?? null
      : null,
    third:
      thirdMatch && thirdMatch.status === 'completed' && thirdMatch.winnerId
        ? participantMap.get(thirdMatch.winnerId) ?? null
        : null,
  };
}
