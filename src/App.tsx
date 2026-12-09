/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Plus,
  Trash2,
  Upload,
  AlertCircle,
  CheckCircle2,
  X,
  CalendarClock,
} from 'lucide-react';
import { Match, SportPresetId, Tournament, TournamentFormat } from './types/tournament';
import { applyMatchResult, unlockMatchResult } from './utils/bracket';
import { formatShortDateTimeId } from './utils/datetime';
import {
  createBlankTournament,
  exportTournamentJson,
  loadTournaments,
  parseImportedTournamentJson,
  saveTournaments,
} from './utils/storage';
import { SetupTab } from './components/SetupTab';
import { RouletteTab } from './components/RouletteTab';
import { BracketTab } from './components/BracketTab';
import { LiveScoreTab } from './components/LiveScoreTab';
import { LiveScorePanel } from './components/LiveScorePanel';
import { BroadcastView } from './components/BroadcastView';
import { NewTournamentModal } from './components/NewTournamentModal';

type ActiveTab = 'setup' | 'roulette' | 'bracket' | 'livescore';

const FORMAT_LABELS: Record<TournamentFormat, string> = {
  single_elim: 'Single Elimination',
  double_elim: 'Double Elimination',
  round_robin: 'Sistem Liga',
  hybrid: 'Hybrid Grup + Knockout',
};

