import React, { useMemo, useState } from 'react';
import { Award, Medal, Radio, Trophy, Tv } from 'lucide-react';
import { Tournament } from '../types/tournament';
import {
  buildHybridKnockoutFromStandings,
  getTournamentPodium,
} from '../utils/bracket';
import { formatShortDateTimeId, formatTimeOnlyId } from '../utils/datetime';
import { getDisplayScores, getEffectiveBestOf } from '../utils/sports';
import { BracketTree } from './BracketTree';
import { StandingsSection } from './StandingsSection';

interface BracketTabProps {
  tournament: Tournament;
  onUpdateTournament: (updater: (prev: Tournament) => Tournament) => void;
  onSelectMatch: (matchId: string) => void;
  onLaunchBroadcast: (matchId: string) => void;
}

export const BracketTab: React.FC<BracketTabProps> = ({
  tournament,
  onUpdateTournament,
  onSelectMatch,
  onLaunchBroadcast,
}) => {
  const [hybridView, setHybridView] = useState<'groups' | 'knockout'>(
    tournament.knockoutGenerated ? 'knockout' : 'groups'
  );

  const podium = useMemo(() => getTournamentPodium(tournament), [tournament]);
  const liveMatches = useMemo(
    () => tournament.matches.filter((m) => m.status === 'live'),
    [tournament.matches]
  );

  const participantMap = useMemo(
    () => new Map(tournament.participants.map((p) => [p.id, p])),
    [tournament.participants]
  );

  const handleAdvanceToKnockout = () => {
    onUpdateTournament((prev) => {
      const groupOnly = prev.matches.filter((m) => m.section === 'group');
      const koMatches = buildHybridKnockoutFromStandings(prev);
      return {
        ...prev,
        matches: [...groupOnly, ...koMatches],
        knockoutGenerated: true,
        updatedAt: Date.now(),
      };
    });
    setHybridView('knockout');
  };

  const handleUpdatePointPenalty = (
    participantId: string,
    penaltyPoints: number
  ) => {
    const sanitized = Math.max(
      0,
      Math.floor(Number.isFinite(penaltyPoints) ? penaltyPoints : 0)
    );
    onUpdateTournament((prev) => {
      const nextPenalties = { ...(prev.pointPenalties ?? {}) };
      if (sanitized === 0) {
        delete nextPenalties[participantId];
      } else {
        nextPenalties[participantId] = sanitized;
      }
      return {
        ...prev,
        pointPenalties: nextPenalties,
        updatedAt: Date.now(),
      };
    });
  };

  if (tournament.participants.length < 3 || tournament.matches.length === 0) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-12 text-center space-y-2.5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Bagan Turnamen Belum Dibuat
        </h2>
        <p className="text-sm text-slate-500">
          Lengkapi minimal 3 peserta di tab Setup &amp; Peserta lalu lakukan undian Roulette.
        </p>
      </div>
    );
  }

  const singleMatches = tournament.matches.filter((m) => m.section === 'single');
  const thirdPlaceMatches = tournament.matches.filter(
    (m) => m.section === 'third_place'
  );
  const ubMatches = tournament.matches.filter((m) => m.section === 'upper');
  const lbMatches = tournament.matches.filter((m) => m.section === 'lower');
  const gfMatches = tournament.matches.filter((m) => m.section === 'grand_final');

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Podium Banner when Tournament Final / League completes */}
      {podium && podium.first && (
        <section
          aria-label="Podium Juara Turnamen"
          className="bg-gradient-to-br from-amber-50 via-white to-emerald-50 border border-amber-200 rounded-2xl shadow-sm p-4 sm:p-6"
        >
          <div className="flex items-center gap-3 mb-4 sm:mb-5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Podium Juara Resmi
              </h2>
              <p className="text-xs text-slate-600 truncate">
                Selamat kepada seluruh pemenang {tournament.name}!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white border border-amber-300 rounded-xl p-4 flex items-center gap-3.5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-white font-display font-extrabold flex items-center justify-center text-lg shrink-0 shadow-sm">
                1
              </div>
              <div className="min-w-0">
                <div className="text-xs text-amber-700 font-semibold">Juara 1</div>
                <div className="text-base font-bold text-slate-900 truncate">
                  {podium.first.name}
                </div>
              </div>
            </div>

            {podium.second && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-slate-400 text-white font-display font-extrabold flex items-center justify-center text-lg shrink-0">
                  2
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 font-semibold">Juara 2</div>
                  <div className="text-base font-bold text-slate-900 truncate">
                    {podium.second.name}
                  </div>
                </div>
              </div>
            )}

            {podium.third && (
              <div className="bg-white border border-orange-200 rounded-xl p-4 flex items-center gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-orange-400 text-white font-display font-extrabold flex items-center justify-center text-lg shrink-0">
                  3
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-orange-700 font-semibold">Juara 3</div>
                  <div className="text-base font-bold text-slate-900 truncate">
                    {podium.third.name}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Active Live Matches Strip */}
      {liveMatches.length > 0 && (
        <section className="bg-white border border-rose-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 sm:px-5 sm:py-3.5 bg-gradient-to-r from-rose-600 to-red-600 text-white flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold flex items-center gap-2">
              <Radio className="w-4 h-4 text-rose-100 shrink-0" />
              <span>Pertandingan Sedang Berlangsung ({liveMatches.length} LIVE)</span>
            </h3>
          </div>
          <div className="p-3.5 sm:p-5 bg-rose-50/35 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {liveMatches.map((m) => {
              const pA = m.participantAId
                ? participantMap.get(m.participantAId)?.name ?? 'Tim A'
                : 'Tim A';
              const pB = m.participantBId
                ? participantMap.get(m.participantBId)?.name ?? 'Tim B'
                : 'Tim B';
              const { primaryA, primaryB } = getDisplayScores(m, tournament.sport);
              return (
                <div
                  key={m.id}
                  className="bg-red-50/40 border border-red-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-[11px] text-red-600 font-bold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                      <span>
                        LIVE · {m.courtName} · {m.roundLabel}
                        {m.startedAt ? ` · Mulai ${formatTimeOnlyId(m.startedAt)}` : ''}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-2">
                      <span className="truncate">{pA}</span>
                      <span className="font-mono-tabular text-indigo-600 shrink-0">
                        {primaryA} - {primaryB}
                      </span>
                      <span className="truncate">{pB}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchBroadcast(m.id)}
                    aria-label={`Buka Broadcast TV untuk ${pA} vs ${pB}`}
                    className="p-2 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-600 cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Tv className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Hybrid View Switcher */}
      {tournament.format === 'hybrid' && (
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setHybridView('groups')}
            className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap text-center truncate ${
              hybridView === 'groups'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fase Grup &amp; Klasemen
          </button>
          <button
            type="button"
            onClick={() => setHybridView('knockout')}
            className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap text-center truncate ${
              hybridView === 'knockout'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Babak Knockout {tournament.knockoutGenerated ? '' : '(Belum Dibuat)'}
          </button>
        </div>
      )}

      {/* Format Rendering */}
      {tournament.format === 'round_robin' && (
        <StandingsSection
          tournament={tournament}
          onSelectMatch={onSelectMatch}
          onLaunchBroadcast={onLaunchBroadcast}
          onAdvanceToKnockout={handleAdvanceToKnockout}
          onUpdatePointPenalty={handleUpdatePointPenalty}
        />
      )}

      {tournament.format === 'hybrid' && hybridView === 'groups' && (
        <StandingsSection
          tournament={tournament}
          onSelectMatch={onSelectMatch}
          onLaunchBroadcast={onLaunchBroadcast}
          onAdvanceToKnockout={handleAdvanceToKnockout}
          onUpdatePointPenalty={handleUpdatePointPenalty}
        />
      )}

      {(tournament.format === 'single_elim' ||
        (tournament.format === 'hybrid' && hybridView === 'knockout')) && (
        <div className="space-y-6">
          {singleMatches.length === 0 ? (
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Babak Knockout belum dibuat dari hasil klasemen grup.
              </p>
              <button
                type="button"
                onClick={handleAdvanceToKnockout}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-sm font-semibold shadow-md shadow-emerald-500/20 cursor-pointer"
              >
                Lanjut ke Babak Knockout Sekarang
              </button>
            </div>
          ) : (
            <>
              <BracketTree
                title="Pohon Bracket Knockout"
                matches={singleMatches}
                participants={tournament.participants}
                sport={tournament.sport}
                onSelectMatch={onSelectMatch}
                onLaunchBroadcast={onLaunchBroadcast}
              />

              {thirdPlaceMatches.length > 0 && (
                <div className="bg-white border border-orange-200 rounded-2xl shadow-sm overflow-hidden">
                  <div className="px-4 py-3 sm:px-6 sm:py-4 bg-gradient-to-r from-orange-50 via-amber-50/70 to-white border-b border-orange-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Medal className="w-4 h-4 text-orange-600" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Perebutan Juara 3
                      </h3>
                    </div>
                    {tournament.sport.presetId === 'esports' && thirdPlaceMatches[0] && (
                      <span className="text-xs font-mono-tabular font-bold text-orange-700 bg-orange-100/80 px-2.5 py-0.5 rounded-md">
                        BO{getEffectiveBestOf(thirdPlaceMatches[0], tournament.sport)}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 sm:p-6">
                  {thirdPlaceMatches.map((m) => {
                    const pA = m.participantAId
                      ? participantMap.get(m.participantAId)?.name ?? 'TBA'
                      : 'Kalah Semifinal 1';
                    const pB = m.participantBId
                      ? participantMap.get(m.participantBId)?.name ?? 'TBA'
                      : 'Kalah Semifinal 2';
                    const canOpen = Boolean(m.participantAId && m.participantBId);
                    const { primaryA, primaryB } = getDisplayScores(
                      m,
                      tournament.sport
                    );

                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!canOpen}
                        onClick={() => canOpen && onSelectMatch(m.id)}
                        className={`w-full max-w-md text-left p-4 rounded-xl border flex items-center justify-between gap-4 transition-all ${
                          canOpen
                            ? 'bg-slate-50/70 border-slate-200 hover:border-indigo-400 hover:bg-white hover:shadow-sm cursor-pointer'
                            : 'bg-slate-50 border-slate-200/70 opacity-75 cursor-default'
                        }`}
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {pA}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {pB}
                          </div>
                          {(m.completedAt || m.scheduledAt) && (
                            <div className="text-[10px] font-mono-tabular text-slate-500 pt-0.5">
                              {m.completedAt
                                ? `Selesai ${formatShortDateTimeId(m.completedAt)}`
                                : `Jadwal ${formatShortDateTimeId(m.scheduledAt)}`}
                            </div>
                          )}
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-slate-900 shrink-0">
                          {primaryA} - {primaryB}
                        </div>
                      </button>
                    );
                  })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tournament.format === 'double_elim' && (
        <div className="space-y-6">
          <BracketTree
            title="Upper Bracket"
            matches={ubMatches}
            participants={tournament.participants}
            sport={tournament.sport}
            onSelectMatch={onSelectMatch}
            onLaunchBroadcast={onLaunchBroadcast}
          />
          <BracketTree
            title="Lower Bracket"
            matches={lbMatches}
            participants={tournament.participants}
            sport={tournament.sport}
            onSelectMatch={onSelectMatch}
            onLaunchBroadcast={onLaunchBroadcast}
          />
          {gfMatches.length > 0 && (
            <div className="bg-white border border-amber-300 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-100" />
                  <h3 className="text-base font-bold">Grand Final</h3>
                </div>
                {tournament.sport.presetId === 'esports' && gfMatches[0] && (
                  <span className="text-xs font-mono-tabular font-bold bg-white/20 px-2.5 py-0.5 rounded-md">
                    BO{getEffectiveBestOf(gfMatches[0], tournament.sport)}
                  </span>
                )}
              </div>
              <div className="p-6 bg-amber-50/35">
              {gfMatches.map((m) => {
                const pA = m.participantAId
                  ? participantMap.get(m.participantAId)?.name ?? 'Juara Upper'
                  : 'Juara Upper Bracket';
                const pB = m.participantBId
                  ? participantMap.get(m.participantBId)?.name ?? 'Juara Lower'
                  : 'Juara Lower Bracket';
                const canOpen = Boolean(m.participantAId && m.participantBId);
                const { primaryA, primaryB } = getDisplayScores(
                  m,
                  tournament.sport
                );

                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!canOpen}
                    onClick={() => canOpen && onSelectMatch(m.id)}
                    className={`w-full max-w-lg text-left p-4 rounded-xl border flex items-center justify-between gap-4 transition-all ${
                      canOpen
                        ? 'bg-amber-50/40 border-amber-300 hover:border-amber-400 hover:bg-amber-50/70 cursor-pointer'
                        : 'bg-slate-50 border-slate-200 opacity-75 cursor-default'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {pA}
                      </div>
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {pB}
                      </div>
                      {(m.completedAt || m.scheduledAt) && (
                        <div className="text-[11px] font-mono-tabular text-amber-800/80 pt-0.5">
                          {m.completedAt
                            ? `Selesai ${formatShortDateTimeId(m.completedAt)}`
                            : `Jadwal ${formatShortDateTimeId(m.scheduledAt)}`}
                        </div>
                      )}
                    </div>
                    <div className="font-mono-tabular text-xl font-extrabold text-amber-600 shrink-0">
                      {primaryA} - {primaryB}
                    </div>
                  </button>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
