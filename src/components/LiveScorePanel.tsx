import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Tv,
  Undo2,
  X,
  AlertCircle,
  Edit3,
  Zap,
  Unlock,
  CalendarClock,
  Clock,
} from 'lucide-react';
import {
  Match,
  MatchScoreSnapshot,
  Participant,
  SetScore,
  SportConfig,
} from '../types/tournament';
import {
  formatShortDateTimeId,
  toDateTimeLocalValue,
} from '../utils/datetime';
import {
  applyBadmintonSetInputs,
  applyPointDelta,
  canCompleteMatch,
  commitBadmintonSet,
  evaluateRacketSetStatus,
  formatMatchClock,
  getEffectiveBestOf,
  getRequiredSetWins,
  isChampionshipFinalMatch,
  isMatchAlreadyDecidedBySets,
} from '../utils/sports';
import { soundEngine } from '../utils/sound';

interface LiveScorePanelProps {
  match: Match;
  sport: SportConfig;
  participantA: Participant | null;
  participantB: Participant | null;
  compact?: boolean;
  onUpdateMatch: (matchId: string, updater: (m: Match) => Match) => void;
  onCompleteMatch: (matchId: string) => void;
  onUnlockMatch?: (matchId: string) => void;
  onLaunchBroadcast: (matchId: string) => void;
  onFocusMatch?: (matchId: string) => void;
  onClose?: () => void;
}

function makeSnapshot(m: Match): MatchScoreSnapshot {
  return {
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    setsA: m.setsA,
    setsB: m.setsB,
    currentSetIndex: m.currentSetIndex,
    setHistory: [...m.setHistory],
    servingSide: m.servingSide,
    penaltyA: m.penaltyA,
    penaltyB: m.penaltyB,
    usingPenalties: m.usingPenalties,
    half: m.half,
    elapsedSeconds: m.elapsedSeconds,
  };
}

export function getLiveElapsedSeconds(m: Match, now = Date.now()): number {
  if (!m.timerRunning || !m.timerLastStartedAt) {
    return m.elapsedSeconds;
  }
  const delta = Math.max(0, Math.floor((now - m.timerLastStartedAt) / 1000));
  return m.elapsedSeconds + delta;
}

function buildInitialSetDrafts(match: Match, bestOf: number): SetScore[] {
  const rows: SetScore[] = [];
  for (let i = 0; i < bestOf; i++) {
    if (i < match.setHistory.length) {
      rows.push({ ...match.setHistory[i] });
    } else if (i === match.setHistory.length && (match.scoreA > 0 || match.scoreB > 0)) {
      rows.push({ a: match.scoreA, b: match.scoreB });
    } else {
      rows.push({ a: 0, b: 0 });
    }
  }
  return rows;
}

