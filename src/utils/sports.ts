import {
  Match,
  SetScore,
  SportConfig,
  SportPresetId,
} from '../types/tournament';

export const SPORT_PRESETS: {
  id: SportPresetId;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'esports',
    label: 'Esports (MLBB / Valorant)',
    subtitle: 'Format BO1 / BO3 / BO5, skor kemenangan map/game',
  },
  {
    id: 'badminton',
    label: 'Badminton / Ping Pong',
    subtitle: 'Set 21 atau 11 poin, Deuce/Setting otomatis, indikator servis',
  },
  {
    id: 'futsal',
    label: 'Futsal / Sepak Bola',
    subtitle: 'Skor gol, timer Babak 1 & 2, opsi Adu Penalti Knockout',
  },
  {
    id: 'billiard',
    label: 'Billiard',
    subtitle: 'Sistem Race to X rack (Race to 5 / 7 / 9)',
  },
  {
    id: 'custom',
    label: 'Custom / Cabang Lain',
    subtitle: 'Atur bebas nama cabang, istilah peserta, target skor & seri',
  },
];

export function getPresetConfig(presetId: SportPresetId): SportConfig {
  switch (presetId) {
    case 'esports':
      return {
        presetId: 'esports',
        sportName: 'Esports',
        participantTerm: 'Tim',
        scoreTerm: 'Game',
        bestOf: 3,
        finalBestOf: 5,
        thirdPlaceBestOf: 3,
        targetScore: 2,
        matchMode: 'Ganda',
        pointsPerSet: 21,
        maxDeucePoint: 30,
        halfDurationMinutes: 15,
        allowPenaltyShootout: false,
        raceTo: 5,
        allowDraw: false,
      };
    case 'badminton':
      return {
        presetId: 'badminton',
        sportName: 'Badminton',
        participantTerm: 'Pemain',
        scoreTerm: 'Poin',
        bestOf: 3,
        targetScore: 21,
        matchMode: 'Tunggal',
        pointsPerSet: 21,
        maxDeucePoint: 30,
        halfDurationMinutes: 15,
        allowPenaltyShootout: false,
        raceTo: 5,
        allowDraw: false,
      };
    case 'futsal':
      return {
        presetId: 'futsal',
        sportName: 'Futsal',
        participantTerm: 'Tim',
        scoreTerm: 'Gol',
        bestOf: 1,
        targetScore: 0,
        matchMode: 'Ganda',
        pointsPerSet: 21,
        maxDeucePoint: 30,
        halfDurationMinutes: 15,
        allowPenaltyShootout: true,
        raceTo: 5,
        allowDraw: true,
      };
    case 'billiard':
      return {
        presetId: 'billiard',
        sportName: 'Billiard',
        participantTerm: 'Pemain',
        scoreTerm: 'Rack',
        bestOf: 1,
        targetScore: 5,
        matchMode: 'Tunggal',
        pointsPerSet: 21,
        maxDeucePoint: 30,
        halfDurationMinutes: 15,
        allowPenaltyShootout: false,
        raceTo: 5,
        allowDraw: false,
      };
    case 'custom':
    default:
      return {
        presetId: 'custom',
        sportName: 'Cabang Custom',
        participantTerm: 'Tim',
        scoreTerm: 'Poin',
        bestOf: 1,
        targetScore: 0,
        matchMode: 'Ganda',
        pointsPerSet: 21,
        maxDeucePoint: 30,
        halfDurationMinutes: 15,
        allowPenaltyShootout: false,
        raceTo: 5,
        allowDraw: false,
      };
  }
}

export function getSportRuleSummary(sport: SportConfig): string {
  switch (sport.presetId) {
    case 'badminton':
      return `${sport.matchMode} · BO${sport.bestOf} · ${sport.pointsPerSet} poin${
        sport.pointsPerSet === 21 ? ` (Max ${sport.maxDeucePoint})` : ' (Deuce +2)'
      }`;
    case 'esports': {
      const extras: string[] = [];
      if (sport.finalBestOf && sport.finalBestOf !== sport.bestOf) {
        extras.push(`Final BO${sport.finalBestOf}`);
      }
      if (sport.thirdPlaceBestOf && sport.thirdPlaceBestOf !== sport.bestOf) {
        extras.push(`Juara 3 BO${sport.thirdPlaceBestOf}`);
      }
      return extras.length > 0
        ? `BO${sport.bestOf} (${extras.join(', ')})`
        : `Best of ${sport.bestOf}`;
    }
    case 'futsal':
      return `2×${sport.halfDurationMinutes} Menit${
        sport.allowPenaltyShootout ? ' · Adu Penalti KO' : ''
      }`;
    case 'billiard':
      return `Race to ${sport.raceTo} Rack`;
    case 'custom':
    default:
      return sport.targetScore > 0
        ? `Target ${sport.targetScore} ${sport.scoreTerm}`
        : sport.allowDraw
          ? 'Skor Bebas (Boleh Seri)'
          : 'Skor Bebas (Wajib Menang)';
  }
}

