import React, { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Tv } from 'lucide-react';
import { Match, Participant, SportConfig } from '../types/tournament';
import { getDisplayScores, getEffectiveBestOf } from '../utils/sports';

interface BracketTreeProps {
  title?: string;
  matches: Match[];
  participants: Participant[];
  sport: SportConfig;
  onSelectMatch: (matchId: string) => void;
  onLaunchBroadcast?: (matchId: string) => void;
}

const CARD_WIDTH = 252;
const CARD_HEIGHT = 100;
const COL_GAP = 56;
const BASE_V_GAP = 20;

interface PositionedMatch {
  match: Match;
  x: number;
  y: number;
  roundIdx: number;
}

export const BracketTree: React.FC<BracketTreeProps> = ({
  title,
  matches,
  participants,
  sport,
  onSelectMatch,
  onLaunchBroadcast,
}) => {
  const [zoom, setZoom] = useState(1);

  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );

  const { rounds, positioned, totalWidth, totalHeight, edges } = useMemo(() => {
    const byRound = new Map<number, Match[]>();
    for (const m of matches) {
      if (!byRound.has(m.round)) byRound.set(m.round, []);
      byRound.get(m.round)!.push(m);
    }
    const sortedRoundNums = Array.from(byRound.keys()).sort((a, b) => a - b);
    const roundCols = sortedRoundNums.map((r) =>
      byRound.get(r)!.sort((a, b) => a.matchNumber - b.matchNumber)
    );

    const posMap = new Map<string, PositionedMatch>();
    const posList: PositionedMatch[] = [];

    if (roundCols.length > 0) {
      const unitHeight = CARD_HEIGHT + BASE_V_GAP;
      const r1Count = roundCols[0].length;

      roundCols.forEach((col, rIdx) => {
        const x = rIdx * (CARD_WIDTH + COL_GAP);
        const prevCol = rIdx > 0 ? roundCols[rIdx - 1] : null;
        const sameCountAsPrev = prevCol && prevCol.length === col.length;

        col.forEach((m, mIdx) => {
          let y = mIdx * unitHeight;
          if (rIdx > 0 && prevCol) {
            if (sameCountAsPrev) {
              const prevPos = posMap.get(prevCol[mIdx].id);
              y = prevPos ? prevPos.y : mIdx * unitHeight;
            } else {
              const childA = posMap.get(prevCol[mIdx * 2]?.id ?? '');
              const childB = posMap.get(prevCol[mIdx * 2 + 1]?.id ?? '');
              if (childA && childB) {
                y = (childA.y + childB.y) / 2;
              } else if (childA) {
                y = childA.y;
              } else {
                const factor = Math.pow(2, rIdx);
                y = (mIdx * factor + (factor - 1) / 2) * unitHeight;
              }
            }
          }
          const pm: PositionedMatch = { match: m, x, y, roundIdx: rIdx };
          posMap.set(m.id, pm);
          posList.push(pm);
        });
      });

      const maxY = Math.max(
        r1Count * unitHeight,
        ...posList.map((p) => p.y + CARD_HEIGHT + BASE_V_GAP)
      );
      const totalW =
        roundCols.length * CARD_WIDTH + Math.max(0, roundCols.length - 1) * COL_GAP;

      const edgeList: { from: PositionedMatch; to: PositionedMatch }[] = [];
      for (const pm of posList) {
        if (pm.match.nextMatchId) {
          const target = posMap.get(pm.match.nextMatchId);
          if (target) {
            edgeList.push({ from: pm, to: target });
          }
        }
      }

      return {
        rounds: roundCols,
        positioned: posList,
        totalWidth: totalW,
        totalHeight: maxY,
        edges: edgeList,
      };
    }

    return {
      rounds: [],
      positioned: [],
      totalWidth: 600,
      totalHeight: 240,
      edges: [],
    };
  }, [matches]);

  const getSlotLabel = (
    participantId: string | null,
    isBye?: boolean
  ): { text: string; muted: boolean } => {
    if (isBye) return { text: 'BYE', muted: true };
    if (!participantId) return { text: 'Menunggu...', muted: true };
    const p = participantMap.get(participantId);
    return { text: p?.name ?? 'Peserta', muted: false };
  };

  if (matches.length === 0) {
    return null;
  }

  const isLowerBracket = Boolean(title && title.toLowerCase().includes('lower'));

  return (
    <div
      className={`bg-white border rounded-2xl shadow-sm overflow-hidden ${
        isLowerBracket ? 'border-amber-200/90' : 'border-indigo-200/80'
      }`}
    >
      <div
        className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-white ${
          isLowerBracket
            ? 'bg-gradient-to-r from-slate-800 via-amber-950 to-slate-900'
            : 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900'
        }`}
      >
        <div className="flex items-center gap-3">
          {title && (
            <h3 className="text-base font-bold tracking-tight text-white">
              {title}
            </h3>
          )}
          <span className="text-xs text-slate-300">
            Klik pertandingan untuk membuka panel skor
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            aria-label="Perkecil bagan"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono-tabular font-semibold text-slate-200 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.15).toFixed(2))))}
            aria-label="Perbesar bagan"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom bagan"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="overflow-auto p-6 bg-slate-100/70">
        <div
          style={{
            width: totalWidth * zoom,
            height: (totalHeight + 36) * zoom,
          }}
          className="relative"
        >
          <div
            style={{
              width: totalWidth,
              height: totalHeight + 36,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
            className="relative"
          >
            {/* Round Column Headers */}
            {rounds.map((col, idx) => (
              <div
                key={idx}
                style={{ left: idx * (CARD_WIDTH + COL_GAP), width: CARD_WIDTH }}
                className="absolute top-0 text-xs font-bold text-slate-500 tracking-wide truncate"
              >
                {col[0]?.roundLabel ?? `Babak ${idx + 1}`}
              </div>
            ))}

            {/* SVG Connectors */}
            <svg
              width={totalWidth}
              height={totalHeight}
              className="absolute left-0 top-[32px] pointer-events-none"
            >
              {edges.map(({ from, to }) => {
                const x1 = from.x + CARD_WIDTH;
                const y1 = from.y + CARD_HEIGHT / 2;
                const x2 = to.x;
                const y2 = to.y + CARD_HEIGHT / 2;
                const midX = (x1 + x2) / 2;
                const isDone = from.match.status === 'completed';
                return (
                  <path
                    key={`${from.match.id}-${to.match.id}`}
                    d={`M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`}
                    fill="none"
                    stroke={isDone ? '#10B981' : '#CBD5E1'}
                    strokeWidth={isDone ? 2.2 : 1.75}
                  />
                );
              })}
            </svg>

            {/* Match Nodes */}
            <div className="absolute left-0 top-[32px]">
              {positioned.map(({ match, x, y }) => {
                const slotA = getSlotLabel(match.participantAId, match.isByeA);
                const slotB = getSlotLabel(match.participantBId, match.isByeB);
                const canOpen =
                  Boolean(match.participantAId && match.participantBId) &&
                  !match.isByeMatch;
                const { primaryA, primaryB } = getDisplayScores(match, sport);

                const isLive = match.status === 'live';
                const isDone = match.status === 'completed';
                const aWon = isDone && match.winnerId === match.participantAId;
                const bWon = isDone && match.winnerId === match.participantBId;

                return (
                  <div
                    key={match.id}
                    style={{ left: x, top: y, width: CARD_WIDTH, height: CARD_HEIGHT }}
                    className={`absolute rounded-xl border transition-all flex flex-col justify-between overflow-hidden bg-white shadow-sm ${
                      isLive
                        ? 'border-red-400 ring-2 ring-red-500/15'
                        : isDone
                          ? 'border-emerald-200'
                          : canOpen
                            ? 'border-indigo-200 hover:border-indigo-400 hover:shadow-md'
                            : 'border-slate-200/80 opacity-85'
                    }`}
                  >
                    <div
                      className={`px-3 py-1.5 border-b flex items-center justify-between text-[11px] ${
                        isLive
                          ? 'bg-rose-50 border-rose-100'
                          : isDone
                            ? 'bg-emerald-50/80 border-emerald-100'
                            : canOpen
                              ? 'bg-indigo-50/75 border-indigo-100'
                              : 'bg-slate-50/90 border-slate-100'
                      }`}
                    >
                      <span className="text-slate-600 font-mono-tabular font-semibold">
                        Match #{match.matchNumber}
                        {sport.presetId === 'esports'
                          ? ` · BO${getEffectiveBestOf(match, sport)}`
                          : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isLive ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            LIVE
                          </span>
                        ) : match.isByeMatch ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-semibold">
                            Auto-BYE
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
                        {isLive && onLaunchBroadcast && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLaunchBroadcast(match.id);
                            }}
                            aria-label={`Buka Broadcast TV untuk Match ${match.matchNumber}`}
                            className="text-indigo-600 hover:text-indigo-500 cursor-pointer"
                          >
                            <Tv className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canOpen}
                      onClick={() => canOpen && onSelectMatch(match.id)}
                      aria-label={`Match ${match.matchNumber}: ${slotA.text} vs ${slotB.text}`}
                      className={`flex-1 flex flex-col justify-center divide-y divide-slate-100 text-left ${
                        canOpen ? 'cursor-pointer hover:bg-slate-50/60' : 'cursor-default'
                      }`}
                    >
                      <div
                        className={`px-3 py-1.5 flex items-center justify-between gap-2 ${
                          aWon ? 'bg-emerald-50/85' : ''
                        }`}
                      >
                        <span
                          className={`text-xs truncate ${
                            slotA.muted
                              ? 'text-slate-400 italic'
                              : aWon
                                ? 'text-emerald-700 font-bold'
                                : 'text-slate-800 font-semibold'
                          }`}
                        >
                          {slotA.text}
                        </span>
                        <span
                          className={`text-xs font-mono-tabular font-bold shrink-0 ${
                            aWon ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          {match.isByeMatch ? '-' : primaryA}
                        </span>
                      </div>

                      <div
                        className={`px-3 py-1.5 flex items-center justify-between gap-2 ${
                          bWon ? 'bg-emerald-50/85' : ''
                        }`}
                      >
                        <span
                          className={`text-xs truncate ${
                            slotB.muted
                              ? 'text-slate-400 italic'
                              : bWon
                                ? 'text-emerald-700 font-bold'
                                : 'text-slate-800 font-semibold'
                          }`}
                        >
                          {slotB.text}
                        </span>
                        <span
                          className={`text-xs font-mono-tabular font-bold shrink-0 ${
                            bWon ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          {match.isByeMatch ? '-' : primaryB}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
