import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Minus, Plus, ShieldAlert, Tv } from 'lucide-react';
import { Tournament } from '../types/tournament';
import { computeStandings } from '../utils/bracket';
import { formatShortDateTimeId } from '../utils/datetime';
import { getDisplayScores } from '../utils/sports';

interface StandingsSectionProps {
  tournament: Tournament;
  onSelectMatch: (matchId: string) => void;
  onLaunchBroadcast: (matchId: string) => void;
  onAdvanceToKnockout: () => void;
  onUpdatePointPenalty: (participantId: string, penaltyPoints: number) => void;
}

export const StandingsSection: React.FC<StandingsSectionProps> = ({
  tournament,
  onSelectMatch,
  onLaunchBroadcast,
  onAdvanceToKnockout,
  onUpdatePointPenalty,
}) => {
  const groupMatches = useMemo(
    () => tournament.matches.filter((m) => m.section === 'group'),
    [tournament.matches]
  );

  const groupNames = useMemo(() => {
    const set = new Set<string>();
    groupMatches.forEach((m) => {
      if (m.groupId) set.add(m.groupId);
    });
    return Array.from(set).sort();
  }, [groupMatches]);

  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [editingPenalties, setEditingPenalties] = useState(false);

  const participantMap = useMemo(
    () => new Map(tournament.participants.map((p) => [p.id, p])),
    [tournament.participants]
  );

  const visibleGroups =
    selectedGroup === 'ALL'
      ? groupNames
      : groupNames.filter((g) => g === selectedGroup);

  const allGroupMatchesCompleted =
    groupMatches.length > 0 &&
    groupMatches.every((m) => m.status === 'completed');

  const completedCount = groupMatches.filter((m) => m.status === 'completed').length;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Group Filter & Hybrid Advance Action */}
      <div className="bg-gradient-to-r from-indigo-50/90 via-white to-emerald-50/70 border border-indigo-200/70 rounded-2xl shadow-sm p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              selectedGroup === 'ALL'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua Grup ({groupNames.length})
          </button>
          {groupNames.map((gName) => (
            <button
              key={gName}
              type="button"
              onClick={() => setSelectedGroup(gName)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                selectedGroup === gName
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {gName}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs font-semibold text-slate-500 font-mono-tabular">
            {completedCount}/{groupMatches.length} Laga Selesai
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingPenalties((prev) => !prev)}
              className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                editingPenalties
                  ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{editingPenalties ? 'Selesai Atur Sanksi' : 'Atur Sanksi Poin'}</span>
            </button>

            {tournament.format === 'hybrid' && (
              <button
                type="button"
                onClick={onAdvanceToKnockout}
                className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white flex items-center gap-1.5 sm:gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {allGroupMatchesCompleted ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : null}
                <span>
                  {tournament.knockoutGenerated
                    ? 'Perbarui Knockout'
                    : 'Lanjut Knockout'}
                </span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Group Cards */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6">
        {visibleGroups.map((gName) => {
          const gParticipants =
            tournament.format === 'hybrid'
              ? tournament.participants.filter((p) =>
                  tournament.drawSlots.some(
                    (s) => s.groupId === gName && s.participantId === p.id
                  )
                )
              : tournament.participants;

          const standings = computeStandings(
            gParticipants,
            tournament.matches,
            tournament.sport,
            gName,
            tournament.pointPenalties
          );
          const showPenaltyCol =
            editingPenalties || standings.some((row) => row.penaltyPoints > 0);
          const gMatches = groupMatches
            .filter((m) => m.groupId === gName)
            .sort((a, b) => a.round - b.round || a.matchNumber - b.matchNumber);

          return (
            <section
              key={gName}
              className="bg-white border border-indigo-200/70 rounded-2xl shadow-sm overflow-hidden"
            >
              <div className="px-4 py-3 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between gap-3">
                <h3 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  {gName}
                </h3>
                {tournament.format === 'hybrid' && (
                  <span className="px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 whitespace-nowrap">
                    Top {tournament.advancePerGroup} Lolos
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                {/* Standings Table */}
                <div className="lg:col-span-7 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] sm:text-xs text-slate-500">
                        <th className="py-2.5 sm:py-3 pl-2.5 sm:pl-6 pr-1 sm:pr-2 font-semibold w-7 sm:w-10">#</th>
                        <th className="py-2.5 sm:py-3 px-1 sm:px-2 font-semibold">
                          {tournament.sport.participantTerm}
                        </th>
                        <th className="py-3 px-1 sm:px-2 font-semibold text-right font-mono-tabular">
                          Main
                        </th>
                        <th className="py-3 px-1 sm:px-2 font-semibold text-right font-mono-tabular">
                          M
                        </th>
                        <th className="py-3 px-1 sm:px-2 font-semibold text-right font-mono-tabular">
                          S
                        </th>
                        <th className="py-3 px-1 sm:px-2 font-semibold text-right font-mono-tabular">
                          K
                        </th>
                        <th className="py-3 px-1 sm:px-2 font-semibold text-right font-mono-tabular">
                          <span className="sm:hidden">+/-</span>
                          <span className="hidden sm:inline">Selisih</span>
                        </th>
                        {showPenaltyCol && (
                          <th className="py-3 px-1.5 sm:px-2 font-semibold text-right font-mono-tabular text-rose-600">
                            Sanksi
                          </th>
                        )}
                        <th className="py-3 pl-1 sm:pl-2 pr-3 sm:pr-6 font-bold text-right font-mono-tabular text-slate-800">
                          Poin
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {standings.map((row, idx) => {
                        const qualifies =
                          tournament.format === 'hybrid' &&
                          idx < tournament.advancePerGroup;
                        return (
                          <tr
                            key={row.participantId}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="py-2.5 sm:py-3 pl-2.5 sm:pl-6 pr-1 sm:pr-2 font-mono-tabular text-xs">
                              <span
                                className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full font-bold ${
                                  qualifies
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {idx + 1}
                              </span>
                            </td>
                            <td className="py-2.5 sm:py-3 px-1 sm:px-2 font-semibold text-slate-900 truncate max-w-[92px] sm:max-w-[180px]">
                              {row.participantName}
                            </td>
                            <td className="py-3 px-1 sm:px-2 text-right font-mono-tabular text-slate-600">
                              {row.played}
                            </td>
                            <td className="py-3 px-1 sm:px-2 text-right font-mono-tabular font-semibold text-emerald-600">
                              {row.won}
                            </td>
                            <td className="py-3 px-1 sm:px-2 text-right font-mono-tabular text-slate-500">
                              {row.drawn}
                            </td>
                            <td className="py-3 px-1 sm:px-2 text-right font-mono-tabular text-rose-600">
                              {row.lost}
                            </td>
                            <td className="py-3 px-1 sm:px-2 text-right font-mono-tabular text-slate-600">
                              {row.diff > 0 ? `+${row.diff}` : row.diff}
                            </td>
                            {showPenaltyCol && (
                              <td className="py-2 px-1.5 sm:px-2 text-right font-mono-tabular">
                                {editingPenalties ? (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdatePointPenalty(
                                          row.participantId,
                                          Math.max(0, row.penaltyPoints - 1)
                                        )
                                      }
                                      disabled={row.penaltyPoints <= 0}
                                      aria-label={`Kurangi sanksi ${row.participantName}`}
                                      className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      value={row.penaltyPoints}
                                      onChange={(e) =>
                                        onUpdatePointPenalty(
                                          row.participantId,
                                          Number(e.target.value)
                                        )
                                      }
                                      aria-label={`Sanksi poin ${row.participantName}`}
                                      className="w-11 h-6 rounded-lg bg-rose-50/70 border border-rose-200 text-center text-xs font-bold text-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdatePointPenalty(
                                          row.participantId,
                                          row.penaltyPoints + 1
                                        )
                                      }
                                      aria-label={`Tambah sanksi ${row.participantName}`}
                                      className="w-6 h-6 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 flex items-center justify-center cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : row.penaltyPoints > 0 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                                    -{row.penaltyPoints}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                            )}
                            <td className="py-3 pl-1 sm:pl-2 pr-3 sm:pr-6 text-right font-mono-tabular font-extrabold text-indigo-600">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="px-4 sm:px-6 py-3 border-t border-slate-100 text-[11px] font-medium text-slate-400">
                    Menang = 3 poin · Seri = 1 poin · Kalah = 0 poin · Sanksi mengurangi total poin
                  </div>
                </div>

                {/* Schedule / Matches */}
                <div className="lg:col-span-5 p-3.5 sm:p-4 space-y-2.5 lg:max-h-[420px] lg:overflow-y-auto bg-indigo-50/45">
                  <div className="text-xs font-bold text-indigo-900 px-1 mb-1">
                    Jadwal &amp; Hasil Pertandingan
                  </div>
                  {gMatches.map((m) => {
                    const pA = m.participantAId
                      ? participantMap.get(m.participantAId)?.name ?? 'Tim A'
                      : 'TBA';
                    const pB = m.participantBId
                      ? participantMap.get(m.participantBId)?.name ?? 'Tim B'
                      : 'TBA';
                    const { primaryA, primaryB } = getDisplayScores(
                      m,
                      tournament.sport
                    );
                    const isLive = m.status === 'live';
                    const isDone = m.status === 'completed';

                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border transition-all bg-white shadow-2xs ${
                          isLive
                            ? 'border-red-400 ring-2 ring-red-500/15'
                            : 'border-slate-200/90 hover:border-indigo-300'
                        }`}
                      >
                        <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500 font-medium truncate">
                            {m.roundLabel} · Match #{m.matchNumber}
                            {(m.completedAt || m.startedAt || m.scheduledAt) && (
                              <span className="font-mono-tabular text-slate-400">
                                {' '}
                                ·{' '}
                                {m.completedAt
                                  ? formatShortDateTimeId(m.completedAt)
                                  : m.startedAt
                                    ? formatShortDateTimeId(m.startedAt)
                                    : formatShortDateTimeId(m.scheduledAt)}
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            {isLive ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                LIVE
                              </span>
                            ) : isDone ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                                Selesai
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                                Menunggu
                              </span>
                            )}
                            {isLive && (
                              <button
                                type="button"
                                onClick={() => onLaunchBroadcast(m.id)}
                                aria-label={`Buka Broadcast TV untuk Match ${m.matchNumber}`}
                                className="text-indigo-600 hover:text-indigo-500 cursor-pointer"
                              >
                                <Tv className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectMatch(m.id)}
                          aria-label={`Skor Match ${m.matchNumber}: ${pA} vs ${pB}`}
                          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50/70 rounded-b-xl"
                        >
                          <span
                            className={`flex-1 text-right truncate ${
                              m.winnerId === m.participantAId
                                ? 'text-emerald-700 font-bold'
                                : 'text-slate-800 font-semibold'
                            }`}
                          >
                            {pA}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 font-mono-tabular font-bold text-slate-900 shrink-0">
                            {primaryA} - {primaryB}
                          </span>
                          <span
                            className={`flex-1 text-left truncate ${
                              m.winnerId === m.participantBId
                                ? 'text-emerald-700 font-bold'
                                : 'text-slate-800 font-semibold'
                            }`}
                          >
                            {pB}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