export function isChampionshipFinalMatch(match: Match): boolean {
  if (match.section === 'grand_final') return true;
  if (match.section === 'single' && !match.nextMatchId) return true;
  return match.roundLabel.toLowerCase() === 'final';
}

export function getEffectiveBestOf(
  match: Match,
  sport: SportConfig
): 1 | 3 | 5 | 7 {
  if (sport.presetId === 'esports') {
    if (isChampionshipFinalMatch(match) && sport.finalBestOf) {
      return sport.finalBestOf;
    }
    if (match.section === 'third_place' && sport.thirdPlaceBestOf) {
      return sport.thirdPlaceBestOf;
    }
  }
  return sport.bestOf;
}

export function getRequiredSetWins(bestOf: number): number {
  return Math.ceil(Math.max(1, bestOf) / 2);
}

export interface RacketSetStatus {
  setWinner: 'A' | 'B' | null;
  isDeuce: boolean;
  isMaxCap: boolean;
  gamePointSide: 'A' | 'B' | 'BOTH' | null;
  matchPointSide: 'A' | 'B' | null;
}

export function evaluateRacketSetStatus(
  scoreA: number,
  scoreB: number,
  setsA: number,
  setsB: number,
  sport: SportConfig
): RacketSetStatus {
  const target = sport.pointsPerSet;
  const cap = sport.pointsPerSet === 21 ? sport.maxDeucePoint : 999;

  let setWinner: 'A' | 'B' | null = null;
  if (scoreA >= cap && scoreA > scoreB) {
    setWinner = 'A';
  } else if (scoreB >= cap && scoreB > scoreA) {
    setWinner = 'B';
  } else if (scoreA >= target && scoreA - scoreB >= 2) {
    setWinner = 'A';
  } else if (scoreB >= target && scoreB - scoreA >= 2) {
    setWinner = 'B';
  }

  const isMaxCap =
    !setWinner && cap < 999 && scoreA === cap - 1 && scoreB === cap - 1;
  const isDeuce =
    !setWinner &&
    scoreA >= target - 1 &&
    scoreB >= target - 1 &&
    Math.abs(scoreA - scoreB) <= 1;

  let gamePointSide: 'A' | 'B' | 'BOTH' | null = null;
  if (!setWinner) {
    const aWinsNext =
      (scoreA + 1 >= target && scoreA + 1 - scoreB >= 2) ||
      (scoreA + 1 >= cap && scoreA + 1 > scoreB);
    const bWinsNext =
      (scoreB + 1 >= target && scoreB + 1 - scoreA >= 2) ||
      (scoreB + 1 >= cap && scoreB + 1 > scoreA);
    if (aWinsNext && bWinsNext) {
      gamePointSide = 'BOTH';
    } else if (aWinsNext) {
      gamePointSide = 'A';
    } else if (bWinsNext) {
      gamePointSide = 'B';
    }
  }

  const neededSets = getRequiredSetWins(sport.bestOf);
  let matchPointSide: 'A' | 'B' | null = null;
  if (!setWinner && gamePointSide) {
    const aMatchPoint =
      (gamePointSide === 'A' || gamePointSide === 'BOTH') &&
      setsA + 1 >= neededSets;
    const bMatchPoint =
      (gamePointSide === 'B' || gamePointSide === 'BOTH') &&
      setsB + 1 >= neededSets;
    if (aMatchPoint && !bMatchPoint) matchPointSide = 'A';
    else if (bMatchPoint && !aMatchPoint) matchPointSide = 'B';
    else if (aMatchPoint && bMatchPoint) matchPointSide = 'A';
  }

  return {
    setWinner,
    isDeuce,
    isMaxCap,
    gamePointSide,
    matchPointSide,
  };
}

export function isMatchAlreadyDecidedBySets(
  match: Match,
  sport: SportConfig
): boolean {
  const needed = getRequiredSetWins(getEffectiveBestOf(match, sport));
  return match.setsA >= needed || match.setsB >= needed;
}

