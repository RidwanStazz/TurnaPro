const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateInput(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateTimeId(value: string | number | null | undefined): string {
  const d = parseDateInput(value);
  if (!d) return '-';
  const day = d.getDate();
  const month = MONTHS_ID[d.getMonth()] ?? '';
  const year = d.getFullYear();
  const hours = pad2(d.getHours());
  const mins = pad2(d.getMinutes());
  return `${day} ${month} ${year}, ${hours}:${mins}`;
}

export function formatShortDateTimeId(value: string | number | null | undefined): string {
  const d = parseDateInput(value);
  if (!d) return '-';
  const day = d.getDate();
  const month = MONTHS_ID[d.getMonth()] ?? '';
  const hours = pad2(d.getHours());
  const mins = pad2(d.getMinutes());
  return `${day} ${month} · ${hours}:${mins}`;
}

export function formatTimeOnlyId(value: string | number | null | undefined): string {
  const d = parseDateInput(value);
  if (!d) return '-';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function toDateTimeLocalValue(value: string | number | null | undefined): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    return value.slice(0, 16);
  }
  const d = parseDateInput(value);
  if (!d) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function buildOffsetDateTimeLocal(baseMs: number, offsetMinutes: number): string {
  return toDateTimeLocalValue(baseMs + offsetMinutes * 60_000);
}
