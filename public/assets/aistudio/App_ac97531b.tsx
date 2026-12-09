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
} from 'lucide-react';
import { Match, SportPresetId, Tournament, TournamentFormat } from './types/tournament';
import { applyMatchResult, unlockMatchResult } from './utils/bracket';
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

  const handleCreateTournament = (name: string, presetId: SportPresetId) => {
    const created = createBlankTournament(name, presetId);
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

  const navTabs: { id: ActiveTab; label: string }[] = [
    { id: 'setup', label: '1. Setup & Peserta' },
    { id: 'roulette', label: '2. Undian Roulette' },
    { id: 'bracket', label: '3. Bracket & Klasemen' },
    { id: 'livescore', label: liveCount > 0 ? `4. Live Score (${liveCount})` : '4. Live Score' },
  ];

  return (
    <div className="min-h-screen text-slate-900 flex flex-col">
      {/* Clean Modern Light Navbar with Frosted Blur */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('setup');
            }}
            className="text-xl font-display font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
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
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 shadow-md shadow-indigo-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Turnamen Baru</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Segmented Scrollable Tab Row */}
        <div className="lg:hidden border-t border-slate-200/80 px-4 py-2 overflow-x-auto bg-slate-50/80">
          <nav
            role="tablist"
            aria-label="Navigasi Turnamen Mobile"
            className="inline-flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl"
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
                  className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                      : 'text-slate-600 font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Tournament Context Sub-Bar */}
      <div className="border-b border-indigo-200/60 bg-gradient-to-r from-indigo-50/85 via-slate-50/90 to-emerald-50/75 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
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
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 text-sm font-semibold text-slate-800 max-w-[260px] sm:max-w-[340px] truncate focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            >
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <div className="hidden sm:flex items-center gap-2">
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
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export JSON</span>
            </button>
            {tournaments.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteCurrentTournament}
                aria-label={`Hapus turnamen ${activeTournament.name}`}
                className="p-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-12">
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
              updateActiveTournament((prev) => ({
                ...prev,
                updatedAt: Date.now(),
                matches: prev.matches.map((m) =>
                  idSet.has(m.id) && m.status === 'pending'
                    ? { ...m, status: 'live' }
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

      {/* Persistent Creator Watermark (Bottom-Left) */}
      <div
        aria-label="Creator credit"
        className="fixed bottom-2.5 left-3 z-[45] pointer-events-none select-none px-2.5 py-1 rounded-lg bg-white/85 backdrop-blur-sm border border-slate-200/80 text-[11px] font-medium tracking-wide text-slate-500 shadow-2xs"
      >
        Created By Mark One
      </div>
    </div>
  );
}

export default App;