export function getDisplayScores(
  match: Match,
  sport: SportConfig
): { primaryA: number; primaryB: number } {
  if (sport.presetId === 'badminton') {
    if (
      match.status === 'completed' ||
      isMatchAlreadyDecidedBySets(match, sport) ||
      match.setsA > 0 ||
      match.setsB > 0
    ) {
      return { primaryA: match.setsA, primaryB: match.setsB };
    }
    return { primaryA: match.scoreA, primaryB: match.scoreB };
  }
  return { primaryA: match.scoreA, primaryB: match.scoreB };
}

export function applyPointDelta(
  match: Match,
  sport: SportConfig,
  side: 'A' | 'B',
  delta: number
): Match {
  if (match.status === 'completed' || delta === 0) return match;

  if (sport.presetId === 'badminton') {
    if (isMatchAlreadyDecidedBySets(match, sport)) return match;
    const status = evaluateRacketSetStatus(
      match.scoreA,
      match.scoreB,
      match.setsA,
      match.setsB,
      sport
    );
    if (delta > 0 && status.setWinner) return match;

    const cap = sport.pointsPerSet === 21 ? sport.maxDeucePoint : 99;
    const nextA =
      side === 'A'
        ? Math.max(0, Math.min(cap, match.scoreA + delta))
        : match.scoreA;
    const nextB =
      side === 'B'
        ? Math.max(0, Math.min(cap, match.scoreB + delta))
        : match.scoreB;

    if (nextA === match.scoreA && nextB === match.scoreB) return match;

    return {
      ...match,
      status: match.status === 'pending' ? 'live' : match.status,
      startedAt: match.startedAt ?? Date.now(),
      scoreA: nextA,
      scoreB: nextB,
      servingSide: delta > 0 ? side : match.servingSide,
    };
  }

  if (sport.presetId === 'esports') {
    const needed = getRequiredSetWins(getEffectiveBestOf(match, sport));
    if (delta > 0 && (match.scoreA >= needed || match.scoreB >= needed)) {
      return match;
    }
    const nextA =
      side === 'A'
        ? Math.max(0, Math.min(needed, match.scoreA + delta))
        : match.scoreA;
    const nextB =
      side === 'B'
        ? Math.max(0, Math.min(needed, match.scoreB + delta))
        : match.scoreB;
    if (nextA === match.scoreA && nextB === match.scoreB) return match;

    const nextHistory = [...match.setHistory];
    if (delta > 0) {
      nextHistory.push({
        a: side === 'A' ? 1 : 0,
        b: side === 'B' ? 1 : 0,
      });
    } else {
      for (let i = nextHistory.length - 1; i >= 0; i--) {
        const wonBySide =
          side === 'A'
            ? nextHistory[i].a > nextHistory[i].b
            : nextHistory[i].b > nextHistory[i].a;
        if (wonBySide) {
          nextHistory.splice(i, 1);
          break;
        }
      }
    }

    return {
      ...match,
      status: match.status === 'pending' ? 'live' : match.status,
      startedAt: match.startedAt ?? Date.now(),
      scoreA: nextA,
      scoreB: nextB,
      setsA: nextA,
      setsB: nextB,
      setHistory: nextHistory,
    };
  }

  if (sport.presetId === 'billiard') {
    const raceTo = Math.max(1, sport.raceTo);
    if (delta > 0 && (match.scoreA >= raceTo || match.scoreB >= raceTo)) {
      return match;
    }
    const nextA =
      side === 'A'
        ? Math.max(0, Math.min(raceTo, match.scoreA + delta))
        : match.scoreA;
    const nextB =
      side === 'B'
        ? Math.max(0, Math.min(raceTo, match.scoreB + delta))
        : match.scoreB;
    if (nextA === match.scoreA && nextB === match.scoreB) return match;
    return {
      ...match,
      status: match.status === 'pending' ? 'live' : match.status,
      startedAt: match.startedAt ?? Date.now(),
      scoreA: nextA,
      scoreB: nextB,
    };
  }

  // Futsal / Custom
  const nextA =
    side === 'A' ? Math.max(0, match.scoreA + delta) : match.scoreA;
  const nextB =
    side === 'B' ? Math.max(0, match.scoreB + delta) : match.scoreB;
  if (nextA === match.scoreA && nextB === match.scoreB) return match;
  return {
    ...match,
    status: match.status === 'pending' ? 'live' : match.status,
    startedAt: match.startedAt ?? Date.now(),
    scoreA: nextA,
    scoreB: nextB,
  };
}

