import {
  Participant,
  SportPresetId,
  Tournament,
} from '../types/tournament';
import { buildEmptyDrawSlots } from './bracket';
import { toDateTimeLocalValue } from './datetime';
import { getPresetConfig } from './sports';

const STORAGE_KEY = 'turnapro_state_v1';

export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createBlankTournament(
  name: string,
  presetId: SportPresetId,
  scheduledStartAt?: string
): Tournament {
  const now = Date.now();
  return {
    id: createId('trn'),
    name: name.trim() || 'Turnamen Baru',
    createdAt: now,
    updatedAt: now,
    scheduledStartAt: scheduledStartAt || toDateTimeLocalValue(now),
    sport: getPresetConfig(presetId),
    format: 'single_elim',
    groupCount: 2,
    advancePerGroup: 2,
    includeThirdPlace: true,
    participants: [],
    drawSlots: [],
    drawLocked: false,
    knockoutGenerated: false,
    matches: [],
    pointPenalties: {},
  };
}

function createSeededDemoTournament(): Tournament {
  const now = Date.now();
  const names = [
    'Garuda Smash',
    'Nusantara BC',
    'Rajawali Putra',
    'Bintang Timur',
    'Merpati Jaya',
    'Elang Muda',
  ];
  const participants: Participant[] = names.map((name, idx) => ({
    id: `demo-p-${idx + 1}`,
    name,
    seed: idx + 1,
  }));

  const base: Tournament = {
    id: 'demo-badminton-nusantara',
    name: 'Turnamen Badminton Nusantara Open',
    createdAt: now,
    updatedAt: now,
    scheduledStartAt: toDateTimeLocalValue(now),
    sport: getPresetConfig('badminton'),
    format: 'single_elim',
    groupCount: 2,
    advancePerGroup: 2,
    includeThirdPlace: true,
    participants,
    drawSlots: buildEmptyDrawSlots(participants, 'single_elim', 2),
    drawLocked: false,
    knockoutGenerated: false,
    matches: [],
    pointPenalties: {},
  };
  return base;
}

export function loadTournaments(): {
  tournaments: Tournament[];
  activeId: string;
} {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          tournaments?: Tournament[];
          activeId?: string;
        };
        if (
          Array.isArray(parsed.tournaments) &&
          parsed.tournaments.length > 0
        ) {
          const activeId =
            parsed.activeId &&
            parsed.tournaments.some((t) => t.id === parsed.activeId)
              ? parsed.activeId
              : parsed.tournaments[0].id;
          return {
            tournaments: parsed.tournaments,
            activeId,
          };
        }
      }
    } catch {
      // Fallback to seeded demo tournament if localStorage is malformed
    }
  }

  const demo = createSeededDemoTournament();
  return {
    tournaments: [demo],
    activeId: demo.id,
  };
}

export function saveTournaments(
  tournaments: Tournament[],
  activeId: string
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ tournaments, activeId })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function exportTournamentJson(tournament: Tournament): string {
  return JSON.stringify(tournament, null, 2);
}

export function parseImportedTournamentJson(text: string): Tournament {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('File bukan format JSON yang valid.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('name' in parsed) ||
    !('sport' in parsed) ||
    !('participants' in parsed) ||
    !Array.isArray((parsed as Tournament).participants)
  ) {
    throw new Error('Struktur JSON turnamen TurnaPro tidak valid.');
  }

  const candidate = parsed as Tournament;
  return {
    ...candidate,
    id: createId('trn'),
    updatedAt: Date.now(),
    matches: Array.isArray(candidate.matches) ? candidate.matches : [],
    drawSlots: Array.isArray(candidate.drawSlots) ? candidate.drawSlots : [],
    pointPenalties: candidate.pointPenalties ?? {},
  };
}
