import React, { useState } from 'react';
import { X, Plus, CheckCircle2 } from 'lucide-react';
import { SportPresetId } from '../types/tournament';
import { SPORT_PRESETS } from '../utils/sports';

interface NewTournamentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, presetId: SportPresetId) => void;
}

const MODAL_PRESET_ACCENTS: Record<SportPresetId, string> = {
  esports: 'border-purple-500 bg-purple-50/60',
  badminton: 'border-emerald-500 bg-emerald-50/60',
  futsal: 'border-blue-500 bg-blue-50/60',
  billiard: 'border-amber-500 bg-amber-50/60',
  custom: 'border-rose-500 bg-rose-50/60',
};

export const NewTournamentModal: React.FC<NewTournamentModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [presetId, setPresetId] = useState<SportPresetId>('esports');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim() || 'Turnamen Baru';
    onCreate(trimmed, presetId);
    setName('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buat Turnamen Baru"
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Buat Turnamen Baru
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal buat turnamen"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label
              htmlFor="new-tournament-title"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              Nama Turnamen
            </label>
            <input
              id="new-tournament-title"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Liga Futsal Kantor 2026"
              autoFocus
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm transition-all"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-700 mb-2">
              Pilih Cabang Pertandingan
            </span>
            <div className="grid grid-cols-1 gap-2">
              {SPORT_PRESETS.map((preset) => {
                const active = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetId(preset.id)}
                    className={`relative text-left px-4 py-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? MODAL_PRESET_ACCENTS[preset.id]
                        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    {active && (
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 absolute top-3.5 right-3.5" />
                    )}
                    <div className="text-sm font-bold text-slate-900 pr-6">
                      {preset.label}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Turnamen</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