export function commitBadmintonSet(match: Match, sport: SportConfig): Match {
  if (sport.presetId !== 'badminton' || match.status === 'completed') {
    return match;
  }
  const status = evaluateRacketSetStatus(
    match.scoreA,
    match.scoreB,
    match.setsA,
    match.setsB,
    sport
  );
  if (!status.setWinner) return match;

  const nextSetsA =
    status.setWinner === 'A' ? match.setsA + 1 : match.setsA;
  const nextSetsB =
    status.setWinner === 'B' ? match.setsB + 1 : match.setsB;

  return {
    ...match,
    status: match.status === 'pending' ? 'live' : match.status,
    startedAt: match.startedAt ?? Date.now(),
    setHistory: [...match.setHistory, { a: match.scoreA, b: match.scoreB }],
    setsA: nextSetsA,
    setsB: nextSetsB,
    scoreA: 0,
    scoreB: 0,
    currentSetIndex: match.currentSetIndex + 1,
    servingSide: status.setWinner,
  };
}

export function applyBadmintonSetInputs(
  match: Match,
  sport: SportConfig,
  drafts: SetScore[]
): { ok: boolean; error?: string; match?: Match } {
  const neededSets = getRequiredSetWins(sport.bestOf);
  let setsA = 0;
  let setsB = 0;
  const history: SetScore[] = [];

  for (let i = 0; i < drafts.length; i++) {
    const row = drafts[i];
    const a = Math.max(0, Math.floor(row.a));
    const b = Math.max(0, Math.floor(row.b));
    if (a === 0 && b === 0) continue;

    if (setsA >= neededSets || setsB >= neededSets) {
      return {
        ok: false,
        error: `Pertandingan sudah dimenangkan sebelum Set ${i + 1}. Kosongkan set tambahan.`,
      };
    }

    const st = evaluateRacketSetStatus(a, b, setsA, setsB, sport);
    if (!st.setWinner) {
      return {
        ok: false,
        error: `Skor Set ${i + 1} (${a}-${b}) belum memenuhi syarat menang set (${sport.pointsPerSet} poin, selisih 2).`,
      };
    }

    history.push({ a, b });
    if (st.setWinner === 'A') setsA += 1;
    else setsB += 1;
  }

  if (setsA < neededSets && setsB < neededSets) {
    return {
      ok: false,
      error: `Belum ada pemenang dengan ${neededSets} kemenangan set.`,
    };
  }

  return {
    ok: true,
    match: {
      ...match,
      status: match.status === 'pending' ? 'live' : match.status,
      startedAt: match.startedAt ?? Date.now(),
      setHistory: history,
      setsA,
      setsB,
      scoreA: 0,
      scoreB: 0,
      currentSetIndex: history.length,
    },
  };
}

export function formatMatchClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function canCompleteMatch(
  match: Match,
  sport: SportConfig
): { ok: boolean; reason?: string } {
  if (!match.participantAId || !match.participantBId) {
    return {
      ok: false,
      reason: 'Kedua peserta harus terisi sebelum mengunci hasil.',
    };
  }

  if (sport.presetId === 'badminton') {
    if (!isMatchAlreadyDecidedBySets(match, sport)) {
      const needed = getRequiredSetWins(sport.bestOf);
      return {
        ok: false,
        reason: `Pertandingan ${sport.sportName} harus diselesaikan hingga ${needed} set menang.`,
      };
    }
    return { ok: true };
  }

  if (sport.presetId === 'esports') {
    const needed = getRequiredSetWins(getEffectiveBestOf(match, sport));
    if (match.scoreA < needed && match.scoreB < needed) {
      return {
        ok: false,
        reason: `Salah satu tim harus mencapai ${needed} kemenangan game terlebih dahulu.`,
      };
    }
    return { ok: true };
  }

  if (sport.presetId === 'billiard') {
    const target = Math.max(1, sport.raceTo);
    if (match.scoreA < target && match.scoreB < target) {
      return {
        ok: false,
        reason: `Salah satu pemain harus mencapai Race to ${target} rack terlebih dahulu.`,
      };
    }
    return { ok: true };
  }

  // Futsal & Custom
  const isGroupStage = match.section === 'group';
  if (isGroupStage && sport.allowDraw) {
    if (match.usingPenalties && match.penaltyA === match.penaltyB) {
      return {
        ok: false,
        reason: 'Skor adu penalti tidak boleh imbang.',
      };
    }
    return { ok: true };
  }

  if (match.scoreA !== match.scoreB) {
    return { ok: true };
  }

  if (match.usingPenalties && match.penaltyA !== match.penaltyB) {
    return { ok: true };
  }

  if (sport.presetId === 'futsal' && sport.allowPenaltyShootout && !isGroupStage) {
    return {
      ok: false,
      reason:
        'Skor imbang di babak gugur! Aktifkan Adu Penalti untuk menentukan pemenang.',
    };
  }

  return {
    ok: false,
    reason: 'Skor tidak boleh imbang untuk menentukan pemenang.',
  };
}