export function App() {
  const initialState = useMemo(() => loadTournaments(), []);
  const [tournaments, setTournaments] = useState<Tournament[]>(
    initialState.tournaments
  );
  const [activeId, setActiveId] = useState<string>(initialState.activeId);
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'bracket';
    return 'setup';
  });

  const [selectedLiveMatchId, setSelectedLiveMatchId] = useState<string | null>(
    null
  );
  const [modalMatchId, setModalMatchId] = useState<string | null>(null);
  const [broadcastMatchId, setBroadcastMatchId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === activeId) ?? tournaments[0],
    [tournaments, activeId]
  );

  // Auto-save to localStorage
  useEffect(() => {
    saveTournaments(tournaments, activeId);
  }, [tournaments, activeId]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const updateActiveTournament = (updater: (prev: Tournament) => Tournament) => {
    setTournaments((prevList) =>
      prevList.map((t) => (t.id === activeTournament.id ? updater(t) : t))
    );
  };

  const handleUpdateMatch = (matchId: string, updater: (m: Match) => Match) => {
    updateActiveTournament((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      matches: prev.matches.map((m) => (m.id === matchId ? updater(m) : m)),
    }));
  };

  const handleCompleteMatch = (matchId: string) => {
    updateActiveTournament((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      matches: applyMatchResult(prev.matches, matchId, prev.sport),
    }));
    setModalMatchId(null);
  };

  const handleUnlockMatch = (matchId: string) => {
    updateActiveTournament((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      matches: unlockMatchResult(prev.matches, matchId),
    }));
    showToast('success', 'Hasil pertandingan dibuka kembali untuk diedit.');
  };

  const handleCreateTournament = (
    name: string,
    presetId: SportPresetId,
    scheduledStartAt?: string
  ) => {
    const created = createBlankTournament(name, presetId, scheduledStartAt);
    setTournaments((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSelectedLiveMatchId(null);
    setModalMatchId(null);
    setActiveTab('setup');
    showToast('success', `Turnamen "${created.name}" berhasil dibuat.`);
  };

  const handleDeleteCurrentTournament = () => {
    if (tournaments.length <= 1) return;
    const remaining = tournaments.filter((t) => t.id !== activeTournament.id);
    setTournaments(remaining);
    setActiveId(remaining[0].id);
    setSelectedLiveMatchId(null);
    setModalMatchId(null);
    showToast('success', 'Turnamen dihapus.');
  };

  const handleExportJson = () => {
    const json = exportTournamentJson(activeTournament);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = activeTournament.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    a.href = url;
    a.download = `${safeName || 'turnamen'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'Data turnamen berhasil diekspor (JSON).');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedTournamentJson(text);
      setTournaments((prev) => [imported, ...prev]);
      setActiveId(imported.id);
      setActiveTab('bracket');
      showToast('success', `Turnamen "${imported.name}" berhasil diimpor.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal membaca file JSON.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const participantMap = useMemo(
    () => new Map(activeTournament.participants.map((p) => [p.id, p])),
    [activeTournament.participants]
  );

  const modalMatch = useMemo(
    () =>
      modalMatchId
        ? activeTournament.matches.find((m) => m.id === modalMatchId) ?? null
        : null,
    [modalMatchId, activeTournament.matches]
  );

  const broadcastMatch = useMemo(
    () =>
      broadcastMatchId
        ? activeTournament.matches.find((m) => m.id === broadcastMatchId) ?? null
        : null,
    [broadcastMatchId, activeTournament.matches]
  );

  const liveCount = useMemo(
    () => activeTournament.matches.filter((m) => m.status === 'live').length,
    [activeTournament.matches]
  );

  const navTabs: { id: ActiveTab; label: string; mobileLabel: string }[] = [
    { id: 'setup', label: '1. Setup & Peserta', mobileLabel: '1. Setup' },
    { id: 'roulette', label: '2. Undian Roulette', mobileLabel: '2. Undian' },
    { id: 'bracket', label: '3. Bracket & Klasemen', mobileLabel: '3. Bracket' },
    {
      id: 'livescore',
      label: liveCount > 0 ? `4. Live Score (${liveCount})` : '4. Live Score',
      mobileLabel: liveCount > 0 ? `4. Live (${liveCount})` : '4. Live',
    },
  ];

  return (
    <div className="min-h-screen text-slate-900 flex flex-col">
      {/* Clean Modern Light Navbar with Frosted Blur (sticky on desktop, natural flow on mobile so full screen stays open for brackets/tables) */}
      <header className="lg:sticky lg:top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-12 sm:h-14 lg:h-16 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('setup');
            }}
            className="text-lg sm:text-xl font-display font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Turna<span className="text-indigo-600">Pro</span>
          </a>

          {/* Zone 2: Segmented Pill Tabs */}
          <nav
            role="tablist"
            aria-label="Navigasi Tahap Turnamen"
            className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70"
          >
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-1.5 rounded-lg text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 shadow-md shadow-indigo-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Turnamen Baru</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Compact 4-Tab Bar (fits cleanly without clipping) */}
        <div className="lg:hidden border-t border-slate-200/80 px-2.5 sm:px-4 py-1.5 bg-slate-50/90">
          <nav
            role="tablist"
            aria-label="Navigasi Turnamen Mobile"
            className="grid grid-cols-4 sm:inline-flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl w-full sm:w-auto"
          >
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={tab.label}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs transition-all cursor-pointer whitespace-nowrap text-center truncate ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                      : 'text-slate-600 font-medium'
                  }`}
                >
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Tournament Context Sub-Bar */}
      <div className="border-b border-indigo-200/60 bg-gradient-to-r from-indigo-50/85 via-slate-50/90 to-emerald-50/75 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 sm:gap-4">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label htmlFor="tournament-switcher" className="sr-only">
              Pilih Turnamen Aktif
            </label>
            <select
              id="tournament-switcher"
              value={activeTournament.id}
              onChange={(e) => {
                setActiveId(e.target.value);
                setSelectedLiveMatchId(null);
                setModalMatchId(null);
              }}
              className="w-full sm:w-auto px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white sm:bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-800 sm:max-w-[340px] truncate focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            >
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <div className="hidden sm:flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                {activeTournament.sport.sportName}
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                {FORMAT_LABELS[activeTournament.format]}
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold font-mono-tabular bg-amber-50 text-amber-700 border border-amber-200/70">
                {activeTournament.participants.length}{' '}
                {activeTournament.sport.participantTerm}
              </span>
              <span
                title={`Dibuat: ${formatShortDateTimeId(activeTournament.createdAt)}`}
                className="px-2.5 py-1 rounded-full text-xs font-medium font-mono-tabular bg-white text-slate-600 border border-slate-200/80 inline-flex items-center gap-1.5"
              >
                <CalendarClock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span>
                  {activeTournament.scheduledStartAt
                    ? `Mulai ${formatShortDateTimeId(activeTournament.scheduledStartAt)}`
                    : `Dibuat ${formatShortDateTimeId(activeTournament.createdAt)}`}
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Muat cadangan data turnamen dari file JSON"
              className="flex-1 sm:flex-initial justify-center px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[11px] sm:text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Import Data Turnamen</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              title="Unduh cadangan data turnamen sebagai file JSON"
              className="flex-1 sm:flex-initial justify-center px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[11px] sm:text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Export Data Turnamen</span>
            </button>
            {tournaments.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteCurrentTournament}
                aria-label={`Hapus turnamen ${activeTournament.name}`}
                className="p-1.5 sm:p-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3.5 sm:pt-7 pb-6 sm:pb-8">
        {activeTab === 'setup' && (
          <SetupTab
            tournament={activeTournament}
            onUpdateTournament={updateActiveTournament}
            onGoToRoulette={() => setActiveTab('roulette')}
            onGoToBracket={() => setActiveTab('bracket')}
          />
        )}

        {activeTab === 'roulette' && (
          <RouletteTab
            tournament={activeTournament}
            onUpdateTournament={updateActiveTournament}
            onGoToBracket={() => setActiveTab('bracket')}
          />
        )}

        {activeTab === 'bracket' && (
          <BracketTab
            tournament={activeTournament}
            onUpdateTournament={updateActiveTournament}
            onSelectMatch={(matchId) => setModalMatchId(matchId)}
            onLaunchBroadcast={(matchId) => setBroadcastMatchId(matchId)}
          />
        )}

        {activeTab === 'livescore' && (
          <LiveScoreTab
            tournament={activeTournament}
            activeMatchId={selectedLiveMatchId}
            onSelectMatch={(matchId) => setSelectedLiveMatchId(matchId)}
            onUpdateMatch={handleUpdateMatch}
            onMarkMatchesLive={(matchIds) => {
              if (matchIds.length === 0) return;
              const idSet = new Set(matchIds);
              const now = Date.now();
              updateActiveTournament((prev) => ({
                ...prev,
                updatedAt: now,
                matches: prev.matches.map((m) =>
                  idSet.has(m.id) && m.status === 'pending'
                    ? { ...m, status: 'live', startedAt: m.startedAt ?? now }
                    : m
                ),
              }));
              showToast(
                'success',
                `${matchIds.length} pertandingan ditandai LIVE secara bersamaan.`
              );
            }}
            onCompleteMatch={(matchId) => {
              setSelectedLiveMatchId(matchId);
              handleCompleteMatch(matchId);
              const target = activeTournament.matches.find((m) => m.id === matchId);
              showToast(
                'success',
                `Hasil Match #${target?.matchNumber ?? ''} dikunci. Cek tab Selesai jika ingin edit.`
              );
            }}
            onUnlockMatch={handleUnlockMatch}
            onLaunchBroadcast={(matchId) => setBroadcastMatchId(matchId)}
          />
        )}
      </main>

      {/* Static Footer Creator Credit */}
      <footer className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pb-5 pt-2 flex items-center justify-start">
        <span
          aria-label="Creator credit"
          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white/85 border border-slate-200/80 text-[11px] font-medium tracking-wide text-slate-500 shadow-2xs select-none"
        >
          Created By Mark One
        </span>
      </footer>

      {/* Match Live Score Operator Modal */}
      {modalMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Panel Skor Match ${modalMatch.matchNumber}`}
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-3xl my-auto">
            <LiveScorePanel
              match={modalMatch}
              sport={activeTournament.sport}
              participantA={
                modalMatch.participantAId
                  ? participantMap.get(modalMatch.participantAId) ?? null
                  : null
              }
              participantB={
                modalMatch.participantBId
                  ? participantMap.get(modalMatch.participantBId) ?? null
                  : null
              }
              onUpdateMatch={handleUpdateMatch}
              onCompleteMatch={handleCompleteMatch}
              onUnlockMatch={handleUnlockMatch}
              onLaunchBroadcast={(mId) => {
                setModalMatchId(null);
                setBroadcastMatchId(mId);
              }}
              onClose={() => setModalMatchId(null)}
            />
          </div>
        </div>
      )}

      {/* Fullscreen Broadcast TV View */}
      {broadcastMatch && (
        <BroadcastView
          tournamentName={activeTournament.name}
          match={broadcastMatch}
          sport={activeTournament.sport}
          participantA={
            broadcastMatch.participantAId
              ? participantMap.get(broadcastMatch.participantAId) ?? null
              : null
          }
          participantB={
            broadcastMatch.participantBId
              ? participantMap.get(broadcastMatch.participantBId) ?? null
              : null
          }
          onExit={() => setBroadcastMatchId(null)}
        />
      )}

      {/* New Tournament Modal */}
      <NewTournamentModal
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateTournament}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border flex items-center gap-2.5 text-sm shadow-lg bg-white ${
            toast.type === 'success'
              ? 'border-emerald-200 text-emerald-800'
              : 'border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="font-medium">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup notifikasi"
            className="text-slate-400 hover:text-slate-700 ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
