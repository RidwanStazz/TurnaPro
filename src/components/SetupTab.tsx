import React, { useState } from 'react';
import {
  ClipboardPaste,
  Gamepad2,
  ListPlus,
  Plus,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Users,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  CalendarClock,
  Clock,
  Lock,
} from 'lucide-react';
import {
  Participant,
  SportPresetId,
  Tournament,
  TournamentFormat,
} from '../types/tournament';
import { getPresetConfig, getSportRuleSummary, SPORT_PRESETS } from '../utils/sports';
import {
  buildDrawSlots,
  buildEmptyDrawSlots,
  generateTournamentMatches,
  hasTournamentStartedMatches,
  isTournamentSetupLocked,
  nextPowerOfTwo,
} from '../utils/bracket';
import {
  buildOffsetDateTimeLocal,
  formatDateTimeId,
  toDateTimeLocalValue,
} from '../utils/datetime';
import { createId } from '../utils/storage';

interface SetupTabProps {
  tournament: Tournament;
  onUpdateTournament: (updater: (prev: Tournament) => Tournament) => void;
  onGoToRoulette: () => void;
  onGoToBracket: () => void;
}

const PRESET_ICONS: Record<SportPresetId, React.ReactNode> = {
  esports: <Gamepad2 className="w-5 h-5" />,
  badminton: <Trophy className="w-5 h-5" />,
  futsal: <Shield className="w-5 h-5" />,
  billiard: <Target className="w-5 h-5" />,
  custom: <SlidersHorizontal className="w-5 h-5" />,
};

const PRESET_STYLES: Record<
  SportPresetId,
  {
    iconBox: string;
    activeCard: string;
    checkColor: string;
  }
> = {
  esports: {
    iconBox: 'bg-purple-100 text-purple-600',
    activeCard: 'border-purple-500 bg-purple-50/45 shadow-md shadow-purple-500/10',
    checkColor: 'text-purple-600',
  },
  badminton: {
    iconBox: 'bg-emerald-100 text-emerald-600',
    activeCard: 'border-emerald-500 bg-emerald-50/45 shadow-md shadow-emerald-500/10',
    checkColor: 'text-emerald-600',
  },
  futsal: {
    iconBox: 'bg-blue-100 text-blue-600',
    activeCard: 'border-blue-500 bg-blue-50/45 shadow-md shadow-blue-500/10',
    checkColor: 'text-blue-600',
  },
  billiard: {
    iconBox: 'bg-amber-100 text-amber-600',
    activeCard: 'border-amber-500 bg-amber-50/45 shadow-md shadow-amber-500/10',
    checkColor: 'text-amber-600',
  },
  custom: {
    iconBox: 'bg-rose-100 text-rose-600',
    activeCard: 'border-rose-500 bg-rose-50/45 shadow-md shadow-rose-500/10',
    checkColor: 'text-rose-600',
  },
};

const FORMAT_OPTIONS: {
  id: TournamentFormat;
  title: string;
  desc: string;
}[] = [
  {
    id: 'single_elim',
    title: 'Langsung Knockout',
    desc: 'Sistem gugur langsung dengan Auto-BYE seimbang otomatis.',
  },
  {
    id: 'double_elim',
    title: 'Double Elimination',
    desc: 'Upper Bracket, Lower Bracket, hingga Grand Final.',
  },
  {
    id: 'round_robin',
    title: 'Sistem Liga (Round-Robin)',
    desc: 'Semua peserta bertemu lengkap dengan tabel klasemen.',
  },
  {
    id: 'hybrid',
    title: 'Hybrid (Grup -> Knockout)',
    desc: 'Fase grup terlebih dahulu lalu tim teratas lolos ke gugur.',
  },
];

const SAMPLE_NAMES = [
  'Garuda Muda',
  'Nusantara FC',
  'Rajawali United',
  'Bintang Timur',
  'Elang Jaya',
  'Satria Barat',
  'Phoenix Squad',
  'Macan Kemayoran',
  'Siliwangi Pro',
  'Khatulistiwa',
  'Samudra Aces',
  'Pandawa Lima',
];

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-slate-50 transition-all text-sm';

