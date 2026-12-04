import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { format } from 'date-fns';
import * as db from '../database/db';
import {
  buildScheduleWorkbookBytes,
  parseScheduleWorkbook,
  SAMPLE_SCHEDULE_ROWS,
  ScheduleExcelRow,
  SkippedScheduleRow,
} from './excelScheduleLogic';

export interface ExcelImportSummary {
  canceled: boolean;
  fileName?: string;
  importedCount: number;
  skippedRows: SkippedScheduleRow[];
  headerError?: string;
}

async function writeAndShareWorkbook(fileName: string, bytes: Uint8Array, dialogTitle: string): Promise<void> {
  const outFile = new File(Paths.cache, fileName);
  if (outFile.exists) {
    outFile.delete();
  }
  outFile.create({ intermediates: true, overwrite: true });
  outFile.write(bytes);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(`Sharing is not available on this device. Saved to ${outFile.uri}`);
  }

  await Sharing.shareAsync(outFile.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle,
    UTI: 'com.microsoft.excel.xlsx',
  });
}

/**
 * Generates and shares a ready-to-edit Sample Excel (.xlsx) template with headings + example rows.
 */
export async function exportSampleExcelTemplate(): Promise<void> {
  const bytes = buildScheduleWorkbookBytes(SAMPLE_SCHEDULE_ROWS);
  await writeAndShareWorkbook(
    'ConsisTrack_Sample_Schedule.xlsx',
    bytes,
    'Save or Share ConsisTrack Sample Excel Template'
  );
}

/**
 * Exports all existing tasks and their timings from SQLite into an Excel (.xlsx) sheet.
 */
export async function exportCurrentTasksToExcel(): Promise<{ count: number }> {
  const records = db.getAllTasksForExportFromDb();
  const rows: ScheduleExcelRow[] = records.map(({ task, categoryName, scheduledDate }) => {
    const target =
      task.measurementType === 'duration'
        ? task.measurementConfig?.plannedMinutes ?? ''
        : task.measurementType === 'quantity'
        ? task.measurementConfig?.target ?? ''
        : task.measurementType === 'rating'
        ? task.measurementConfig?.maxRating ?? ''
        : '';

    return {
      Title: task.title,
      Date: scheduledDate,
      'Start Time': task.scheduledStart,
      'End Time': task.scheduledEnd,
      Category: categoryName,
      Priority: task.priority,
      Measurement: task.measurementType,
      Target: target,
      Unit: task.measurementConfig?.unit || '',
      Recurrence: task.recurrence || 'one_time',
      Description: task.description || '',
    };
  });

  const dateTag = format(new Date(), 'yyyy-MM-dd');
  const bytes = buildScheduleWorkbookBytes(rows);
  await writeAndShareWorkbook(
    `ConsisTrack_Schedule_${dateTag}.xlsx`,
    bytes,
    'Export ConsisTrack Schedule (.xlsx)'
  );
  return { count: records.length };
}

/**
 * Picks an Excel (.xlsx/.xls) or CSV file and appends its valid tasks without disturbing existing tasks.
 */
export async function importTasksFromExcelFile(fallbackDate: string): Promise<ExcelImportSummary> {
  const res = await DocumentPicker.getDocumentAsync({
    type: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'text/comma-separated-values',
      '*/*',
    ],
    copyToCacheDirectory: true,
  });

  if (res.canceled || !res.assets || res.assets.length === 0) {
    return { canceled: true, importedCount: 0, skippedRows: [] };
  }

  const asset = res.assets[0];
  const pickedFile = new File(asset.uri);
  const buffer = await pickedFile.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  const categories = db.getCategoriesFromDb();
  const parsed = parseScheduleWorkbook(bytes, categories, fallbackDate);

  if (parsed.headerError) {
    return {
      canceled: false,
      fileName: asset.name,
      importedCount: 0,
      skippedRows: [],
      headerError: parsed.headerError,
    };
  }

  for (const item of parsed.items) {
    db.insertNewTaskInDb(item.task, item.scheduledDate, item.selectedDays);
  }

  return {
    canceled: false,
    fileName: asset.name,
    importedCount: parsed.items.length,
    skippedRows: parsed.skippedRows,
  };
}
