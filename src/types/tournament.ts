export type SportPresetId =
  | 'esports'
  | 'badminton'
  | 'futsal'
  | 'billiard'
  | 'custom';

export type TournamentFormat =
  | 'single_elim'
  | 'double_elim'
  | 'round_robin'
  | 'hybrid';

export type MatchStatus = 'pending' | 'live' | 'completed';

export type MatchSection =
  | 'single'
  | 'third_place'
  | 'upper'
  | 'lower'
  | 'grand_final'
  | 'group';

export interface SetScore {
  a: number;
  b: number;
}

export interface SportConfig {
  presetId: SportPresetId;
  sportName: string;
  participantTerm: 'Tim' | 'Pemain';
  scoreTerm: string;
  bestOf: 1 | 3 | 5 | 7;
  finalBestOf?: 3 | 5 | 7;
  thirdPlaceBestOf?: 3 | 5;
  targetScore: number;
  matchMode: 'Tunggal' | 'Ganda';
  pointsPerSet: 11 | 21;
  maxDeucePoint: number;
  halfDurationMinutes: number;
  allowPenaltyShootout: boolean;
  raceTo: number;
  allowDraw: boolean;
}

export interface Participant {
  id: string;
  name: string;
  seed: number;
}

export interface DrawSlot {
  index: number;
  label: string;
  participantId: string | null;
  groupId?: string;
}

export interface MatchScoreSnapshot {
  scoreA: number;
  scoreB: number;
  setsA: number;
  setsB: number;
  currentSetIndex: number;
  setHistory: SetScore[];
  servingSide: 'A' | 'B';
  penaltyA: number;
  penaltyB: number;
  usingPenalties: boolean;
  half: 1 | 2;
  elapsedSeconds: number;
}

export interface Match {
  id: string;
  matchNumber: number;
  round: number;
  roundLabel: string;
  section: MatchSection;
  groupId?: string;
  courtName: string;
  scheduledAt?: string;
  startedAt?: number | null;
  completedAt?: number | null;
  participantAId: string | null;
  participantBId: string | null;
  isByeA?: boolean;
  isByeB?: boolean;
  isByeMatch?: boolean;
  status: MatchStatus;
  scoreA: number;
  scoreB: number;
  setsA: number;
  setsB: number;
  currentSetIndex: number;
  setHistory: SetScore[];
  servingSide: 'A' | 'B';
  penaltyA: number;
  penaltyB: number;
  usingPenalties: boolean;
  half: 1 | 2;
  elapsedSeconds: number;
  timerRunning: boolean;
  timerLastStartedAt: number | null;
  winnerId: string | null;
  loserId: string | null;
  isDraw: boolean;
  nextMatchId: string | null;
  nextSlot?: 'A' | 'B';
  loserNextMatchId?: string | null;
  loserNextSlot?: 'A' | 'B';
  undoStack: MatchScoreSnapshot[];
}

export interface Tournament {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  scheduledStartAt?: string;
  sport: SportConfig;
  format: TournamentFormat;
  groupCount: 2 | 4 | 8;
  advancePerGroup: 1 | 2 | 4;
  includeThirdPlace: boolean;
  participants: Participant[];
  drawSlots: DrawSlot[];
  drawLocked: boolean;
  knockoutGenerated: boolean;
  matches: Match[];
  pointPenalties?: Record<string, number>;
}

export interface StandingRow {
  participantId: string;
  participantName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  penaltyPoints: number;
  points: number;
}