export const LiveScorePanel: React.FC<LiveScorePanelProps> = ({
  match,
  sport,
  participantA,
  participantB,
  compact = false,
  onUpdateMatch,
  onCompleteMatch,
  onUnlockMatch,
  onLaunchBroadcast,
  onFocusMatch,
  onClose,
}) => {
  const [nowTick, setNowTick] = useState(Date.now());
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [badmintonInputMode, setBadmintonInputMode] = useState<'live' | 'manual_sets'>('live');
  const [setDrafts, setSetDrafts] = useState<SetScore[]>(() =>
    buildInitialSetDrafts(match, sport.bestOf)
  );

  useEffect(() => {
    setSetDrafts(buildInitialSetDrafts(match, sport.bestOf));
  }, [match.id, match.setHistory, match.scoreA, match.scoreB, sport.bestOf]);

  useEffect(() => {
    if (!match.timerRunning) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [match.timerRunning]);

  const isCompleted = match.status === 'completed';
  const isBadminton = sport.presetId === 'badminton';
  const isFutsal = sport.presetId === 'futsal';
  const isEsports = sport.presetId === 'esports';
  const isBilliard = sport.presetId === 'billiard';
  const isCustom = !isBadminton && !isFutsal && !isEsports && !isBilliard;

  const racketStatus = isBadminton
    ? evaluateRacketSetStatus(
        match.scoreA,
        match.scoreB,
        match.setsA,
        match.setsB,
        sport
      )
    : null;

  const badmintonDecided = isBadminton && isMatchAlreadyDecidedBySets(match, sport);
  const effectiveBestOf = getEffectiveBestOf(match, sport);
  const neededSets = getRequiredSetWins(effectiveBestOf);
  const raceToTarget = Math.max(1, sport.raceTo);

  const esportsDecided =
    isEsports && (match.scoreA >= neededSets || match.scoreB >= neededSets);
  const billiardDecided =
    isBilliard && (match.scoreA >= raceToTarget || match.scoreB >= raceToTarget);

  const plusDisabled =
    isCompleted ||
    badmintonDecided ||
    Boolean(racketStatus?.setWinner) ||
    esportsDecided ||
    billiardDecided;

  const currentElapsed = getLiveElapsedSeconds(match, nowTick);
  const targetDurationSecs = sport.halfDurationMinutes * 60;
  const clockProgressPct =
    targetDurationSecs > 0
      ? Math.min(100, Math.round((currentElapsed / targetDurationSecs) * 100))
      : 0;
  const halfTimeReached = isFutsal && currentElapsed >= targetDurationSecs;

  const adjustScore = (side: 'A' | 'B', delta: number) => {
    if (isCompleted) return;
    setValidationMsg(null);
    onUpdateMatch(match.id, (m) => {
      const updated = applyPointDelta(m, sport, side, delta);
      if (updated === m) return m;
      soundEngine.playScoreBeep(delta > 0);
      return {
        ...updated,
        undoStack: [...m.undoStack.slice(-24), makeSnapshot(m)],
      };
    });
  };

  const adjustPenalty = (side: 'A' | 'B', delta: number) => {
    if (isCompleted) return;
    setValidationMsg(null);
    soundEngine.playScoreBeep(delta > 0);
    onUpdateMatch(match.id, (m) => {
      const snap = makeSnapshot(m);
      return {
        ...m,
        status: m.status === 'pending' ? 'live' : m.status,
        penaltyA: side === 'A' ? Math.max(0, m.penaltyA + delta) : m.penaltyA,
        penaltyB: side === 'B' ? Math.max(0, m.penaltyB + delta) : m.penaltyB,
        undoStack: [...m.undoStack.slice(-24), snap],
      };
    });
  };

  const handleUndo = () => {
    if (isCompleted || match.undoStack.length === 0) return;
    setValidationMsg(null);
    onUpdateMatch(match.id, (m) => {
      const stack = [...m.undoStack];
      const last = stack.pop();
      if (!last) return m;
      return {
        ...m,
        ...last,
        undoStack: stack,
      };
    });
  };

  const handleCommitSet = () => {
    if (isCompleted || !racketStatus?.setWinner || badmintonDecided) return;
    setValidationMsg(null);
    soundEngine.playWinFanfare();
    onUpdateMatch(match.id, (m) => {
      const committed = commitBadmintonSet(m, sport);
      if (committed === m) return m;
      return {
        ...committed,
        undoStack: [...m.undoStack.slice(-24), makeSnapshot(m)],
      };
    });
  };

  const handleApplyManualSets = () => {
    if (isCompleted) return;
    const res = applyBadmintonSetInputs(match, sport, setDrafts);
    if (!res.ok || !res.match) {
      setValidationMsg(res.error ?? 'Format skor per set tidak valid.');
      return;
    }
    setValidationMsg(null);
    soundEngine.playWinFanfare();
    const updatedMatch = res.match;
    onUpdateMatch(match.id, (m) => ({
      ...updatedMatch,
      undoStack: [...m.undoStack.slice(-24), makeSnapshot(m)],
    }));
    setBadmintonInputMode('live');
  };

  const handleToggleTimer = () => {
    if (isCompleted) return;
    onUpdateMatch(match.id, (m) => {
      if (m.timerRunning) {
        return {
          ...m,
          elapsedSeconds: getLiveElapsedSeconds(m),
          timerRunning: false,
          timerLastStartedAt: null,
        };
      }
      const now = Date.now();
      return {
        ...m,
        status: m.status === 'pending' ? 'live' : m.status,
        startedAt: m.startedAt ?? now,
        timerRunning: true,
        timerLastStartedAt: now,
      };
    });
  };

  const handleResetTimer = () => {
    if (isCompleted) return;
    onUpdateMatch(match.id, (m) => ({
      ...m,
      elapsedSeconds: 0,
      timerRunning: false,
      timerLastStartedAt: null,
    }));
  };

  const handleToggleLiveStatus = () => {
    if (isCompleted) return;
    onUpdateMatch(match.id, (m) => {
      const nextStatus = m.status === 'live' ? 'pending' : 'live';
      return {
        ...m,
        status: nextStatus,
        startedAt: nextStatus === 'live' ? (m.startedAt ?? Date.now()) : m.startedAt,
      };
    });
  };

  const handleFinishMatch = () => {
    let matchToValidate = match;

    // Auto-commit the final winning Badminton set if user clicks Lock directly when setWinner exists
    if (isBadminton && !badmintonDecided && racketStatus?.setWinner) {
      const committed = commitBadmintonSet(match, sport);
      if (committed !== match) {
        onUpdateMatch(match.id, (m) => commitBadmintonSet(m, sport));
        matchToValidate = committed;
      }
    }

    const check = canCompleteMatch(matchToValidate, sport);
    if (!check.ok) {
      setValidationMsg(check.reason ?? 'Pertandingan belum bisa diselesaikan.');
      return;
    }

    setValidationMsg(null);
    soundEngine.playWinFanfare();
    onCompleteMatch(match.id);
  };

  const nameA = participantA?.name ?? 'Peserta A';
  const nameB = participantB?.name ?? 'Peserta B';

  const isBadmintonInterval =
    isBadminton &&
    !badmintonDecided &&
    !racketStatus?.setWinner &&
    sport.pointsPerSet === 21 &&
    Math.max(match.scoreA, match.scoreB) === 11 &&
    Math.min(match.scoreA, match.scoreB) < 11;

  const isKnockoutTie =
    isFutsal &&
    match.section !== 'group' &&
    match.scoreA === match.scoreB &&
    !isCompleted;

  return (
    <div
      className={`bg-white border rounded-2xl overflow-hidden transition-colors shadow-sm ${
        match.status === 'live'
          ? 'border-rose-300'
          : isCompleted
            ? 'border-emerald-300'
            : 'border-indigo-200/90'
      }`}
    >
      {/* Top Operator Header (Status Color-Coded) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 text-white ${
          match.status === 'live'
            ? 'bg-gradient-to-r from-rose-600 via-red-600 to-rose-700'
            : isCompleted
              ? 'bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800'
              : 'bg-gradient-to-r from-slate-800 via-indigo-950 to-indigo-900'
        } ${compact ? 'px-3.5 py-2.5 sm:px-4 sm:py-3' : 'px-4 py-3 sm:px-5 sm:py-4'}`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-mono-tabular font-bold text-white/80">
            Match #{match.matchNumber}
          </span>
          <span aria-hidden="true" className="text-white/40">
            ·
          </span>
          <span className="text-xs sm:text-sm font-bold text-white">
            {match.roundLabel}
            {match.groupId ? ` (${match.groupId})` : ''}
          </span>
          <span aria-hidden="true" className="text-white/40">
            ·
          </span>
          <input
            type="text"
            value={match.courtName}
            aria-label={`Nama lapangan atau meja Match ${match.matchNumber}`}
            onChange={(e) =>
              onUpdateMatch(match.id, (m) => ({ ...m, courtName: e.target.value }))
            }
            className={`px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/20 focus:bg-white/25 border border-white/25 text-xs font-semibold text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/30 ${
              compact ? 'w-24 sm:w-28' : 'w-32'
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {!isCompleted && (
            <button
              type="button"
              onClick={handleToggleLiveStatus}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                match.status === 'live'
                  ? 'bg-white text-rose-700 shadow-sm'
                  : 'bg-white/15 hover:bg-white/25 border border-white/25 text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{match.status === 'live' ? 'Sedang LIVE' : 'Tandai LIVE'}</span>
            </button>
          )}

          {onFocusMatch && (
            <button
              type="button"
              onClick={() => onFocusMatch(match.id)}
              aria-label={`Fokus Match ${match.matchNumber}`}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fokus</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onLaunchBroadcast(match.id)}
            aria-label={`Mode Broadcast TV Match ${match.matchNumber}`}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-indigo-700 hover:bg-indigo-50 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>{compact ? 'TV' : 'Mode Broadcast / TV'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel skor"
              className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className={compact ? 'p-3.5 sm:p-5 space-y-3.5 sm:space-y-4' : 'p-4 sm:p-6 space-y-4 sm:space-y-5'}>
        {/* Match Schedule & Actual Time Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label
              htmlFor={`match-schedule-${match.id}`}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600 whitespace-nowrap"
            >
              <CalendarClock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>Jadwal:</span>
            </label>
            <input
              id={`match-schedule-${match.id}`}
              type="datetime-local"
              value={toDateTimeLocalValue(match.scheduledAt)}
              disabled={isCompleted}
              aria-label={`Jadwal tanggal dan jam Match ${match.matchNumber}`}
              onChange={(e) => {
                const val = e.target.value;
                onUpdateMatch(match.id, (m) => ({
                  ...m,
                  scheduledAt: val || undefined,
                }));
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 disabled:bg-transparent disabled:border-transparent border border-slate-200 text-xs font-mono-tabular font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-slate-500">
            {match.startedAt && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-medium">
                <Clock className="w-3 h-3" />
                <span>Mulai {formatShortDateTimeId(match.startedAt)}</span>
              </span>
            )}
            {match.completedAt && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                <span>Selesai {formatShortDateTimeId(match.completedAt)}</span>
              </span>
            )}
          </div>
        </div>

        {/* ================= BADMINTON / PING PONG PER-SET SCOREBOARD ================= */}
        {isBadminton && racketStatus && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-slate-600 flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900">
                  {sport.sportName} · Best of {sport.bestOf} Set
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  Target {sport.pointsPerSet} poin
                  {sport.pointsPerSet === 21 ? ` (Max ${sport.maxDeucePoint})` : ' (Deuce +2)'}
                </span>
              </div>

              {!isCompleted && (
                <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setBadmintonInputMode('live');
                      setValidationMsg(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      badmintonInputMode === 'live'
                        ? 'bg-white text-indigo-600 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Live Poin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSetDrafts(buildInitialSetDrafts(match, sport.bestOf));
                      setBadmintonInputMode('manual_sets');
                      setValidationMsg(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      badmintonInputMode === 'manual_sets'
                        ? 'bg-white text-indigo-600 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Input Per Set</span>
                  </button>
                </div>
              )}
            </div>

            {/* Official Match Set Table */}
            <div className="border border-indigo-200/80 rounded-2xl overflow-x-auto bg-indigo-50/35">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-indigo-50/90 border-b border-indigo-200/80 text-[11px] sm:text-xs text-slate-600">
                    <th className="py-2 sm:py-2.5 px-2.5 sm:px-4 font-semibold">{sport.participantTerm}</th>
                    {Array.from({ length: sport.bestOf }, (_, idx) => {
                      const isActiveCol =
                        !isCompleted && !badmintonDecided && idx === match.currentSetIndex;
                      return (
                        <th
                          key={idx}
                          className={`py-2 sm:py-2.5 px-1.5 sm:px-2 text-center font-mono-tabular font-bold w-10 sm:w-16 ${
                            isActiveCol ? 'bg-indigo-50 text-indigo-700' : ''
                          }`}
                        >
                          <span className="sm:hidden">S{idx + 1}</span>
                          <span className="hidden sm:inline">Set {idx + 1}</span>
                        </th>
                      );
                    })}
                    <th className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right font-bold text-slate-800 w-11 sm:w-16">
                      Set
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 text-xs sm:text-sm bg-white">
                  {(['A', 'B'] as const).map((side) => {
                    const pName = side === 'A' ? nameA : nameB;
                    const pSets = side === 'A' ? match.setsA : match.setsB;
                    const isServing = match.servingSide === side && !badmintonDecided && !isCompleted;
                    const isOverallWinner =
                      (isCompleted && match.winnerId === (side === 'A' ? match.participantAId : match.participantBId)) ||
                      (badmintonDecided && pSets >= neededSets);

                    return (
                      <tr key={side} className={isOverallWinner ? 'bg-emerald-50/40' : ''}>
                        <td className="py-2.5 sm:py-3 px-2.5 sm:px-4">
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span
                              className={`font-bold truncate max-w-[115px] sm:max-w-none ${
                                isOverallWinner ? 'text-emerald-700' : 'text-slate-900'
                              }`}
                            >
                              {pName}
                            </span>
                            {isServing && (
                              <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] sm:text-[10px] font-bold shrink-0">
                                SERVIS
                              </span>
                            )}
                          </div>
                        </td>
                        {Array.from({ length: sport.bestOf }, (_, idx) => {
                          const completed = match.setHistory[idx];
                          const isCurrent =
                            !completed &&
                            !badmintonDecided &&
                            !isCompleted &&
                            idx === match.currentSetIndex;
                          const val = completed
                            ? side === 'A'
                              ? completed.a
                              : completed.b
                            : isCurrent
                              ? side === 'A'
                                ? match.scoreA
                                : match.scoreB
                              : null;
                          const wonThisSet =
                            completed &&
                            (side === 'A' ? completed.a > completed.b : completed.b > completed.a);

                          return (
                            <td
                              key={idx}
                              className={`py-2.5 sm:py-3 px-1.5 sm:px-2 text-center font-mono-tabular ${
                                isCurrent
                                  ? 'bg-indigo-50/60 font-extrabold text-indigo-700'
                                  : wonThisSet
                                    ? 'font-extrabold text-emerald-600'
                                    : 'font-medium text-slate-600'
                              }`}
                            >
                              {val === null ? '–' : val}
                            </td>
                          );
                        })}
                        <td className="py-2.5 sm:py-3 px-2.5 sm:px-4 text-right font-mono-tabular text-sm sm:text-base font-extrabold text-slate-900">
                          {pSets}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Live Rule Status Badges & Set Transition Action */}
            {(racketStatus.isMaxCap ||
              racketStatus.isDeuce ||
              racketStatus.matchPointSide ||
              racketStatus.gamePointSide ||
              isBadmintonInterval ||
              racketStatus.setWinner ||
              badmintonDecided) && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {badmintonDecided && (
                    <span className="px-3 py-1 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold">
                      Pertandingan Selesai ({match.setsA > match.setsB ? nameA : nameB} unggul{' '}
                      {match.setsA}-{match.setsB} Set)
                    </span>
                  )}
                  {!badmintonDecided && racketStatus.isMaxCap && (
                    <span className="px-3 py-1 rounded-full bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold">
                      POIN PENENTUAN MAX {sport.maxDeucePoint}
                    </span>
                  )}
                  {!badmintonDecided && racketStatus.isDeuce && !racketStatus.isMaxCap && (
                    <span className="px-3 py-1 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold">
                      DEUCE / SETTING (Selisih 2 Poin)
                    </span>
                  )}
                  {!badmintonDecided && racketStatus.matchPointSide && (
                    <span className="px-3 py-1 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold">
                      MATCH POINT ({racketStatus.matchPointSide === 'A' ? nameA : nameB})
                    </span>
                  )}
                  {!badmintonDecided &&
                    !racketStatus.matchPointSide &&
                    racketStatus.gamePointSide && (
                      <span className="px-3 py-1 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold">
                        GAME POINT (
                        {racketStatus.gamePointSide === 'BOTH'
                          ? 'Keduanya'
                          : racketStatus.gamePointSide === 'A'
                            ? nameA
                            : nameB}
                        )
                      </span>
                    )}
                  {isBadmintonInterval && (
                    <span className="px-3 py-1 rounded-full bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold">
                      INTERVAL 11 POIN
                    </span>
                  )}
                  {!badmintonDecided && racketStatus.setWinner && (
                    <span className="text-xs font-bold text-emerald-700">
                      Set {match.currentSetIndex + 1} dimenangkan{' '}
                      {racketStatus.setWinner === 'A' ? nameA : nameB} ({match.scoreA}-{match.scoreB})
                    </span>
                  )}
                </div>

                {!badmintonDecided && racketStatus.setWinner && !isCompleted && (
                  <button
                    type="button"
                    onClick={handleCommitSet}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    {(racketStatus.setWinner === 'A' ? match.setsA + 1 : match.setsB + 1) >= neededSets
                      ? `Konfirmasi Set ${match.currentSetIndex + 1} & Menang Match`
                      : `Simpan Set ${match.currentSetIndex + 1} & Lanjut Set ${match.currentSetIndex + 2}`}
                  </button>
                )}

                {badmintonDecided && !isCompleted && badmintonInputMode === 'live' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSetDrafts(buildInitialSetDrafts(match, sport.bestOf));
                      setBadmintonInputMode('manual_sets');
                      setValidationMsg(null);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Ubah Skor Per Set</span>
                  </button>
                )}
              </div>
            )}

            {/* Direct Per-Set Input Form */}
            {badmintonInputMode === 'manual_sets' && !isCompleted && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">
                    Input Langsung Skor Set (Sesuai Lembar Wasit)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Kosongkan Set 3 jika pertandingan selesai 2-0
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {setDrafts.map((s, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-indigo-700">Set {idx + 1}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`set-${match.id}-${idx}-a`}
                            className="block text-[11px] font-medium text-slate-500 truncate mb-1"
                          >
                            {nameA}
                          </label>
                          <input
                            id={`set-${match.id}-${idx}-a`}
                            type="number"
                            min={0}
                            max={sport.pointsPerSet === 21 ? sport.maxDeucePoint : 99}
                            value={s.a}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setSetDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, a: val } : item))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 focus:bg-white border border-slate-200 text-sm font-mono-tabular font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`set-${match.id}-${idx}-b`}
                            className="block text-[11px] font-medium text-slate-500 truncate mb-1"
                          >
                            {nameB}
                          </label>
                          <input
                            id={`set-${match.id}-${idx}-b`}
                            type="number"
                            min={0}
                            max={sport.pointsPerSet === 21 ? sport.maxDeucePoint : 99}
                            value={s.b}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setSetDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, b: val } : item))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 focus:bg-white border border-slate-200 text-sm font-mono-tabular font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBadmintonInputMode('live');
                      setValidationMsg(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyManualSets}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold shadow-sm cursor-pointer"
                  >
                    Terapkan Skor Set
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= FUTSAL / SEPAK BOLA TIMER & HALF ================= */}
        {isFutsal && (
          <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="text-3xl sm:text-4xl font-mono-tabular font-extrabold text-slate-900">
                  {formatMatchClock(currentElapsed)}
                </div>
                <div className="text-xs text-slate-500 space-y-0.5">
                  <div className="font-bold text-slate-800 flex items-center gap-2">
                    <span>Babak {match.half} dari 2</span>
                    {halfTimeReached && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Waktu Babak Selesai
                      </span>
                    )}
                  </div>
                  <div>Target: {formatMatchClock(targetDurationSecs)} per babak</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
                  {([1, 2] as const).map((h) => (
                    <button
                      key={h}
                      type="button"
                      disabled={isCompleted}
                      onClick={() =>
                        onUpdateMatch(match.id, (m) => ({
                          ...m,
                          half: h,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        match.half === h
                          ? 'bg-white text-indigo-600 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Babak {h}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={isCompleted}
                  onClick={handleToggleTimer}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm ${
                    match.timerRunning
                      ? 'bg-amber-500 hover:bg-amber-400 text-white'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-white'
                  } disabled:opacity-40`}
                >
                  {match.timerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause Timer</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Mulai Timer</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isCompleted}
                  onClick={handleResetTimer}
                  aria-label="Reset timer pertandingan"
                  className="p-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 text-slate-600 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  halfTimeReached ? 'bg-amber-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${clockProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* ================= ESPORTS BO MAP / GAME TRACKER ================= */}
        {isEsports && (
          <div className="bg-purple-50/60 border border-purple-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">
                {sport.sportName} · Best of {effectiveBestOf} (Target {neededSets} Kemenangan Game)
                {effectiveBestOf !== sport.bestOf && (
                  <span className="text-indigo-600 font-semibold">
                    {' '}
                    · {isChampionshipFinalMatch(match) ? 'Perebutan Juara 1' : 'Perebutan Juara 3'}
                  </span>
                )}
              </span>
              <span className="font-mono-tabular font-semibold text-indigo-600">
                {esportsDecided
                  ? `Pemenang Tercapai (${match.scoreA > match.scoreB ? nameA : nameB})`
                  : match.scoreA === neededSets - 1 || match.scoreB === neededSets - 1
                    ? 'MATCH POINT'
                    : `Skor Game: ${match.scoreA} - ${match.scoreB}`}
              </span>
            </div>

            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.min(effectiveBestOf, 5)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: effectiveBestOf }, (_, idx) => {
                const gameResult = match.setHistory[idx];
                const winnerName = gameResult
                  ? gameResult.a > gameResult.b
                    ? nameA
                    : nameB
                  : null;
                const isNext = !gameResult && idx === match.setHistory.length && !esportsDecided;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border px-3 py-2 text-center ${
                      gameResult
                        ? gameResult.a > gameResult.b
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : isNext
                          ? 'bg-white border-indigo-300 text-slate-800'
                          : 'bg-slate-100/60 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="text-[11px] font-bold">Game {idx + 1}</div>
                    <div className="text-xs font-semibold truncate mt-0.5">
                      {winnerName ? winnerName : isNext ? 'Sedang Main' : '–'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= BILLIARD RACE TO X TRACKER ================= */}
        {isBilliard && (
          <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">
                Billiard · Race to {raceToTarget} Rack
              </span>
              <div className="flex items-center gap-2">
                {match.scoreA === raceToTarget - 1 && match.scoreB === raceToTarget - 1 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    HILL-HILL!
                  </span>
                )}
                {billiardDecided && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    Target Tercapai
                  </span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { name: nameA, val: match.scoreA, bar: 'bg-emerald-500' },
                { name: nameB, val: match.scoreB, bar: 'bg-indigo-600' },
              ].map((side, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span className="truncate">{side.name}</span>
                    <span className="font-mono-tabular">
                      {side.val}/{raceToTarget} Rack
                      {side.val === raceToTarget - 1 ? ' · On The Hill' : ''}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${side.bar} transition-all`}
                      style={{
                        width: `${Math.min(100, Math.round((side.val / raceToTarget) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= CUSTOM SPORT BANNER ================= */}
        {isCustom && (
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              {sport.sportName} · Satuan: {sport.scoreTerm}
            </span>
            <span className="font-mono-tabular font-semibold text-indigo-600">
              {sport.targetScore > 0
                ? `Target: ${sport.targetScore} ${sport.scoreTerm}`
                : sport.allowDraw
                  ? 'Skor Bebas (Boleh Seri)'
                  : 'Skor Bebas (Wajib Menang)'}
            </span>
          </div>
        )}

        {/* ================= MAIN SCOREBOARD OPERATOR GRID ================= */}
        {(!isBadminton || badmintonInputMode === 'live') && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-3' : 'gap-4'}`}>
            {/* Side A (Emerald Identity) */}
            <div
              className={`bg-gradient-to-br from-emerald-50/90 via-teal-50/45 to-white border border-emerald-200/90 rounded-2xl flex flex-col justify-between ${
                compact ? 'p-4 space-y-3.5' : 'p-5 space-y-5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-700">
                    {sport.participantTerm} A
                    {isBadminton && !badmintonDecided
                      ? ` · Poin Set ${match.currentSetIndex + 1}`
                      : ''}
                  </div>
                  <div
                    className={`font-bold text-slate-900 truncate mt-0.5 ${
                      compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
                    }`}
                  >
                    {nameA}
                  </div>
                </div>
                {isBadminton && (
                  <button
                    type="button"
                    disabled={isCompleted || badmintonDecided}
                    onClick={() =>
                      onUpdateMatch(match.id, (m) => ({ ...m, servingSide: 'A' }))
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                      match.servingSide === 'A'
                        ? 'bg-amber-400 text-slate-950 shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {match.servingSide === 'A' ? '● Servis' : 'Set Servis'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5 sm:gap-4">
                <button
                  type="button"
                  disabled={isCompleted || badmintonDecided || match.scoreA === 0}
                  onClick={() => adjustScore('A', -1)}
                  aria-label={`Kurangi 1 ${sport.scoreTerm} ${nameA}`}
                  className={`rounded-xl bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs ${
                    compact ? 'w-11 h-11' : 'w-16 h-14'
                  }`}
                >
                  <Minus className={compact ? 'w-5 h-5' : 'w-6 h-6'} />
                </button>

                <div className="text-center flex-1 min-w-0">
                  <div
                    className={`font-mono-tabular font-extrabold text-emerald-950 leading-none ${
                      compact ? 'text-4xl sm:text-5xl' : 'text-6xl'
                    }`}
                  >
                    {isBadminton && badmintonDecided ? match.setsA : match.scoreA}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-600/80 mt-1">
                    {isBadminton && badmintonDecided ? 'Total Set' : sport.scoreTerm}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={plusDisabled}
                  onClick={() => adjustScore('A', 1)}
                  aria-label={`Tambah 1 ${sport.scoreTerm} ${nameA}`}
                  className={`rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center gap-1 shadow-md shadow-emerald-500/25 transition-all cursor-pointer shrink-0 ${
                    compact ? 'w-14 h-11' : 'w-20 h-14'
                  }`}
                >
                  <Plus className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
                  <span className={compact ? 'text-base' : 'text-lg'}>1</span>
                </button>
              </div>
            </div>

            {/* Side B (Indigo/Blue Identity) */}
            <div
              className={`bg-gradient-to-br from-indigo-50/90 via-blue-50/45 to-white border border-indigo-200/90 rounded-2xl flex flex-col justify-between ${
                compact ? 'p-4 space-y-3.5' : 'p-5 space-y-5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-indigo-700">
                    {sport.participantTerm} B
                    {isBadminton && !badmintonDecided
                      ? ` · Poin Set ${match.currentSetIndex + 1}`
                      : ''}
                  </div>
                  <div
                    className={`font-bold text-slate-900 truncate mt-0.5 ${
                      compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
                    }`}
                  >
                    {nameB}
                  </div>
                </div>
                {isBadminton && (
                  <button
                    type="button"
                    disabled={isCompleted || badmintonDecided}
                    onClick={() =>
                      onUpdateMatch(match.id, (m) => ({ ...m, servingSide: 'B' }))
                    }
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                      match.servingSide === 'B'
                        ? 'bg-amber-400 text-slate-950 shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {match.servingSide === 'B' ? '● Servis' : 'Set Servis'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5 sm:gap-4">
                <button
                  type="button"
                  disabled={isCompleted || badmintonDecided || match.scoreB === 0}
                  onClick={() => adjustScore('B', -1)}
                  aria-label={`Kurangi 1 ${sport.scoreTerm} ${nameB}`}
                  className={`rounded-xl bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs ${
                    compact ? 'w-11 h-11' : 'w-16 h-14'
                  }`}
                >
                  <Minus className={compact ? 'w-5 h-5' : 'w-6 h-6'} />
                </button>

                <div className="text-center flex-1 min-w-0">
                  <div
                    className={`font-mono-tabular font-extrabold text-indigo-950 leading-none ${
                      compact ? 'text-4xl sm:text-5xl' : 'text-6xl'
                    }`}
                  >
                    {isBadminton && badmintonDecided ? match.setsB : match.scoreB}
                  </div>
                  <div className="text-[11px] font-semibold text-indigo-600/80 mt-1">
                    {isBadminton && badmintonDecided ? 'Total Set' : sport.scoreTerm}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={plusDisabled}
                  onClick={() => adjustScore('B', 1)}
                  aria-label={`Tambah 1 ${sport.scoreTerm} ${nameB}`}
                  className={`rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center gap-1 shadow-md shadow-indigo-500/25 transition-all cursor-pointer shrink-0 ${
                    compact ? 'w-14 h-11' : 'w-20 h-14'
                  }`}
                >
                  <Plus className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
                  <span className={compact ? 'text-base' : 'text-lg'}>1</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Futsal Penalty Shootout Panel */}
        {isFutsal && sport.allowPenaltyShootout && match.section !== 'group' && (
          <div
            className={`border rounded-2xl p-4 space-y-3 transition-colors ${
              isKnockoutTie && !match.usingPenalties
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-sm font-bold text-slate-800 block">
                  Adu Penalti (Khusus Seri di Babak Knockout)
                </span>
                {isKnockoutTie && !match.usingPenalties && (
                  <span className="text-xs font-medium text-amber-700">
                    Skor gol imbang — aktifkan Adu Penalti untuk menentukan pemenang.
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={isCompleted}
                onClick={() =>
                  onUpdateMatch(match.id, (m) => ({
                    ...m,
                    usingPenalties: !m.usingPenalties,
                  }))
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  match.usingPenalties
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {match.usingPenalties ? 'Penalti Aktif' : 'Aktifkan Adu Penalti'}
              </button>
            </div>

            {match.usingPenalties && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {nameA}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isCompleted || match.penaltyA === 0}
                      onClick={() => adjustPenalty('A', -1)}
                      aria-label={`Kurangi penalti ${nameA}`}
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-mono-tabular font-bold text-lg text-amber-600">
                      {match.penaltyA}
                    </span>
                    <button
                      type="button"
                      disabled={isCompleted}
                      onClick={() => adjustPenalty('A', 1)}
                      aria-label={`Tambah penalti ${nameA}`}
                      className="w-9 h-9 rounded-lg bg-amber-500 text-white font-bold flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {nameB}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isCompleted || match.penaltyB === 0}
                      onClick={() => adjustPenalty('B', -1)}
                      aria-label={`Kurangi penalti ${nameB}`}
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-mono-tabular font-bold text-lg text-amber-600">
                      {match.penaltyB}
                    </span>
                    <button
                      type="button"
                      disabled={isCompleted}
                      onClick={() => adjustPenalty('B', 1)}
                      aria-label={`Tambah penalti ${nameB}`}
                      className="w-9 h-9 rounded-lg bg-amber-500 text-white font-bold flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {validationMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{validationMsg}</span>
          </div>
        )}

        {/* Footer Actions: Undo & Complete */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isCompleted || match.undoStack.length === 0}
            onClick={handleUndo}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
            <span>Undo</span>
          </button>

          {isCompleted ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-emerald-700 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>
                  Hasil Terkunci{' '}
                  {match.isDraw
                    ? '(Seri)'
                    : `· Pemenang: ${match.winnerId === match.participantAId ? nameA : nameB}`}
                </span>
              </div>
              {onUnlockMatch && (
                <button
                  type="button"
                  onClick={() => {
                    setValidationMsg(null);
                    onUnlockMatch(match.id);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Buka Kunci &amp; Edit Hasil</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleFinishMatch}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold text-sm flex items-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-4 h-4" />
              <span>Selesaikan &amp; Kunci Hasil</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
