import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Lock,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  Play,
  ArrowRight,
} from 'lucide-react';
import { DrawSlot, Participant, Tournament } from '../types/tournament';
import {
  buildDrawSlots,
  buildEmptyDrawSlots,
  generateTournamentMatches,
  hasTournamentStartedMatches,
  isTournamentSetupLocked,
} from '../utils/bracket';
import { soundEngine } from '../utils/sound';

interface RouletteTabProps {
  tournament: Tournament;
  onUpdateTournament: (updater: (prev: Tournament) => Tournament) => void;
  onGoToBracket: () => void;
}

const WHEEL_PALETTE: { fill: string; text: string }[] = [
  { fill: '#6366F1', text: '#FFFFFF' }, // Indigo
  { fill: '#10B981', text: '#FFFFFF' }, // Emerald
  { fill: '#F59E0B', text: '#0F172A' }, // Amber
  { fill: '#3B82F6', text: '#FFFFFF' }, // Blue
  { fill: '#EC4899', text: '#FFFFFF' }, // Pink
  { fill: '#14B8A6', text: '#FFFFFF' }, // Teal
  { fill: '#8B5CF6', text: '#FFFFFF' }, // Violet
  { fill: '#F97316', text: '#FFFFFF' }, // Orange
  { fill: '#06B6D4', text: '#0F172A' }, // Cyan
  { fill: '#84CC16', text: '#0F172A' }, // Lime
  { fill: '#EF4444', text: '#FFFFFF' }, // Coral Red
  { fill: '#0EA5E9', text: '#FFFFFF' }, // Sky
];

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rotation: number;
  vr: number;
  life: number;
}

