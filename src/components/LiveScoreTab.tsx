import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LayoutGrid,
  Maximize2,
  Play,
  Radio,
} from 'lucide-react';
import { Match, Tournament } from '../types/tournament';
import { formatShortDateTimeId } from '../utils/datetime';
import { getDisplayScores } from '../utils/sports';
import { LiveScorePanel } from './LiveScorePanel';

interface LiveScoreTabProps {
  tournament: Tournament;
  activeMatchId: string | null;
  onSelectMatch: (matchId: string | null) => void;
  onUpdateMatch: (matchId: string, updater: (m: Match) => Match) => void;
  onMarkMatchesLive: (matchIds: string[]) => void;
  onCompleteMatch: (matchId: string) => void;
  onUnlockMatch: (matchId: string) => void;
  onLaunchBroadcast: (matchId: string) => void;
}

type MatchStatusFilter = 'active' | 'live' | 'completed';
type ViewMode = 'grid' | 'focus';

export const LiveScoreTab: React.FC<LiveScoreTabProps> = ({
  tournament,
  activeMatchId,
  onSelectMatch,
  onUpdateMatch,
  onMarkMatchesLive,
  onCompleteMatch,
  onUnlockMatch,
  onLaunchBroadcast,
}) => {
  const [statusFilter, setStatusFilter] = useState<MatchStatusFilter>('active');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [scopeFilter, setScopeFilter] = useState<string>('ALL');

  const participantMap = useMemo(
    () => new Map(tournament.participants.map((p) => [p.id, p])),
    [tournament.participants]
  );

  // All ready-to-play and live matches in stable match order so cards never jump while scoring
  const playableMatches = useMemo(
    () =>
      tournament.matches
        .filter(
          (m) =>
            !m.isByeMatch &&
            Boolean(m.participantAId && m.participantBId) &&
            m.status !== 'completed'
        )
        .sort((a, b) => a.round - b.round || a.matchNumber - b.matchNumber),
    [tournament.matches]
  );

  const liveMatches = useMemo(
    () => playableMatches.filter((m) => m.status === 'live'),
    [playableMatches]
  );

  const completedMatches = useMemo(
    () =>
      tournament.matches
        .filter((m) => m.status === 'completed' && !m.isByeMatch)
        .sort((a, b) => a.round - b.round || a.matchNumber - b.matchNumber),
    [tournament.matches]
  );

  const baseMatches = useMemo(() => {
    if (statusFilter === 'live') return liveMatches;
    if (statusFilter === 'completed') return completedMatches;
    return playableMatches;
  }, [statusFilter, playableMatches, liveMatches, completedMatches]);

  const scopeOptions = useMemo(() => {
    const labels = new Set<string>();
    baseMatches.forEach((m) => {
      labels.add(m.groupId ? `${m.groupId}` : m.roundLabel);
    });
    return Array.from(labels);
  }, [baseMatches]);

  const effectiveScope =
    scopeFilter !== 'ALL' && scopeOptions.includes(scopeFilter)
      ? scopeFilter
      : 'ALL';

  const visibleMatches = useMemo(() => {
    if (effectiveScope === 'ALL') return baseMatches;
    return baseMatches.filter(
      (m) => (m.groupId ? `${m.groupId}` : m.roundLabel) === effectiveScope
    );
  }, [baseMatches, effectiveScope]);

  const pendingVisibleIds = useMemo(
    () => visibleMatches.filter((m) => m.status === 'pending').map((m) => m.id),
    [visibleMatches]
  );

  const selectedFocusMatch = useMemo(() => {
    if (activeMatchId) {
      const found = tournament.matches.find((m) => m.id === activeMatchId);
      if (found && found.participantAId && found.participantBId && !found.isByeMatch) {
        return found;
      }
    }
    return liveMatches[0] ?? playableMatches[0] ?? completedMatches[0] ?? null;
  }, [activeMatchId, tournament.matches, liveMatches, playableMatches, completedMatches]);

  if (tournament.matches.length === 0) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-12 text-center space-y-2.5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Belum Ada Jadwal Pertandingan
        </h2>
        <p className="text-sm text-slate-500">
          Buat bagan pertandingan terlebih dahulu di tab Setup &amp; Peserta atau Undian Roulette.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Equal Parallel Multi-Court Header & Controls */}
      <section className="bg-white border border-indigo-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 sm:px-5 sm:py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-white">
              Live Score Paralel
            </h2>
            <p className="text-xs sm:text-sm text-indigo-200 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{playableMatches.length} Siap Tanding Bersamaan</span>
              <span aria-hidden="true" className="text-indigo-400">
                ·
              </span>
              <span className={liveMatches.length > 0 ? 'text-rose-300 font-bold' : ''}>
                {liveMatches.length} Sedang LIVE
              </span>
              <span aria-hidden="true" className="text-indigo-400">
                ·
              </span>
              <span>{completedMatches.length} Selesai</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {statusFilter === 'active' &&
              viewMode === 'grid' &&
              pendingVisibleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onMarkMatchesLive(pendingVisibleIds)}
                  className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-rose-500/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Tandai Semua LIVE ({pendingVisibleIds.length})</span>
                </button>
              )}

            <div
              role="group"
              aria-label="Mode tampilan Live Score"
              className="inline-flex items-center gap-1 bg-white/10 border border-white/15 p-1 rounded-xl"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid Paralel</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('focus')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'focus'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fokus 1 Layar</span>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'grid' && (
          <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 bg-indigo-50/50 border-t border-indigo-100 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div
              role="group"
              aria-label="Filter status pertandingan"
              className="inline-flex flex-wrap items-center gap-1 bg-white border border-slate-200/80 p-1 rounded-xl shadow-2xs w-full sm:w-auto"
            >
              {(
                [
                  { id: 'active', label: `Siap & Berlangsung (${playableMatches.length})` },
                  { id: 'live', label: `Sedang LIVE (${liveMatches.length})` },
                  { id: 'completed', label: `Selesai (${completedMatches.length})` },
                ] as { id: MatchStatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap text-center ${
                    statusFilter === tab.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {scopeOptions.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="live-scope-filter"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  Filter Babak/Grup:
                </label>
                <select
                  id="live-scope-filter"
                  value={effectiveScope}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                >
                  <option value="ALL">Semua ({baseMatches.length})</option>
                  {scopeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Equal Multi-Court Grid View */}
      {viewMode === 'grid' ? (
        visibleMatches.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-10 text-center space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              {statusFilter === 'live'
                ? 'Belum Ada Pertandingan Bertanda LIVE'
                : statusFilter === 'completed'
                  ? 'Belum Ada Pertandingan Selesai'
                  : 'Semua Pertandingan Siap Tanding Sudah Selesai'}
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {statusFilter === 'live'
                ? 'Buka filter Siap & Berlangsung lalu tambah skor langsung atau tekan Tandai LIVE pada beberapa pertandingan sekaligus.'
                : statusFilter === 'completed'
                  ? 'Pertandingan yang telah dikunci akan muncul di sini dan dapat dibuka kembali jika perlu koreksi skor.'
                  : 'Seluruh pertandingan yang tersedia sudah terkunci. Anda dapat meninjau atau mengedit hasil di tab Selesai.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {statusFilter !== 'active' && playableMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Lihat Siap &amp; Berlangsung ({playableMatches.length})
                </button>
              )}
              {statusFilter !== 'completed' && completedMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('completed')}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Lihat Hasil Selesai ({completedMatches.length})
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            {visibleMatches.map((m) => (
              <LiveScorePanel
                key={m.id}
                compact
                match={m}
                sport={tournament.sport}
                participantA={
                  m.participantAId ? participantMap.get(m.participantAId) ?? null : null
                }
                participantB={
                  m.participantBId ? participantMap.get(m.participantBId) ?? null : null
                }
                onUpdateMatch={onUpdateMatch}
                onCompleteMatch={onCompleteMatch}
                onUnlockMatch={(matchId) => {
                  onUnlockMatch(matchId);
                  if (statusFilter === 'completed') {
                    setStatusFilter('active');
                  }
                }}
                onLaunchBroadcast={onLaunchBroadcast}
                onFocusMatch={(matchId) => {
                  onSelectMatch(matchId);
                  setViewMode('focus');
                }}
              />
            ))}
          </div>
        )
      ) : (
        /* Single Focus Operator View */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7">
            {selectedFocusMatch ? (
              <LiveScorePanel
                match={selectedFocusMatch}
                sport={tournament.sport}
                participantA={
                  selectedFocusMatch.participantAId
                    ? participantMap.get(selectedFocusMatch.participantAId) ?? null
                    : null
                }
                participantB={
                  selectedFocusMatch.participantBId
                    ? participantMap.get(selectedFocusMatch.participantBId) ?? null
                    : null
                }
                onUpdateMatch={onUpdateMatch}
                onCompleteMatch={onCompleteMatch}
                onUnlockMatch={onUnlockMatch}
                onLaunchBroadcast={onLaunchBroadcast}
              />
            ) : (
              <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-8 text-center text-sm text-slate-500">
                Tidak ada pertandingan yang dapat dipilih saat ini.
              </div>
            )}
          </div>

          <div className="xl:col-span-5 bg-white border border-indigo-200/80 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-50 via-slate-50 to-white border-b border-indigo-100 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold tracking-tight text-slate-900">
                Daftar Pertandingan ({playableMatches.length} Siap)
              </h3>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 cursor-pointer whitespace-nowrap"
              >
                Kembali ke Grid Paralel
              </button>
            </div>
            <div className="p-5 space-y-4">

            {playableMatches.length === 0 ? (
              <p className="text-xs text-slate-500">
                Semua pertandingan siap tanding sudah selesai.
              </p>
            ) : (
              <div className="space-y-2.5 xl:max-h-[340px] xl:overflow-y-auto pr-1">
                {playableMatches.map((m) => {
                  const pA = m.participantAId
                    ? participantMap.get(m.participantAId)?.name ?? 'Tim A'
                    : 'TBA';
                  const pB = m.participantBId
                    ? participantMap.get(m.participantBId)?.name ?? 'Tim B'
                    : 'TBA';
                  const isSelected = selectedFocusMatch?.id === m.id;
                  const { primaryA, primaryB } = getDisplayScores(m, tournament.sport);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMatch(m.id)}
                      className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/70 border-indigo-400 shadow-2xs'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
                          <span>
                            Match #{m.matchNumber} · {m.roundLabel}
                            {m.groupId ? ` (${m.groupId})` : ''}
                            {(m.startedAt || m.scheduledAt) && (
                              <span className="font-mono-tabular text-slate-400">
                                {' '}
                                ·{' '}
                                {formatShortDateTimeId(m.startedAt ?? m.scheduledAt)}
                              </span>
                            )}
                          </span>
                          {m.status === 'live' && (
                            <span className="text-red-600 font-bold">· LIVE</span>
                          )}
                        </div>
                        <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                          {pA} vs {pB}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-tabular text-xs font-bold text-slate-700">
                          {primaryA}-{primaryB}
                        </span>
                        <Play className="w-4 h-4 text-indigo-600" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {completedMatches.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <h4 className="text-xs font-bold text-slate-500">
                  Riwayat Selesai ({completedMatches.length})
                </h4>
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {completedMatches.map((m) => {
                    const pA = m.participantAId
                      ? participantMap.get(m.participantAId)?.name ?? 'Tim A'
                      : 'Tim A';
                    const pB = m.participantBId
                      ? participantMap.get(m.participantBId)?.name ?? 'Tim B'
                      : 'Tim B';
                    const { primaryA, primaryB } = getDisplayScores(m, tournament.sport);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMatch(m.id)}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-slate-700 font-medium truncate">
                            {pA} vs {pB}
                          </div>
                          {(m.completedAt || m.scheduledAt) && (
                            <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                              {m.completedAt
                                ? `Selesai ${formatShortDateTimeId(m.completedAt)}`
                                : formatShortDateTimeId(m.scheduledAt)}
                            </div>
                          )}
                        </div>
                        <span className="font-mono-tabular font-bold text-emerald-700 shrink-0 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          {primaryA} - {primaryB}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
