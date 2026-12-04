import * as XLSX from 'xlsx';
import { Category, MeasurementType, Task, TaskPriority } from '../types';

export const SCHEDULE_EXCEL_HEADERS = [
  'Title',
  'Date',
  'Start Time',
  'End Time',
  'Category',
  'Priority',
  'Measurement',
  'Target',
  'Unit',
  'Recurrence',
  'Description',
] as const;

export interface ScheduleExcelRow {
  Title: string;
  Date: string;
  'Start Time': string;
  'End Time': string;
  Category: string;
  Priority: string;
  Measurement: string;
  Target: number | string;
  Unit: string;
  Recurrence: string;
  Description: string;
}

export const SAMPLE_SCHEDULE_ROWS: ScheduleExcelRow[] = [
  {
    Title: 'Morning DSA Practice',
    Date: '2026-12-05',
    'Start Time': '06:00',
    'End Time': '07:30',
    Category: 'Study',
    Priority: 'high',
    Measurement: 'duration',
    Target: 90,
    Unit: 'mins',
    Recurrence: 'daily',
    Description: 'Solve 2 medium coding problems',
  },
  {
    Title: 'Evening Workout',
    Date: '2026-12-05',
    'Start Time': '18:00',
    'End Time': '19:00',
    Category: 'Health',
    Priority: 'medium',
    Measurement: 'binary',
    Target: '',
    Unit: '',
    Recurrence: 'weekdays',
    Description: 'Strength and cardio session',
  },
  {
    Title: 'Read Technical Book',
    Date: '2026-12-05',
    'Start Time': '21:00',
    'End Time': '21:45',
    Category: 'Personal',
    Priority: 'low',
    Measurement: 'quantity',
    Target: 20,
    Unit: 'pages',
    Recurrence: 'one_time',
    Description: 'Chapter 4 notes',
  },
];

export const FORMAT_GUIDE_ROWS = [
  { Column: 'Title', Required: 'Yes', Format_Example: 'Morning Study', Notes: 'Task name' },
  { Column: 'Date', Required: 'No', Format_Example: '2026-12-05', Notes: 'YYYY-MM-DD (defaults to today if blank)' },
  { Column: 'Start Time', Required: 'Yes', Format_Example: '06:00 or 6:00 AM', Notes: '24-hour HH:mm or 12-hour AM/PM' },
  { Column: 'End Time', Required: 'Yes', Format_Example: '07:30 or 7:30 AM', Notes: '24-hour HH:mm or 12-hour AM/PM' },
  { Column: 'Category', Required: 'No', Format_Example: 'Study, Work, Health, Personal', Notes: 'Matches existing category name' },
  { Column: 'Priority', Required: 'No', Format_Example: 'low, medium, high, urgent', Notes: 'Defaults to medium' },
  { Column: 'Measurement', Required: 'No', Format_Example: 'duration, quantity, binary, percentage, checklist, rating', Notes: 'Defaults to duration' },
  { Column: 'Target', Required: 'No', Format_Example: '60', Notes: 'Numeric target (minutes for duration, count for quantity)' },
  { Column: 'Unit', Required: 'No', Format_Example: 'mins, pages, reps', Notes: 'Unit label for quantity tasks' },
  { Column: 'Recurrence', Required: 'No', Format_Example: 'one_time, daily, weekdays, weekly', Notes: 'Defaults to one_time' },
  { Column: 'Description', Required: 'No', Format_Example: 'Chapter 4 notes', Notes: 'Optional task notes' },
];

export interface ParsedScheduleItem {
  task: Task;
  scheduledDate: string;
  selectedDays: string[];
}

export interface SkippedScheduleRow {
  rowNumber: number;
  reason: string;
}

export interface ParseScheduleResult {
  items: ParsedScheduleItem[];
  skippedRows: SkippedScheduleRow[];
  headerError?: string;
}

function normalizeHeaderKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, keyof ScheduleExcelRow> = {
  title: 'Title',
  task: 'Title',
  taskname: 'Title',
  name: 'Title',
  date: 'Date',
  scheduleddate: 'Date',
  day: 'Date',
  starttime: 'Start Time',
  start: 'Start Time',
  from: 'Start Time',
  endtime: 'End Time',
  end: 'End Time',
  to: 'End Time',
  category: 'Category',
  cat: 'Category',
  priority: 'Priority',
  measurement: 'Measurement',
  measurementtype: 'Measurement',
  type: 'Measurement',
  target: 'Target',
  goal: 'Target',
  plannedminutes: 'Target',
  unit: 'Unit',
  recurrence: 'Recurrence',
  repeat: 'Recurrence',
  description: 'Description',
  notes: 'Description',
  note: 'Description',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Normalizes Excel numeric time serials, HH:mm strings, or 12-hour AM/PM strings into "HH:mm".
 */
export function normalizeExcelTime(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const fraction = ((raw % 1) + 1) % 1;
    const totalMinutes = Math.round(fraction * 24 * 60) % 1440;
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // 12-hour format e.g. "6:30 AM", "12:05 pm", "9 AM"
  const ampmMatch = str.match(/^(\d{1,2})(?::(\d{1,2}))?(?::\d{1,2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    const period = ampmMatch[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (period === 'AM') {
      if (h === 12) h = 0;
    } else if (h !== 12) {
      h += 12;
    }
    return `${pad2(h)}:${pad2(m)}`;
  }

  // 24-hour format e.g. "06:00", "6:5", "18:30:00"
  const h24Match = str.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (h24Match) {
    const h = parseInt(h24Match[1], 10);
    const m = parseInt(h24Match[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return `${pad2(h)}:${pad2(m)}`;
  }

  return null;
}

/**
 * Normalizes Excel date serials, YYYY-MM-DD, or DD/MM/YYYY into "YYYY-MM-DD".
 */
export function normalizeExcelDate(raw: unknown, fallbackDate: string): string | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return fallbackDate;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1) {
    // Excel serial date epoch (1899-12-30 in UTC)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }

  const str = String(raw).trim();

  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return null;
  }

  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return null;
  }

  return null;
}

function normalizePriority(raw: unknown): TaskPriority {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'low' || val === 'medium' || val === 'high' || val === 'urgent') {
    return val;
  }
  return 'medium';
}

function normalizeMeasurement(raw: unknown): MeasurementType {
  const val = String(raw ?? '').trim().toLowerCase();
  if (
    val === 'quantity' ||
    val === 'duration' ||
    val === 'percentage' ||
    val === 'checklist' ||
    val === 'rating' ||
    val === 'binary'
  ) {
    return val;
  }
  return 'duration';
}

function normalizeRecurrence(raw: unknown): NonNullable<Task['recurrence']> {
  const val = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (val === 'daily' || val === 'weekdays' || val === 'weekly' || val === 'monthly' || val === 'one_time') {
    return val;
  }
  if (val === 'onetime' || val === 'once' || val === '') return 'one_time';
  return 'one_time';
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function resolveCategoryId(rawCategory: unknown, categories: Category[]): string {
  const name = String(rawCategory ?? '').trim().toLowerCase();
  if (name) {
    const exact = categories.find((c) => c.name.toLowerCase() === name || c.id.toLowerCase() === name);
    if (exact) return exact.id;
    const partial = categories.find((c) => c.name.toLowerCase().includes(name));
    if (partial) return partial.id;
  }
  return categories[0]?.id || 'cat_general';
}

/**
 * Parses an Excel (.xlsx/.xls) or CSV buffer into tasks ready to append without modifying existing tasks.
 */
export function parseScheduleWorkbook(
  bytes: Uint8Array,
  categories: Category[],
  fallbackDate: string,
  idPrefix = `task_xl_${Date.now()}`
): ParseScheduleResult {
  const wb = XLSX.read(bytes, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return { items: [], skippedRows: [], headerError: 'The selected file has no sheets.' };
  }

  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (rawRows.length === 0) {
    return {
      items: [],
      skippedRows: [],
      headerError: 'The spreadsheet is empty. Download the Sample Template to see the required headings.',
    };
  }

  // Map raw column keys to canonical headers
  const sampleKeys = Object.keys(rawRows[0]);
  const mappedFields = new Set<keyof ScheduleExcelRow>();
  for (const key of sampleKeys) {
    const alias = HEADER_ALIASES[normalizeHeaderKey(key)];
    if (alias) mappedFields.add(alias);
  }

  if (!mappedFields.has('Title') || !mappedFields.has('Start Time') || !mappedFields.has('End Time')) {
    return {
      items: [],
      skippedRows: [],
      headerError:
        'Missing required headings. Your sheet must include: Title, Start Time, and End Time (use the Sample Template for exact headings).',
    };
  }

  const items: ParsedScheduleItem[] = [];
  const skippedRows: SkippedScheduleRow[] = [];
  const weekDays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // 1-based + header row
    const canonical: Partial<Record<keyof ScheduleExcelRow, unknown>> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      const alias = HEADER_ALIASES[normalizeHeaderKey(k)];
      if (alias && (canonical[alias] === undefined || canonical[alias] === '')) {
        canonical[alias] = v;
      }
    }

    const title = String(canonical.Title ?? '').trim();
    if (!title) {
      // Skip completely blank trailing rows silently if all fields are empty
      const hasAnyValue = Object.values(canonical).some((v) => String(v ?? '').trim() !== '');
      if (hasAnyValue) {
        skippedRows.push({ rowNumber, reason: 'Missing Title' });
      }
      return;
    }

    const startTime = normalizeExcelTime(canonical['Start Time']);
    if (!startTime) {
      skippedRows.push({ rowNumber, reason: `Invalid Start Time ("${String(canonical['Start Time'] ?? '')}")` });
      return;
    }

    const endTime = normalizeExcelTime(canonical['End Time']);
    if (!endTime) {
      skippedRows.push({ rowNumber, reason: `Invalid End Time ("${String(canonical['End Time'] ?? '')}")` });
      return;
    }

    const scheduledDate = normalizeExcelDate(canonical.Date, fallbackDate);
    if (!scheduledDate) {
      skippedRows.push({ rowNumber, reason: `Invalid Date ("${String(canonical.Date ?? '')}")` });
      return;
    }

    const measurementType = normalizeMeasurement(canonical.Measurement);
    const rawTarget = Number(canonical.Target);
    const hasNumericTarget = canonical.Target !== '' && canonical.Target !== undefined && Number.isFinite(rawTarget) && rawTarget > 0;
    const diffMinutes = (() => {
      const s = timeToMinutes(startTime);
      const e = timeToMinutes(endTime);
      return e > s ? e - s : 1440 - s + e;
    })();

    const measurementConfig: Task['measurementConfig'] = {};
    if (measurementType === 'duration') {
      measurementConfig.plannedMinutes = hasNumericTarget ? rawTarget : diffMinutes || 60;
    } else if (measurementType === 'quantity') {
      measurementConfig.target = hasNumericTarget ? rawTarget : 1;
      measurementConfig.unit = String(canonical.Unit ?? '').trim() || 'items';
    } else if (measurementType === 'rating') {
      measurementConfig.maxRating = hasNumericTarget ? Math.min(10, Math.max(3, Math.round(rawTarget))) : 5;
    }

    const recurrence = normalizeRecurrence(canonical.Recurrence);
    const [y, m, d] = scheduledDate.split('-').map(Number);
    const dayKey = weekDays[new Date(y, m - 1, d).getDay()] || 'mon';
    const selectedDays =
      recurrence === 'daily'
        ? weekDays
        : recurrence === 'weekdays'
        ? ['mon', 'tue', 'wed', 'thu', 'fri']
        : recurrence === 'weekly'
        ? [dayKey]
        : [];

    const task: Task = {
      id: `${idPrefix}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      description: String(canonical.Description ?? '').trim(),
      categoryId: resolveCategoryId(canonical.Category, categories),
      priority: normalizePriority(canonical.Priority),
      measurementType,
      measurementConfig,
      scheduledStart: startTime,
      scheduledEnd: endTime,
      recurrence,
      lockApps: false,
      lockedApps: [],
    };

    items.push({ task, scheduledDate, selectedDays });
  });

  return { items, skippedRows };
}

/**
 * Builds an .xlsx workbook containing a Schedule sheet and a Format Guide sheet.
 */
export function buildScheduleWorkbookBytes(rows: ScheduleExcelRow[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const data = rows.length > 0 ? rows : SAMPLE_SCHEDULE_ROWS;

  const scheduleSheet = XLSX.utils.json_to_sheet(data, {
    header: [...SCHEDULE_EXCEL_HEADERS],
  });
  scheduleSheet['!cols'] = [
    { wch: 24 }, // Title
    { wch: 13 }, // Date
    { wch: 12 }, // Start Time
    { wch: 12 }, // End Time
    { wch: 14 }, // Category
    { wch: 10 }, // Priority
    { wch: 14 }, // Measurement
    { wch: 10 }, // Target
    { wch: 10 }, // Unit
    { wch: 12 }, // Recurrence
    { wch: 30 }, // Description
  ];
  XLSX.utils.book_append_sheet(wb, scheduleSheet, 'Schedule');

  const guideSheet = XLSX.utils.json_to_sheet(FORMAT_GUIDE_ROWS);
  guideSheet['!cols'] = [
    { wch: 15 },
    { wch: 10 },
    { wch: 38 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, guideSheet, 'Format Guide');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}
