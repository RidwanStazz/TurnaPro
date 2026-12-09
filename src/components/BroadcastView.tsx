import React, { useEffect, useRef, useState } from 'react';
import { Clock, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
import { Match, Participant, SportConfig } from '../types/tournament';
import { formatDateTimeId, formatShortDateTimeId } from '../utils/datetime';
import {
  evaluateRacketSetStatus,
  formatMatchClock,
  getEffectiveBestOf,
  getRequiredSetWins,
  isMatchAlreadyDecidedBySets,
} from '../utils/sports';
import { getLiveElapsedSeconds } from './LiveScorePanel';

interface BroadcastViewProps {
  tournamentName: string;
  match: Match;
  sport: SportConfig;
  participantA: Participant | null;
  participantB: Participant | null;
  onExit: () => void;
}

export const BroadcastView: React.FC<BroadcastViewProps> = ({
  tournamentName,
  match,
  sport,
  participantA,
  participantB,
  onExit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [tvTheme, setTvTheme] = useState<'navy' | 'light'>('navy');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [onExit]);

  const handleRequestFullscreen = () => {
    const el = containerRef.current;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const intervalMs = match.timerRunning ? 250 : 15000;
    const id = window.setInterval(() => setNowTick(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [match.timerRunning]);

  const nameA = participantA?.name ?? 'Peserta A';
  const nameB = participantB?.name ?? 'Peserta B';
  const isBadminton = sport.presetId === 'badminton';
  const isFutsal = sport.presetId === 'futsal';
  const badmintonDecided = isBadminton && isMatchAlreadyDecidedBySets(match, sport);
  const racketStatus = isBadminton
    ? evaluateRacketSetStatus(
        match.scoreA,
        match.scoreB,
        match.setsA,
        match.setsB,
        sport
      )
    : null;

  const elapsed = getLiveElapsedSeconds(match, nowTick);
  const isLight = tvTheme === 'light';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Mode Broadcast Scoreboard"
      className={`fixed inset-0 z-50 flex flex-col justify-between p-6 sm:p-10 select-none overflow-hidden ${
        isLight
          ? 'bg-[#F4F7FB] bg-gradient-to-br from-slate-50 via-white to-indigo-50 text-slate-900'
          : 'bg-[#070B19] bg-gradient-to-br from-[#070B19] via-[#0F172A] to-[#0B1228] text-slate-100'
      }`}
    >
      {/* Broadcast Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 pb-5 border-b ${
          isLight ? 'border-slate-200' : 'border-slate-800/80'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4 min-w-0">
          <div
            className={`px-3 py-1 rounded-full border text-xs sm:text-sm font-bold tracking-wider flex items-center gap-2 shrink-0 ${
              isLight
                ? 'bg-red-50 border-red-200 text-red-600'
                : 'bg-red-600/20 border-red-500 text-red-400'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <span>LIVE</span>
          </div>
          <div className="min-w-0">
            <h1
              className={`text-lg sm:text-2xl font-display font-bold truncate ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}
            >
              {tournamentName}
            </h1>
            <p
              className={`text-xs sm:text-sm truncate ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {sport.sportName} · {match.roundLabel}
              {match.groupId ? ` (${match.groupId})` : ''} · {match.courtName}
              {(match.startedAt || match.scheduledAt) && (
                <>
                  {' · '}
                  <span className="font-mono-tabular">
                    {match.startedAt
                      ? `Mulai ${formatShortDateTimeId(match.startedAt)}`
                      : `Jadwal ${formatShortDateTimeId(match.scheduledAt)}`}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-mono-tabular font-semibold ${
              isLight
                ? 'bg-white border-slate-200 text-slate-600'
                : 'bg-slate-900/90 border-slate-700 text-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatDateTimeId(nowTick)}</span>
          </div>
          <button
            type="button"
            onClick={() => setTvTheme((t) => (t === 'navy' ? 'light' : 'navy'))}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {isLight ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>TV Navy</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>TV Terang</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleRequestFullscreen}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Layar Penuh</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Minimize2 className="w-4 h-4" />
            <span>Keluar Broadcast</span>
          </button>
        </div>
      </div>

      {/* Center Broadcast Scoreboard */}
      <div className="flex-1 flex flex-col items-center justify-center my-6">
        {isFutsal && (
          <div className="mb-8 flex flex-col items-center">
            <div
              className={`text-xs sm:text-sm font-bold tracking-widest uppercase mb-1 ${
                isLight ? 'text-indigo-600' : 'text-cyan-400'
              }`}
            >
              Babak {match.half}
            </div>
            <div
              className={`text-5xl sm:text-7xl font-mono-tabular font-extrabold tracking-tight ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}
            >
              {formatMatchClock(elapsed)}
            </div>
          </div>
        )}

        {isBadminton && (
          <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
            <span
              className={`text-sm sm:text-base font-semibold ${
                isLight ? 'text-slate-700' : 'text-slate-300'
              }`}
            >
              {badmintonDecided
                ? `Hasil Akhir Set · Best of ${sport.bestOf}`
                : `Set ${match.currentSetIndex + 1} · Best of ${sport.bestOf}`}
            </span>
            {!badmintonDecided && racketStatus?.matchPointSide && (
              <span className="px-3 py-1 rounded-full bg-emerald-500 text-white text-xs sm:text-sm font-extrabold tracking-wide shadow-sm">
                MATCH POINT
              </span>
            )}
            {!badmintonDecided && !racketStatus?.matchPointSide && racketStatus?.gamePointSide && (
              <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs sm:text-sm font-extrabold tracking-wide shadow-sm">
                GAME POINT
              </span>
            )}
            {!badmintonDecided && racketStatus?.isDeuce && (
              <span className="px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-xs sm:text-sm font-extrabold tracking-wide shadow-sm">
                DEUCE
              </span>
            )}
          </div>
        )}

        {/* Main Team/Player Split */}
        <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-11 items-center gap-6">
          {/* Team A */}
          <div
            className={`md:col-span-5 rounded-3xl border p-6 sm:p-10 flex flex-col items-center text-center space-y-4 ${
              isLight
                ? 'bg-white border-slate-200 shadow-lg'
                : 'bg-[#0B1120]/90 border-slate-700/80 shadow-2xl'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              <span>{sport.participantTerm} A</span>
              {isBadminton && !badmintonDecided && match.servingSide === 'A' && (
                <span className="text-amber-500 font-bold">· ● SERVIS</span>
              )}
            </div>
            <div
              className={`text-2xl sm:text-4xl font-display font-extrabold leading-tight break-words w-full ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}
            >
              {nameA}
            </div>
            <div
              className={`text-7xl sm:text-9xl font-mono-tabular font-extrabold leading-none pt-2 ${
                isLight ? 'text-emerald-600' : 'text-emerald-400'
              }`}
            >
              {badmintonDecided ? match.setsA : match.scoreA}
            </div>
            {isBadminton && (
              <div
                className={`text-sm sm:text-base font-mono-tabular pt-2 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {badmintonDecided ? (
                  'Total Set Menang'
                ) : (
                  <>
                    Set Menang:{' '}
                    <strong className={isLight ? 'text-slate-900' : 'text-white'}>
                      {match.setsA}
                    </strong>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Center VS */}
          <div className="md:col-span-1 flex flex-col items-center justify-center gap-2">
            <span
              className={`text-2xl sm:text-3xl font-display font-extrabold ${
                isLight ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              VS
            </span>
          </div>

          {/* Team B */}
          <div
            className={`md:col-span-5 rounded-3xl border p-6 sm:p-10 flex flex-col items-center text-center space-y-4 ${
              isLight
                ? 'bg-white border-slate-200 shadow-lg'
                : 'bg-[#0B1120]/90 border-slate-700/80 shadow-2xl'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              <span>{sport.participantTerm} B</span>
              {isBadminton && !badmintonDecided && match.servingSide === 'B' && (
                <span className="text-amber-500 font-bold">· ● SERVIS</span>
              )}
            </div>
            <div
              className={`text-2xl sm:text-4xl font-display font-extrabold leading-tight break-words w-full ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}
            >
              {nameB}
            </div>
            <div
              className={`text-7xl sm:text-9xl font-mono-tabular font-extrabold leading-none pt-2 ${
                isLight ? 'text-indigo-600' : 'text-cyan-400'
              }`}
            >
              {badmintonDecided ? match.setsB : match.scoreB}
            </div>
            {isBadminton && (
              <div
                className={`text-sm sm:text-base font-mono-tabular pt-2 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {badmintonDecided ? (
                  'Total Set Menang'
                ) : (
                  <>
                    Set Menang:{' '}
                    <strong className={isLight ? 'text-slate-900' : 'text-white'}>
                      {match.setsB}
                    </strong>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Extra Detail Footer */}
        {isFutsal && match.usingPenalties && (
          <div
            className={`mt-8 px-6 py-3 rounded-2xl border font-mono-tabular text-lg sm:text-2xl font-bold ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
            }`}
          >
            Adu Penalti: {match.penaltyA} - {match.penaltyB}
          </div>
        )}

        {isBadminton && match.setHistory.length > 0 && (
          <div
            className={`mt-6 flex flex-wrap items-center justify-center gap-4 text-sm sm:text-base font-mono-tabular ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            {match.setHistory.map((s, i) => (
              <span key={i}>
                Set {i + 1}:{' '}
                <strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>
                  {s.a}-{s.b}
                </strong>
              </span>
            ))}
          </div>
        )}

        {(sport.presetId === 'esports' || sport.presetId === 'billiard') && (
          <div
            className={`mt-6 text-sm font-mono-tabular ${
              isLight ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {sport.presetId === 'esports'
              ? (() => {
                  const bo = getEffectiveBestOf(match, sport);
                  return `Best of ${bo} (Target ${getRequiredSetWins(bo)} Game)`;
                })()
              : `Race to ${sport.raceTo} Rack`}
          </div>
        )}
      </div>

      {/* Bottom Broadcast Footer */}
      <div
        className={`border-t pt-4 flex items-center justify-between gap-4 text-xs ${
          isLight
            ? 'border-slate-200 text-slate-500'
            : 'border-slate-800/80 text-slate-400'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold">Created By Mark One</span>
          <span className="opacity-40">·</span>
          <span>TurnaPro Broadcast View</span>
        </div>
        <span>Tekan ESC untuk keluar dari layar penuh</span>
      </div>
    </div>
  );
};