export const RouletteTab: React.FC<RouletteTabProps> = ({
  tournament,
  onUpdateTournament,
  onGoToBracket,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const angleRef = useRef<number>(0);
  const confettiRef = useRef<ConfettiPiece[]>([]);

  const [isSpinning, setIsSpinning] = useState(false);
  const [spinningCandidate, setSpinningCandidate] = useState<string | null>(null);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [lastDrawn, setLastDrawn] = useState<{
    participant: Participant;
    slotLabel: string;
  } | null>(null);
  const [swapSelectedIdx, setSwapSelectedIdx] = useState<number | null>(null);

  const slots: DrawSlot[] = useMemo(() => {
    if (tournament.drawSlots.length === tournament.participants.length) {
      return tournament.drawSlots;
    }
    return buildEmptyDrawSlots(
      tournament.participants,
      tournament.format,
      tournament.groupCount
    );
  }, [tournament.drawSlots, tournament.participants, tournament.format, tournament.groupCount]);

  const hasStartedMatches = useMemo(
    () => hasTournamentStartedMatches(tournament.matches),
    [tournament.matches]
  );

  const isDrawFrozen = isTournamentSetupLocked(tournament);

  const assignedIds = useMemo(
    () => new Set(slots.map((s) => s.participantId).filter(Boolean) as string[]),
    [slots]
  );

  const unassignedParticipants = useMemo(
    () => tournament.participants.filter((p) => !assignedIds.has(p.id)),
    [tournament.participants, assignedIds]
  );

  const nextOpenSlotIndex = useMemo(
    () => slots.findIndex((s) => !s.participantId),
    [slots]
  );

  const allAssigned =
    tournament.participants.length >= 3 && unassignedParticipants.length === 0;

  const renderWheel = useCallback(
    (currentAngle: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const logicalSize = 420;
      if (canvas.width !== logicalSize * dpr) {
        canvas.width = logicalSize * dpr;
        canvas.height = logicalSize * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, logicalSize, logicalSize);

      const cx = logicalSize / 2;
      const cy = logicalSize / 2;
      const radius = logicalSize / 2 - 24;

      const items =
        unassignedParticipants.length > 0
          ? unassignedParticipants
          : tournament.participants;

      // Clean white/slate outer bezel
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 13, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      if (items.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#F1F5F9';
        ctx.fill();
        ctx.fillStyle = '#64748B';
        ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Tambahkan peserta di Setup', cx, cy);
        ctx.restore();
        return;
      }

      const sliceAngle = (Math.PI * 2) / items.length;

      items.forEach((item, idx) => {
        const startAngle = currentAngle + idx * sliceAngle;
        const endAngle = startAngle + sliceAngle;
        const palette = WHEEL_PALETTE[idx % WHEEL_PALETTE.length];

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = palette.fill;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Label along radial bisector
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = palette.text;
        const fontSize = items.length > 20 ? 10 : items.length > 12 ? 12 : 14;
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        const maxLen = items.length > 16 ? 12 : 16;
        const label =
          item.name.length > maxLen ? `${item.name.slice(0, maxLen - 1)}…` : item.name;
        ctx.fillText(label, radius - 16, 0);
        ctx.restore();
      });

      // Outer rim pegs
      for (let i = 0; i < items.length; i++) {
        const pegAngle = currentAngle + i * sliceAngle;
        const px = cx + Math.cos(pegAngle) * (radius + 5);
        const py = cy + Math.sin(pegAngle) * (radius + 5);
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#94A3B8';
        ctx.fill();
      }

      // Crisp Center Hub
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#4F46E5';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#4F46E5';
      ctx.fill();

      // Elegant Top Pointer Needle
      ctx.beginPath();
      ctx.moveTo(cx - 14, 3);
      ctx.lineTo(cx + 14, 3);
      ctx.lineTo(cx, 33);
      ctx.closePath();
      ctx.fillStyle = '#1E1B4B';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      // Render active confetti particles if any
      if (confettiRef.current.length > 0) {
        confettiRef.current.forEach((c) => {
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rotation);
          ctx.fillStyle = c.color;
          ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
          ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
          ctx.restore();
        });
      }

      ctx.restore();
    },
    [unassignedParticipants, tournament.participants]
  );

  useEffect(() => {
    renderWheel(angleRef.current);
  }, [renderWheel]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const spawnConfetti = useCallback(() => {
    const pieces: ConfettiPiece[] = [];
    for (let i = 0; i < 65; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 5.5;
      pieces.push({
        x: 210,
        y: 210,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        color: WHEEL_PALETTE[i % WHEEL_PALETTE.length].fill,
        size: 6 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        life: 1,
      });
    }
    confettiRef.current = pieces;

    const animateConfetti = () => {
      confettiRef.current = confettiRef.current
        .map((p) => ({
          ...p,
          x: p.x + p.vx,
          y: p.y + p.vy,
          vy: p.vy + 0.14,
          rotation: p.rotation + p.vr,
          life: p.life - 0.018,
        }))
        .filter((p) => p.life > 0);

      renderWheel(angleRef.current);
      if (confettiRef.current.length > 0) {
        animFrameRef.current = requestAnimationFrame(animateConfetti);
      }
    };
    animFrameRef.current = requestAnimationFrame(animateConfetti);
  }, [renderWheel]);

  const handleToggleMute = () => {
    soundEngine.muted = !muted;
    setMuted(soundEngine.muted);
  };

  const assignParticipantToSlot = useCallback(
    (participant: Participant, slotIdx: number) => {
      onUpdateTournament((prev) => {
        const baseSlots =
          prev.drawSlots.length === prev.participants.length
            ? [...prev.drawSlots]
            : buildEmptyDrawSlots(prev.participants, prev.format, prev.groupCount);
        const updatedSlots = baseSlots.map((s, idx) =>
          idx === slotIdx ? { ...s, participantId: participant.id } : s
        );
        const next: Tournament = {
          ...prev,
          drawSlots: updatedSlots,
          drawLocked: false,
          knockoutGenerated: false,
          updatedAt: Date.now(),
        };
        next.matches = updatedSlots.every((s) => s.participantId)
          ? generateTournamentMatches(next)
          : [];
        return next;
      });
    },
    [onUpdateTournament]
  );

  const handleSpinOne = () => {
    if (
      isSpinning ||
      isDrawFrozen ||
      unassignedParticipants.length === 0 ||
      nextOpenSlotIndex === -1
    ) {
      return;
    }

    const items = [...unassignedParticipants];
    const targetSlotIdx = nextOpenSlotIndex;
    const targetSlotLabel = slots[targetSlotIdx]?.label ?? `Slot #${targetSlotIdx + 1}`;
    const sliceAngle = (Math.PI * 2) / items.length;

    const startAngle = angleRef.current;
    const extraSpins = (10 + Math.floor(Math.random() * 5)) * Math.PI * 2;
    const randomOffset = Math.random() * Math.PI * 2;
    const totalDelta = extraSpins + randomOffset;
    const duration = 7400;
    const startTime = performance.now();

    let lastSector =
      Math.floor(
        (((-Math.PI / 2 - startAngle) % (Math.PI * 2)) + Math.PI * 2) / sliceAngle
      ) % items.length;

    setIsSpinning(true);
    setSpinningCandidate(items[lastSector]?.name ?? items[0]?.name ?? null);
    setLastDrawn(null);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 5);
      const currentAngle = startAngle + totalDelta * eased;
      angleRef.current = currentAngle;

      const normalizedPointer =
        ((-Math.PI / 2 - currentAngle) % (Math.PI * 2) + Math.PI * 2) %
        (Math.PI * 2);
      const currentSector = Math.floor(normalizedPointer / sliceAngle) % items.length;
      if (currentSector !== lastSector) {
        lastSector = currentSector;
        soundEngine.playTick(1 - t);
        setSpinningCandidate(items[currentSector]?.name ?? null);
      }

      renderWheel(currentAngle);

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        setIsSpinning(false);
        setSpinningCandidate(null);
        const winner = items[currentSector] ?? items[0];
        soundEngine.playWinFanfare();
        assignParticipantToSlot(winner, targetSlotIdx);
        setLastDrawn({ participant: winner, slotLabel: targetSlotLabel });
        spawnConfetti();
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const handleAutoDrawAll = () => {
    if (isSpinning || isDrawFrozen || unassignedParticipants.length === 0) return;
    const shuffled = [...unassignedParticipants];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    onUpdateTournament((prev) => {
      const baseSlots =
        prev.drawSlots.length === prev.participants.length
          ? [...prev.drawSlots]
          : buildEmptyDrawSlots(prev.participants, prev.format, prev.groupCount);
      let cursor = 0;
      const filled = baseSlots.map((s) => {
        if (s.participantId) return s;
        const p = shuffled[cursor++];
        return { ...s, participantId: p ? p.id : null };
      });
      const next: Tournament = {
        ...prev,
        drawSlots: filled,
        drawLocked: false,
        knockoutGenerated: false,
        updatedAt: Date.now(),
      };
      next.matches = generateTournamentMatches(next);
      return next;
    });
    soundEngine.playWinFanfare();
    spawnConfetti();
    setLastDrawn(null);
  };

  const handleResetDraw = () => {
    if (isSpinning || isDrawFrozen) return;
    onUpdateTournament((prev) => {
      const emptySlots = buildEmptyDrawSlots(
        prev.participants,
        prev.format,
        prev.groupCount
      );
      return {
        ...prev,
        drawSlots: emptySlots,
        drawLocked: false,
        knockoutGenerated: false,
        matches: [],
        updatedAt: Date.now(),
      };
    });
    setLastDrawn(null);
    setSwapSelectedIdx(null);
  };

  const handleSlotClickForSwap = (slotIdx: number) => {
    if (isDrawFrozen || isSpinning) return;
    if (swapSelectedIdx === null) {
      setSwapSelectedIdx(slotIdx);
      return;
    }
    if (swapSelectedIdx === slotIdx) {
      setSwapSelectedIdx(null);
      return;
    }

    onUpdateTournament((prev) => {
      const updatedSlots = slots.map((s) => ({ ...s }));
      const tempId = updatedSlots[swapSelectedIdx].participantId;
      updatedSlots[swapSelectedIdx].participantId = updatedSlots[slotIdx].participantId;
      updatedSlots[slotIdx].participantId = tempId;
      const next: Tournament = {
        ...prev,
        drawSlots: updatedSlots,
        updatedAt: Date.now(),
      };
      if (updatedSlots.every((s) => s.participantId)) {
        next.matches = generateTournamentMatches(next);
      }
      return next;
    });
    setSwapSelectedIdx(null);
  };

  const handleLockAndProceed = () => {
    if (hasStartedMatches) {
      onGoToBracket();
      return;
    }
    onUpdateTournament((prev) => {
      const baseSlots =
        slots.every((s) => s.participantId)
          ? slots
          : buildDrawSlots(prev.participants, prev.format, prev.groupCount);
      const next: Tournament = {
        ...prev,
        drawSlots: baseSlots,
        drawLocked: true,
        updatedAt: Date.now(),
      };
      next.matches = generateTournamentMatches(next);
      return next;
    });
    onGoToBracket();
  };

  const participantMap = useMemo(
    () => new Map(tournament.participants.map((p) => [p.id, p])),
    [tournament.participants]
  );

  if (tournament.participants.length < 3) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm p-12 text-center space-y-2.5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Undian Roulette Belum Siap
        </h2>
        <p className="text-sm text-slate-500">
          Daftarkan minimal 3 peserta pada tab Setup &amp; Peserta untuk memulai undian.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-start">
      {/* Left Column: Interactive Wheel */}
      <section className="xl:col-span-5 bg-white border border-indigo-200/80 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div className="w-full px-4 py-3 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-indigo-900 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-white">
              Roda Undian Roulette
            </h2>
            <p className="text-xs text-indigo-200 mt-0.5">
              Tersisa {unassignedParticipants.length} dari {tournament.participants.length}{' '}
              {tournament.sport.participantTerm.toLowerCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Aktifkan suara undian' : 'Bisukan suara undian'}
            className="p-2 sm:p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-4 sm:p-6 bg-gradient-to-b from-indigo-50/55 via-white to-slate-50/40 flex flex-col items-center space-y-4 sm:space-y-5">
        <div className="relative flex items-center justify-center w-full max-w-[300px] sm:max-w-[420px] aspect-square">
          <canvas
            ref={canvasRef}
            data-testid="roulette-canvas"
            className="w-full h-full max-w-[300px] sm:max-w-[420px] max-h-[300px] sm:max-h-[420px] drop-shadow-sm"
          />
        </div>

        {isSpinning && (
          <div className="w-full px-4 py-3 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
            <div className="text-xs text-indigo-600 font-semibold">
              Mengundi {slots[nextOpenSlotIndex]?.label ?? 'Slot Undian'}...
            </div>
            <div className="text-base font-bold text-slate-900 mt-0.5 truncate">
              {spinningCandidate ?? 'Memutar roda...'}
            </div>
          </div>
        )}

        {lastDrawn && (
          <div className="w-full px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
            <div className="text-xs text-emerald-700 font-semibold">
              Terpilih untuk {lastDrawn.slotLabel}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {lastDrawn.participant.name}
            </div>
          </div>
        )}

        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isSpinning || isDrawFrozen || allAssigned}
            onClick={handleSpinOne}
            className="px-4 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20 transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>{isSpinning ? 'Memutar Roda...' : 'Putar Satu per Satu'}</span>
          </button>

          <button
            type="button"
            disabled={isSpinning || isDrawFrozen || allAssigned}
            onClick={handleAutoDrawAll}
            className="px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-4 h-4" />
            <span>Acak Cepat (Auto-Draw)</span>
          </button>
        </div>

        <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={isSpinning || isDrawFrozen || unassignedParticipants.length === tournament.participants.length}
            onClick={handleResetDraw}
            title={
              hasStartedMatches
                ? 'Pertandingan sudah dimulai, slot undian tidak dapat direset'
                : tournament.drawLocked
                  ? 'Buka kunci undian terlebih dahulu untuk mereset slot'
                  : 'Kosongkan semua slot undian'
            }
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-600 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Semua Slot</span>
          </button>

          <span className="text-xs font-medium text-slate-500">
            {hasStartedMatches
              ? 'Pertandingan sudah dimulai · Tidak bisa reset/undian ulang'
              : tournament.drawLocked
                ? 'Undian Terkunci'
                : 'Klik 2 slot untuk Manual Swap'}
          </span>
        </div>
        </div>
      </section>

      {/* Right Column: Slot Assignment & Manual Swap Board */}
      <section className="xl:col-span-7 bg-white border border-emerald-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border-b border-emerald-100 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Papan Slot &amp; Manual Swap
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {hasStartedMatches
                ? 'Undian terkunci permanen karena pertandingan sudah berjalan.'
                : tournament.drawLocked
                  ? 'Undian terkunci. Buka kunci jika ingin menukar slot atau mereset ulang sebelum pertandingan dimulai.'
                  : swapSelectedIdx !== null
                    ? `Pilih slot kedua untuk ditukar dengan ${slots[swapSelectedIdx]?.label}`
                    : 'Klik dua slot mana saja jika panitia ingin menukar posisi secara manual.'}
            </p>
          </div>
          {hasStartedMatches ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5" />
              <span>Terkunci · Match Dimulai</span>
            </span>
          ) : tournament.drawLocked ? (
            <button
              type="button"
              onClick={() =>
                onUpdateTournament((prev) => ({
                  ...prev,
                  drawLocked: false,
                  updatedAt: Date.now(),
                }))
              }
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              Buka Kunci Swap
            </button>
          ) : null}
        </div>

        <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {slots.map((slot) => {
            const occupant = slot.participantId
              ? participantMap.get(slot.participantId)
              : null;
            const isSelected = swapSelectedIdx === slot.index;
            const isNextTarget = slot.index === nextOpenSlotIndex;

            return (
              <button
                key={slot.index}
                type="button"
                disabled={isDrawFrozen || isSpinning}
                onClick={() => handleSlotClickForSwap(slot.index)}
                className={`text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-sm'
                    : isNextTarget
                      ? 'bg-indigo-50/85 border-indigo-300 text-slate-900 shadow-2xs'
                      : occupant
                        ? 'bg-emerald-50/45 border-emerald-200/80 text-slate-900 hover:bg-emerald-50/80 hover:border-emerald-300'
                        : 'bg-slate-50/80 border-slate-200 text-slate-800 hover:bg-white hover:border-slate-300'
                } ${isDrawFrozen ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 font-semibold">
                    {slot.label}
                  </div>
                  <div className="text-sm font-bold mt-0.5 truncate">
                    {occupant ? (
                      occupant.name
                    ) : (
                      <span className="text-slate-400 italic font-medium">
                        {isNextTarget ? 'Target putaran berikutnya...' : 'Slot kosong'}
                      </span>
                    )}
                  </div>
                </div>
                <ArrowLeftRight
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-amber-600' : 'text-slate-400'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {allAssigned ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-emerald-700 font-semibold">
                  Seluruh slot undian sudah terisi penuh.
                </span>
              </>
            ) : (
              <span>
                Putar roda atau gunakan Acak Cepat untuk mengisi {unassignedParticipants.length} slot tersisa.
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!allAssigned || isSpinning}
            onClick={handleLockAndProceed}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4" />
            <span>
              {hasStartedMatches || tournament.drawLocked
                ? 'Lihat Bracket & Skor'
                : 'Kunci Undian & Lihat Bracket'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        </div>
      </section>
    </div>
  );
};