export const SetupTab: React.FC<SetupTabProps> = ({
  tournament,
  onUpdateTournament,
  onGoToRoulette,
  onGoToBracket,
}) => {
  const [singleName, setSingleName] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasStartedMatches = hasTournamentStartedMatches(tournament.matches);
  const isSetupLocked = isTournamentSetupLocked(tournament);
  const participantCount = tournament.participants.length;
  const bracketSize = nextPowerOfTwo(Math.max(participantCount, 2));
  const byeCount =
    tournament.format === 'single_elim' || tournament.format === 'double_elim'
      ? Math.max(0, bracketSize - participantCount)
      : 0;

  const rebuildFromParticipants = (
    prev: Tournament,
    nextParticipants: Participant[],
    nextFormat = prev.format,
    nextGroupCount = prev.groupCount,
    nextIncludeThird = prev.includeThirdPlace
  ): Tournament => {
    const drawSlots = buildEmptyDrawSlots(nextParticipants, nextFormat, nextGroupCount);
    const updated: Tournament = {
      ...prev,
      updatedAt: Date.now(),
      format: nextFormat,
      groupCount: nextGroupCount,
      includeThirdPlace: nextIncludeThird,
      participants: nextParticipants,
      drawSlots,
      drawLocked: false,
      knockoutGenerated: false,
      matches: [],
    };
    return updated;
  };

  const handleSelectPreset = (presetId: SportPresetId) => {
    if (isSetupLocked) return;
    const newSport = getPresetConfig(presetId);
    onUpdateTournament((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      sport: newSport,
    }));
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSetupLocked) return;
    const trimmed = singleName.trim();
    if (!trimmed) {
      setErrorMsg('Masukkan nama peserta terlebih dahulu.');
      return;
    }
    if (participantCount >= 64) {
      setErrorMsg('Maksimal 64 peserta per turnamen.');
      return;
    }
    if (
      tournament.participants.some(
        (p) => p.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setErrorMsg(`Peserta "${trimmed}" sudah ada di daftar.`);
      return;
    }
    setErrorMsg(null);
    const nextList: Participant[] = [
      ...tournament.participants,
      {
        id: createId('p'),
        name: trimmed,
        seed: tournament.participants.length + 1,
      },
    ];
    onUpdateTournament((prev) => rebuildFromParticipants(prev, nextList));
    setSingleName('');
  };

  const handleBulkAdd = () => {
    if (isSetupLocked) return;
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      setErrorMsg('Tempel minimal satu nama peserta (dipisahkan baris baru).');
      return;
    }
    setErrorMsg(null);
    const existingLower = new Set(
      tournament.participants.map((p) => p.name.toLowerCase())
    );
    const additions: Participant[] = [];
    for (const line of lines) {
      if (tournament.participants.length + additions.length >= 64) break;
      if (existingLower.has(line.toLowerCase())) continue;
      existingLower.add(line.toLowerCase());
      additions.push({
        id: createId('p'),
        name: line,
        seed: tournament.participants.length + additions.length + 1,
      });
    }
    if (additions.length === 0) {
      setErrorMsg('Semua nama yang ditempel sudah terdaftar atau melebihi batas 64.');
      return;
    }
    const nextList = [...tournament.participants, ...additions];
    onUpdateTournament((prev) => rebuildFromParticipants(prev, nextList));
    setBulkText('');
    setBulkOpen(false);
  };

  const handleFillSample = (count: number) => {
    if (isSetupLocked) return;
    setErrorMsg(null);
    const list: Participant[] = Array.from({ length: count }, (_, idx) => ({
      id: createId('p'),
      name: SAMPLE_NAMES[idx] ?? `Peserta ${idx + 1}`,
      seed: idx + 1,
    }));
    onUpdateTournament((prev) => rebuildFromParticipants(prev, list));
  };

  const handleRemoveParticipant = (id: string) => {
    if (isSetupLocked) return;
    const filtered = tournament.participants
      .filter((p) => p.id !== id)
      .map((p, idx) => ({ ...p, seed: idx + 1 }));
    onUpdateTournament((prev) => rebuildFromParticipants(prev, filtered));
  };

  const handleClearParticipants = () => {
    if (isSetupLocked) return;
    onUpdateTournament((prev) => rebuildFromParticipants(prev, []));
  };

  const handleGenerateDirectBracket = () => {
    if (isSetupLocked) return;
    if (participantCount < 3) {
      setErrorMsg('Minimal dibutuhkan 3 peserta untuk membuat turnamen.');
      return;
    }
    onUpdateTournament((prev) => {
      const slots = buildDrawSlots(
        prev.participants,
        prev.format,
        prev.groupCount
      );
      const next: Tournament = {
        ...prev,
        drawSlots: slots,
        drawLocked: true,
        updatedAt: Date.now(),
      };
      next.matches = generateTournamentMatches(next);
      return next;
    });
    onGoToBracket();
  };

  const canProceed = participantCount >= 3;

  return (
    <div className="space-y-4 sm:space-y-7">
      {/* Section 0: Tournament Identity Banner */}
      <section className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-900/60 rounded-2xl shadow-md p-4 sm:p-7 text-white space-y-3.5 sm:space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="tournament-name-input"
              className="block text-xs sm:text-sm font-semibold text-indigo-200 mb-2"
            >
              Nama Turnamen
            </label>
            <input
              id="tournament-name-input"
              type="text"
              disabled={isSetupLocked}
              value={tournament.name}
              onChange={(e) => {
                if (isSetupLocked) return;
                onUpdateTournament((prev) => ({
                  ...prev,
                  name: e.target.value,
                  updatedAt: Date.now(),
                }));
              }}
              placeholder="Contoh: Piala Kemerdekaan Futsal 2026"
              className="w-full px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 focus:bg-white/15 border border-white/20 text-white placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-300 disabled:opacity-60 disabled:cursor-not-allowed transition-all text-base font-bold"
            />
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="tournament-start-input"
              className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-indigo-200 mb-2"
            >
              <CalendarClock className="w-3.5 h-3.5 text-indigo-300" />
              <span>Tanggal &amp; Jam Mulai</span>
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                id="tournament-start-input"
                type="datetime-local"
                disabled={isSetupLocked}
                value={toDateTimeLocalValue(tournament.scheduledStartAt ?? tournament.createdAt)}
                onChange={(e) => {
                  if (isSetupLocked) return;
                  const val = e.target.value;
                  onUpdateTournament((prev) => ({
                    ...prev,
                    scheduledStartAt: val || undefined,
                    updatedAt: Date.now(),
                  }));
                }}
                className="min-w-0 flex-1 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 focus:bg-white/15 border border-white/20 text-white focus:outline-none focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-300 disabled:opacity-60 disabled:cursor-not-allowed transition-all text-sm font-mono-tabular [color-scheme:dark]"
              />
              {tournament.matches.some((m) => !m.isByeMatch) && tournament.scheduledStartAt && (
                <button
                  type="button"
                  disabled={isSetupLocked}
                  onClick={() => {
                    if (isSetupLocked) return;
                    const base = new Date(tournament.scheduledStartAt!).getTime();
                    if (Number.isNaN(base)) return;
                    onUpdateTournament((prev) => {
                      let slot = 0;
                      const updatedMatches = prev.matches.map((m) => {
                        if (m.isByeMatch) return m;
                        const nextScheduled = buildOffsetDateTimeLocal(base, slot * 30);
                        slot += 1;
                        return m.status === 'completed'
                          ? m
                          : { ...m, scheduledAt: nextScheduled };
                      });
                      return {
                        ...prev,
                        updatedAt: Date.now(),
                        matches: updatedMatches,
                      };
                    });
                  }}
                  title={
                    isSetupLocked
                      ? 'Pengaturan turnamen sedang terkunci'
                      : 'Terapkan jadwal mulai bertahap (+30 menit) ke semua pertandingan yang belum selesai'
                  }
                  className="px-3 py-2.5 rounded-xl bg-indigo-500/35 hover:bg-indigo-500/50 border border-indigo-300/30 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 transition-colors"
                >
                  Sinkron Match
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-end bg-indigo-500/20 border border-indigo-400/30 rounded-xl px-4 py-2.5">
            <span className="text-indigo-200 text-xs font-medium mb-0.5">
              Ringkasan Aturan Aktif
            </span>
            <p className="text-white font-semibold text-sm leading-snug">
              {tournament.sport.sportName} · {getSportRuleSummary(tournament.sport)}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-indigo-200/90 font-mono-tabular">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-300" />
            <span>Dibuat: {formatDateTimeId(tournament.createdAt)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-300" />
            <span>Diperbarui: {formatDateTimeId(tournament.updatedAt)}</span>
          </span>
        </div>
      </section>

      {isSetupLocked && (
        <section
          role="status"
          aria-label="Status kunci pengaturan turnamen"
          className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm ${
            hasStartedMatches
              ? 'bg-rose-50/90 border-rose-200 text-rose-950'
              : 'bg-amber-50/90 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                hasStartedMatches
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold">
                {hasStartedMatches
                  ? 'Setup & Peserta Terkunci Permanen (Pertandingan Sudah Dimulai)'
                  : 'Setup & Peserta Terkunci (Bagan / Undian Sudah Dibuat)'}
              </h3>
              <p className="text-xs sm:text-sm mt-0.5 opacity-90">
                {hasStartedMatches
                  ? 'Turnamen sudah memasuki tahap pertandingan LIVE/selesai sehingga pengaturan dan daftar peserta tidak dapat diubah lagi. Pilih + Turnamen Baru di bagian atas untuk membuat turnamen lain.'
                  : 'Bagan atau undian sudah dikunci. Buka kunci jika masih ingin mengubah pengaturan sebelum pertandingan dimulai, atau pilih + Turnamen Baru di bagian atas.'}
              </p>
            </div>
          </div>
          {!hasStartedMatches && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onUpdateTournament((prev) => ({
                    ...prev,
                    drawLocked: false,
                    updatedAt: Date.now(),
                  }))
                }
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                Buka Kunci Edit
              </button>
            </div>
          )}
        </section>
      )}

      {/* Step 1: Choose Sport / Game Preset */}
      <section className="bg-white border border-indigo-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 sm:px-7 sm:py-5 bg-gradient-to-r from-indigo-50 via-purple-50/70 to-white border-b border-indigo-100 flex items-center gap-3">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-600 text-white font-mono-tabular font-bold text-xs sm:text-sm flex items-center justify-center shadow-sm shadow-indigo-500/25 shrink-0">
            01
          </span>
          <div>
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
              1. Pilih Cabang Pertandingan
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Menentukan aturan skor, istilah peserta, timer, dan tampilan Live Score secara otomatis.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
          {SPORT_PRESETS.map((preset, idx) => {
            const active = tournament.sport.presetId === preset.id;
            const style = PRESET_STYLES[preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isSetupLocked}
                onClick={() => handleSelectPreset(preset.id)}
                className={`relative text-left p-3 sm:p-4 rounded-2xl border transition-all duration-200 flex flex-col gap-2 sm:gap-3 ${
                  idx === SPORT_PRESETS.length - 1 ? 'col-span-2 lg:col-span-1' : ''
                } ${
                  isSetupLocked
                    ? 'cursor-not-allowed opacity-70'
                    : 'cursor-pointer hover:-translate-y-1 hover:shadow-md'
                } ${
                  active
                    ? style.activeCard
                    : 'bg-slate-50/70 border-slate-200/90 hover:bg-white hover:border-slate-300 shadow-2xs'
                }`}
              >
                {active && (
                  <CheckCircle2
                    className={`w-4 h-4 sm:w-5 sm:h-5 absolute top-3 right-3 sm:top-3.5 sm:right-3.5 ${style.checkColor}`}
                  />
                )}
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center ${style.iconBox}`}
                >
                  {PRESET_ICONS[preset.id]}
                </div>
                <div>
                  <div className="font-bold text-xs sm:text-sm text-slate-900 leading-snug pr-5">
                    {preset.label}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 leading-relaxed">
                    {preset.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Sport-specific rule configuration */}
        <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/45 border border-indigo-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {tournament.sport.presetId === 'esports' && (
            <>
              <div>
                <label
                  htmlFor="esports-game-name"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Nama Game / Cabang
                </label>
                <input
                  id="esports-game-name"
                  type="text"
                  disabled={isSetupLocked}
                  value={tournament.sport.sportName}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: { ...prev.sport, sportName: e.target.value },
                    }));
                  }}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="esports-bo"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Format Babak Reguler
                </label>
                <select
                  id="esports-bo"
                  disabled={isSetupLocked}
                  value={tournament.sport.bestOf}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const bo = Number(e.target.value) as 1 | 3 | 5 | 7;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        bestOf: bo,
                        targetScore: Math.ceil(bo / 2),
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value={1}>Best of 1 (BO1)</option>
                  <option value={3}>Best of 3 (BO3)</option>
                  <option value={5}>Best of 5 (BO5)</option>
                  <option value={7}>Best of 7 (BO7)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="esports-final-bo"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Perebutan Juara 1 (Final)
                </label>
                <select
                  id="esports-final-bo"
                  disabled={isSetupLocked}
                  value={tournament.sport.finalBestOf ?? ''}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const raw = e.target.value;
                    const bo = raw ? (Number(raw) as 3 | 5 | 7) : undefined;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        finalBestOf: bo,
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Ikuti Reguler (BO{tournament.sport.bestOf})</option>
                  <option value={3}>Best of 3 (BO3)</option>
                  <option value={5}>Best of 5 (BO5)</option>
                  <option value={7}>Best of 7 (BO7)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="esports-third-bo"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Perebutan Juara 3
                </label>
                <select
                  id="esports-third-bo"
                  disabled={isSetupLocked}
                  value={tournament.sport.thirdPlaceBestOf ?? ''}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const raw = e.target.value;
                    const bo = raw ? (Number(raw) as 3 | 5) : undefined;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        thirdPlaceBestOf: bo,
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Ikuti Reguler (BO{tournament.sport.bestOf})</option>
                  <option value={3}>Best of 3 (BO3)</option>
                  <option value={5}>Best of 5 (BO5)</option>
                </select>
              </div>
            </>
          )}

          {tournament.sport.presetId === 'badminton' && (
            <>
              <div>
                <label
                  htmlFor="badminton-sport-name"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Cabang Raket
                </label>
                <select
                  id="badminton-sport-name"
                  disabled={isSetupLocked}
                  value={tournament.sport.sportName}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const name = e.target.value;
                    const pts = name === 'Ping Pong' ? 11 : 21;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        sportName: name,
                        pointsPerSet: pts as 11 | 21,
                        maxDeucePoint: pts === 21 ? 30 : 99,
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="Badminton">Badminton (21 Poin)</option>
                  <option value="Ping Pong">Ping Pong / Tenis Meja (11 Poin)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="badminton-mode"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Kategori
                </label>
                <select
                  id="badminton-mode"
                  disabled={isSetupLocked}
                  value={tournament.sport.matchMode}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const mode = e.target.value as 'Tunggal' | 'Ganda';
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        matchMode: mode,
                        participantTerm: mode === 'Tunggal' ? 'Pemain' : 'Tim',
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="Tunggal">Tunggal (Singles)</option>
                  <option value="Ganda">Ganda (Doubles)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="badminton-bo"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Jumlah Set
                </label>
                <select
                  id="badminton-bo"
                  disabled={isSetupLocked}
                  value={tournament.sport.bestOf}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        bestOf: Number(e.target.value) as 1 | 3 | 5 | 7,
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value={1}>1 Set Langsung</option>
                  <option value={3}>Best of 3 Set</option>
                  <option value={5}>Best of 5 Set</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="badminton-pts"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Target Poin per Set
                </label>
                <select
                  id="badminton-pts"
                  disabled={isSetupLocked}
                  value={tournament.sport.pointsPerSet}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const pts = Number(e.target.value) as 11 | 21;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        pointsPerSet: pts,
                        maxDeucePoint: pts === 21 ? 30 : 99,
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value={21}>21 Poin (Deuce Max 30)</option>
                  <option value={11}>11 Poin (Selisih 2)</option>
                </select>
              </div>
            </>
          )}

          {tournament.sport.presetId === 'futsal' && (
            <>
              <div>
                <label
                  htmlFor="futsal-name"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Cabang
                </label>
                <select
                  id="futsal-name"
                  disabled={isSetupLocked}
                  value={tournament.sport.sportName}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: { ...prev.sport, sportName: e.target.value },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="Futsal">Futsal</option>
                  <option value="Sepak Bola">Sepak Bola</option>
                  <option value="Mini Soccer">Mini Soccer</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="futsal-duration"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Durasi per Babak (Menit)
                </label>
                <input
                  id="futsal-duration"
                  type="number"
                  disabled={isSetupLocked}
                  min={5}
                  max={45}
                  value={tournament.sport.halfDurationMinutes}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        halfDurationMinutes: Math.max(1, Number(e.target.value) || 15),
                      },
                    }));
                  }}
                  className={`${INPUT_CLASS} font-mono-tabular`}
                />
              </div>
              <div className="flex items-end">
                <label
                  className={`flex items-center gap-2.5 text-sm font-medium text-slate-700 py-2.5 ${
                    isSetupLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={isSetupLocked}
                    checked={tournament.sport.allowPenaltyShootout}
                    onChange={(e) => {
                      if (isSetupLocked) return;
                      onUpdateTournament((prev) => ({
                        ...prev,
                        sport: {
                          ...prev.sport,
                          allowPenaltyShootout: e.target.checked,
                        },
                      }));
                    }}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <span>Adu Penalti jika seri di Knockout</span>
                </label>
              </div>
            </>
          )}

          {tournament.sport.presetId === 'billiard' && (
            <div>
              <label
                htmlFor="billiard-race"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Race to (Jumlah Rack Menang)
              </label>
              <select
                id="billiard-race"
                disabled={isSetupLocked}
                value={tournament.sport.raceTo}
                onChange={(e) => {
                  if (isSetupLocked) return;
                  const r = Number(e.target.value);
                  onUpdateTournament((prev) => ({
                    ...prev,
                    sport: { ...prev.sport, raceTo: r, targetScore: r },
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value={3}>Race to 3</option>
                <option value={5}>Race to 5</option>
                <option value={7}>Race to 7</option>
                <option value={9}>Race to 9</option>
                <option value={11}>Race to 11</option>
              </select>
            </div>
          )}

          {tournament.sport.presetId === 'custom' && (
            <>
              <div>
                <label
                  htmlFor="custom-sport-name"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Nama Cabang
                </label>
                <input
                  id="custom-sport-name"
                  type="text"
                  disabled={isSetupLocked}
                  value={tournament.sport.sportName}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: { ...prev.sport, sportName: e.target.value },
                    }));
                  }}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="custom-term"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Istilah Peserta
                </label>
                <select
                  id="custom-term"
                  disabled={isSetupLocked}
                  value={tournament.sport.participantTerm}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        participantTerm: e.target.value as 'Tim' | 'Pemain',
                      },
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="Tim">Tim</option>
                  <option value="Pemain">Pemain</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="custom-target"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Target Skor (0 = Bebas)
                </label>
                <input
                  id="custom-target"
                  type="number"
                  disabled={isSetupLocked}
                  min={0}
                  max={999}
                  value={tournament.sport.targetScore}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      sport: {
                        ...prev.sport,
                        targetScore: Math.max(0, Number(e.target.value) || 0),
                      },
                    }));
                  }}
                  className={`${INPUT_CLASS} font-mono-tabular`}
                />
              </div>
              <div className="flex items-end">
                <label
                  className={`flex items-center gap-2.5 text-sm font-medium text-slate-700 py-2.5 ${
                    isSetupLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={isSetupLocked}
                    checked={tournament.sport.allowDraw}
                    onChange={(e) => {
                      if (isSetupLocked) return;
                      onUpdateTournament((prev) => ({
                        ...prev,
                        sport: { ...prev.sport, allowDraw: e.target.checked },
                      }));
                    }}
                    className="w-4 h-4 rounded accent-indigo-600"
                  />
                  <span>Izinkan hasil Seri (Liga/Grup)</span>
                </label>
              </div>
            </>
          )}
        </div>
        </div>
      </section>

      {/* Step 2: Tournament Format */}
      <section className="bg-white border border-sky-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 sm:px-7 sm:py-5 bg-gradient-to-r from-sky-50 via-blue-50/70 to-white border-b border-sky-100 flex items-center gap-3">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-600 text-white font-mono-tabular font-bold text-xs sm:text-sm flex items-center justify-center shadow-sm shadow-blue-500/25 shrink-0">
            02
          </span>
          <div>
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
              2. Konfigurasi Format Bracket
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Mendukung 3 hingga 64 peserta dengan algoritma Auto-BYE seimbang.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {FORMAT_OPTIONS.map((opt) => {
            const active = tournament.format === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isSetupLocked}
                onClick={() => {
                  if (isSetupLocked) return;
                  onUpdateTournament((prev) =>
                    rebuildFromParticipants(prev, prev.participants, opt.id)
                  );
                }}
                className={`relative text-left p-3 sm:p-4 rounded-2xl border transition-all duration-200 ${
                  isSetupLocked
                    ? 'cursor-not-allowed opacity-70'
                    : 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md'
                } ${
                  active
                    ? 'border-blue-500 bg-blue-50/60 shadow-md shadow-blue-500/10'
                    : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300 shadow-2xs'
                }`}
              >
                {active && (
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 absolute top-3 right-3 sm:top-3.5 sm:right-3.5" />
                )}
                <div className="font-bold text-xs sm:text-sm text-slate-900 pr-5">
                  {opt.title}
                </div>
                <div className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-6">
          {(tournament.format === 'single_elim' || tournament.format === 'hybrid') && (
            <label
              className={`flex items-center gap-2.5 text-sm font-medium text-slate-700 ${
                isSetupLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                disabled={isSetupLocked}
                checked={tournament.includeThirdPlace}
                onChange={(e) => {
                  if (isSetupLocked) return;
                  onUpdateTournament((prev) =>
                    rebuildFromParticipants(
                      prev,
                      prev.participants,
                      prev.format,
                      prev.groupCount,
                      e.target.checked
                    )
                  );
                }}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <span>Sertakan Perebutan Juara 3</span>
            </label>
          )}

          {tournament.format === 'hybrid' && (
            <>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="hybrid-group-count"
                  className="text-sm font-medium text-slate-700 whitespace-nowrap"
                >
                  Jumlah Grup:
                </label>
                <select
                  id="hybrid-group-count"
                  disabled={isSetupLocked}
                  value={tournament.groupCount}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    const gc = Number(e.target.value) as 2 | 4 | 8;
                    onUpdateTournament((prev) =>
                      rebuildFromParticipants(
                        prev,
                        prev.participants,
                        prev.format,
                        gc
                      )
                    );
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value={2}>2 Grup (A - B)</option>
                  <option value={4}>4 Grup (A - D)</option>
                  <option value={8}>8 Grup (A - H)</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="hybrid-advance-count"
                  className="text-sm font-medium text-slate-700 whitespace-nowrap"
                >
                  Lolos per Grup:
                </label>
                <select
                  id="hybrid-advance-count"
                  disabled={isSetupLocked}
                  value={tournament.advancePerGroup}
                  onChange={(e) => {
                    if (isSetupLocked) return;
                    onUpdateTournament((prev) => ({
                      ...prev,
                      advancePerGroup: Number(e.target.value) as 1 | 2 | 4,
                    }));
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value={1}>Top 1 (Juara Grup)</option>
                  <option value={2}>Top 2 (Juara &amp; Runner-up)</option>
                  <option value={4}>Top 4 per Grup</option>
                </select>
              </div>
            </>
          )}

          <div className="ml-auto text-xs font-semibold text-blue-700 font-mono-tabular bg-blue-50 border border-blue-200/80 px-3 py-1.5 rounded-lg">
            {participantCount} {tournament.sport.participantTerm}
            {byeCount > 0 && ` · Ukuran Bagan ${bracketSize} · ${byeCount} Auto-BYE`}
          </div>
        </div>
        </div>
      </section>

      {/* Step 3: Participants Manager */}
      <section className="bg-white border border-emerald-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 sm:px-7 sm:py-5 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border-b border-emerald-100 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-500/25 shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
                3. Daftar {tournament.sport.participantTerm} ({participantCount}/64)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Tambah satu per satu atau tempel banyak nama sekaligus sebelum pengundian Roulette.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={isSetupLocked}
              onClick={() => handleFillSample(6)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Isi 6 Contoh
            </button>
            <button
              type="button"
              disabled={isSetupLocked}
              onClick={() => handleFillSample(8)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Isi 8 Contoh
            </button>
            <button
              type="button"
              disabled={isSetupLocked}
              onClick={() => {
                if (isSetupLocked) return;
                setBulkOpen((v) => !v);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Bulk Paste</span>
            </button>
            {participantCount > 0 && (
              <button
                type="button"
                disabled={isSetupLocked}
                onClick={handleClearParticipants}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Kosongkan
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
        {/* Single Add Form */}
        <form onSubmit={handleAddSingle} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor="single-participant-input" className="sr-only">
            Nama {tournament.sport.participantTerm}
          </label>
          <input
            id="single-participant-input"
            type="text"
            disabled={isSetupLocked}
            value={singleName}
            onChange={(e) => {
              if (isSetupLocked) return;
              setSingleName(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={`Ketik nama ${tournament.sport.participantTerm.toLowerCase()}...`}
            className={`${INPUT_CLASS} flex-1`}
          />
          <button
            type="submit"
            disabled={isSetupLocked}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah {tournament.sport.participantTerm}</span>
          </button>
        </form>

        {/* Bulk Paste Drawer */}
        {bulkOpen && !isSetupLocked && (
          <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
            <label
              htmlFor="bulk-participants-textarea"
              className="block text-xs font-semibold text-slate-700"
            >
              Tempel Daftar Nama (satu nama per baris)
            </label>
            <textarea
              id="bulk-participants-textarea"
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Tim Alpha\nTim Bravo\nTim Charlie\nTim Delta"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleBulkAdd}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                <span>Tambahkan Semua</span>
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Participants Grid */}
        {participantCount === 0 ? (
          <div className="py-10 text-center border border-dashed border-emerald-300/80 rounded-2xl bg-emerald-50/35">
            <p className="text-slate-500 text-sm">
              Belum ada peserta terdaftar. Tambahkan minimal 3 peserta atau gunakan tombol{' '}
              <span className="text-slate-800 font-semibold">Isi 6 Contoh</span> di atas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tournament.participants.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-50/40 hover:bg-emerald-50/75 border border-emerald-200/70 hover:border-emerald-300 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[11px] font-mono-tabular font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-md shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-800 truncate">
                    {p.name}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isSetupLocked}
                  onClick={() => handleRemoveParticipant(p.id)}
                  aria-label={`Hapus ${p.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Footer CTA */}
        <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500 font-medium">
            {isSetupLocked
              ? hasStartedMatches
                ? 'Turnamen sedang berlangsung. Pilih + Turnamen Baru di atas untuk membuat turnamen lain.'
                : 'Pengaturan & bagan terkunci. Buka kunci di atas atau buat Turnamen Baru dari header.'
              : canProceed
                ? 'Siap diundi dengan Roulette atau langsung buat bagan pertandingan.'
                : `Tambahkan ${3 - participantCount} peserta lagi untuk memulai.`}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canProceed || isSetupLocked}
              onClick={handleGenerateDirectBracket}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Buat Bagan Langsung
            </button>
            <button
              type="button"
              disabled={!canProceed}
              onClick={onGoToRoulette}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isSetupLocked ? 'Lihat Undian Roulette' : 'Lanjut ke Undian Roulette'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        </div>
      </section>
    </div>
  );
};
