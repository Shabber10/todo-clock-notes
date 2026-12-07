import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTimeToMinutes,
  formatMinutesToHHmm,
  addMinutesToHHmm,
  formatTimeDisplay,
  diffCalendarDays,
  getWeekStartsOn,
  getWeekdayLabels,
} from '../utils/timeUtils';
import { calculateProgress } from '../services/measurementService';
import {
  checkTaskAlarms,
  markAlarmTriggered,
  resetAlarmTrigger,
} from '../services/alarmService';
import {
  buildPersistedLockRules,
  computeCurrentlyEnforcedRules,
  parseOccurrenceTimestamp,
} from '../services/appLockLogic';
import { TaskOccurrence } from '../types';
import {
  buildScheduleWorkbookBytes,
  normalizeExcelDate,
  normalizeExcelTime,
  parseScheduleWorkbook,
  SAMPLE_SCHEDULE_ROWS,
} from '../services/excelScheduleLogic';
import {
  computeFocusBuddyState,
  formatRemainingCountdown,
  updateFocusStreakStats,
} from '../services/focusWellbeingLogic';

function makeOccurrence(overrides: Partial<TaskOccurrence> = {}): TaskOccurrence {
  return {
    id: 'occ_1',
    taskId: 'task_1',
    scheduledDate: '2026-11-11',
    scheduledStart: '10:00',
    scheduledEnd: '11:00',
    status: 'upcoming',
    progressPercentage: 0,
    actualData: {},
    actualDisplay: '0%',
    task: {
      id: 'task_1',
      title: 'Deep Work Block',
      description: '',
      categoryId: 'cat_1',
      priority: 'high',
      measurementType: 'duration',
      measurementConfig: { plannedMinutes: 60 },
      scheduledStart: '10:00',
      scheduledEnd: '11:00',
      recurrence: 'one_time',
    },
    ...overrides,
  };
}

describe('timeUtils', () => {
  it('parses HH:mm strings and clamps out-of-range values', () => {
    assert.equal(parseTimeToMinutes('00:00'), 0);
    assert.equal(parseTimeToMinutes('09:45'), 585);
    assert.equal(parseTimeToMinutes('23:59'), 1439);
    assert.equal(parseTimeToMinutes('99:99'), 23 * 60 + 59);
    assert.equal(parseTimeToMinutes(''), 0);
  });

  it('formats minutes with midnight rollover protection', () => {
    assert.equal(formatMinutesToHHmm(0), '00:00');
    assert.equal(formatMinutesToHHmm(1440), '00:00');
    assert.equal(formatMinutesToHHmm(-30), '23:30');
    assert.equal(addMinutesToHHmm('23:30', 60), '00:30');
  });

  it('formats display times in 12h and 24h formats', () => {
    assert.equal(formatTimeDisplay('00:05', '12h'), '12:05 AM');
    assert.equal(formatTimeDisplay('12:00', '12h'), '12:00 PM');
    assert.equal(formatTimeDisplay('14:05', '12h'), '2:05 PM');
    assert.equal(formatTimeDisplay('00:05', '24h'), '00:05');
    assert.equal(formatTimeDisplay('14:05', '24h'), '14:05');
  });

  it('computes calendar day differences safely across DST transitions', () => {
    assert.equal(diffCalendarDays('2026-11-11', '2026-11-11'), 0);
    assert.equal(diffCalendarDays('2026-03-07', '2026-03-09'), 2);
    assert.equal(diffCalendarDays('2026-10-31', '2026-11-02'), 2);
  });

  it('returns week start index and weekday labels per preference', () => {
    assert.equal(getWeekStartsOn('Monday'), 1);
    assert.equal(getWeekStartsOn('Sunday'), 0);
    assert.deepEqual(getWeekdayLabels('Monday').slice(0, 2), ['Mon', 'Tue']);
    assert.deepEqual(getWeekdayLabels('Sunday').slice(0, 2), ['Sun', 'Mon']);
  });
});

describe('measurementService', () => {
  it('computes quantity, duration, percentage, checklist, rating, and binary progress', () => {
    const qty = calculateProgress('quantity', { target: 10, unit: 'km' }, { actual: 5 });
    assert.equal(qty.progressPercentage, 50);
    assert.equal(qty.isCompleted, false);
    assert.equal(qty.normalizedDisplay, '5 / 10 km (50%)');

    const dur = calculateProgress('duration', { plannedMinutes: 60 }, { actualMinutes: 90 });
    assert.equal(dur.progressPercentage, 100);
    assert.equal(dur.isCompleted, true);

    const pct = calculateProgress('percentage', {}, { percentage: 120 });
    assert.equal(pct.progressPercentage, 100);
    assert.equal(pct.isCompleted, true);

    const chk = calculateProgress(
      'checklist',
      {},
      {
        subtasks: [
          { id: '1', title: 'A', weight: 1, completed: true },
          { id: '2', title: 'B', weight: 3, completed: false },
        ],
      }
    );
    assert.equal(chk.progressPercentage, 25);
    assert.equal(chk.isCompleted, false);

    const rat = calculateProgress('rating', { maxRating: 5 }, { rating: 4, markCompleted: true });
    assert.equal(rat.progressPercentage, 80);
    assert.equal(rat.isCompleted, true);

    const bin = calculateProgress('binary', {}, { completed: true });
    assert.equal(bin.progressPercentage, 100);
    assert.equal(bin.isCompleted, true);
  });
});

describe('alarmService', () => {
  afterEach(() => {
    mock.timers.reset();
  });

  it('respects master alarmEnabled toggle and per-stage switches', () => {
    mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 11, 9, 55, 0, 0).getTime() });
    const occ = makeOccurrence();

    assert.equal(checkTaskAlarms([occ], { alarmEnabled: false }), null);
    assert.equal(
      checkTaskAlarms([occ], { alarmEnabled: true, preStartAlarmEnabled: false, defaultReminderMins: 5 }),
      null
    );

    const alarm = checkTaskAlarms([occ], {
      alarmEnabled: true,
      preStartAlarmEnabled: true,
      defaultReminderMins: 5,
      timeFormat: '24h',
    });
    if (!alarm) {
      assert.fail('Expected pre_start alarm to trigger');
    }
    assert.equal(alarm.stage, 'pre_start');
    assert.ok(alarm.message.includes('10:00'));

    markAlarmTriggered(alarm.id);
    assert.equal(
      checkTaskAlarms([occ], { alarmEnabled: true, preStartAlarmEnabled: true, defaultReminderMins: 5 }),
      null
    );
    resetAlarmTrigger(alarm.id);
    assert.ok(
      checkTaskAlarms([occ], { alarmEnabled: true, preStartAlarmEnabled: true, defaultReminderMins: 5 })
    );
  });

  it('triggers start and wrap-up alarms with next-task detection', () => {
    const occ1 = makeOccurrence({ id: 'occ_a', scheduledStart: '10:00', scheduledEnd: '11:00' });
    const occ2 = makeOccurrence({
      id: 'occ_b',
      scheduledStart: '11:02',
      scheduledEnd: '11:30',
      task: { ...occ1.task, id: 'task_2', title: 'Standup Call' },
    });

    mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 11, 10, 0, 0, 0).getTime() });
    const startAlarm = checkTaskAlarms([occ1, occ2], { alarmEnabled: true, startAlarmEnabled: true });
    assert.equal(startAlarm?.stage, 'start');
    assert.equal(checkTaskAlarms([occ1, occ2], { alarmEnabled: true, startAlarmEnabled: false }), null);

    mock.timers.setTime(new Date(2026, 10, 11, 10, 55, 0, 0).getTime());
    const wrapAlarm = checkTaskAlarms([occ1, occ2], {
      alarmEnabled: true,
      wrapUpAlarmEnabled: true,
      timeFormat: '12h',
    });
    assert.equal(wrapAlarm?.stage, 'pre_end');
    assert.equal(wrapAlarm?.nextTaskTitle, 'Standup Call');
    assert.equal(wrapAlarm?.nextTaskTime, '11:02');
    assert.ok(wrapAlarm?.message.includes('11:02 AM'));
  });
});

describe('appLockLogic', () => {
  it('activates app lock rules only within scheduled window or during manual Pomodoro focus', () => {
    const baseOcc = makeOccurrence({
      id: 'occ_lock_1',
      scheduledDate: '2026-11-11',
      scheduledStart: '14:00',
      scheduledEnd: '15:00',
      task: {
        id: 'task_lock_1',
        title: 'Study Python',
        description: '',
        categoryId: 'cat_1',
        priority: 'high',
        measurementType: 'duration',
        measurementConfig: { plannedMinutes: 60 },
        scheduledStart: '14:00',
        scheduledEnd: '15:00',
        recurrence: 'one_time',
        lockApps: true,
        lockedApps: [
          { packageName: 'com.instagram.android', appName: 'Instagram' },
          { packageName: 'com.google.android.youtube', appName: 'YouTube' },
        ],
      },
    });

    const beforeMs = new Date(2026, 10, 11, 13, 45, 0, 0).getTime();
    const insideMs = new Date(2026, 10, 11, 14, 15, 0, 0).getTime();
    const afterMs = new Date(2026, 10, 11, 15, 0, 0, 0).getTime();

    assert.equal(buildPersistedLockRules([baseOcc], null, beforeMs).length, 1);
    assert.equal(computeCurrentlyEnforcedRules([baseOcc], null, beforeMs).length, 0);

    // Early manual Pomodoro focus activates enforcement even before 14:00
    const manualRules = computeCurrentlyEnforcedRules([baseOcc], 'occ_lock_1', beforeMs);
    assert.equal(manualRules.length, 1);
    assert.deepEqual(manualRules[0].lockedPackages, [
      'com.instagram.android',
      'com.google.android.youtube',
    ]);

    // Inside scheduled [14:00, 15:00) window
    const activeRules = computeCurrentlyEnforcedRules([baseOcc], null, insideMs);
    assert.equal(activeRules.length, 1);
    assert.equal(activeRules[0].packageAppNames['com.instagram.android'], 'Instagram');

    // Automatically expired once 15:00 arrives
    assert.equal(buildPersistedLockRules([baseOcc], null, afterMs).length, 0);
    assert.equal(computeCurrentlyEnforcedRules([baseOcc], null, afterMs).length, 0);
  });

  it('excludes completed, cancelled, disabled lockApps, and empty app selections', () => {
    const insideMs = new Date(2026, 10, 11, 10, 30, 0, 0).getTime();
    const lockedTask = makeOccurrence({
      id: 'occ_ok',
      task: {
        ...makeOccurrence().task!,
        lockApps: true,
        lockedApps: [{ packageName: 'com.facebook.katana', appName: 'Facebook' }],
      },
    });

    const completedOcc = { ...lockedTask, id: 'occ_done', status: 'completed' as const };
    const cancelledOcc = { ...lockedTask, id: 'occ_cancel', status: 'cancelled' as const };
    const disabledOcc = {
      ...lockedTask,
      id: 'occ_off',
      task: { ...lockedTask.task!, lockApps: false },
    };
    const emptyAppsOcc = {
      ...lockedTask,
      id: 'occ_empty',
      task: { ...lockedTask.task!, lockApps: true, lockedApps: [] },
    };

    const rules = computeCurrentlyEnforcedRules(
      [lockedTask, completedOcc, cancelledOcc, disabledOcc, emptyAppsOcc],
      null,
      insideMs
    );
    assert.equal(rules.length, 1);
    assert.equal(rules[0].occurrenceId, 'occ_ok');
  });

  it('handles overnight tasks crossing midnight', () => {
    const startTs = parseOccurrenceTimestamp('2026-11-11', '23:30');
    const overnightOcc = makeOccurrence({
      id: 'occ_night',
      scheduledDate: '2026-11-11',
      scheduledStart: '23:30',
      scheduledEnd: '01:00',
      task: {
        ...makeOccurrence().task!,
        scheduledStart: '23:30',
        scheduledEnd: '01:00',
        lockApps: true,
        lockedApps: [{ packageName: 'com.instagram.android', appName: 'Instagram' }],
      },
    });

    const afterMidnightMs = new Date(2026, 10, 12, 0, 15, 0, 0).getTime();
    assert.ok(startTs > 0);
    assert.equal(computeCurrentlyEnforcedRules([overnightOcc], null, afterMidnightMs).length, 1);
  });
});

describe('excelScheduleLogic', () => {
  it('normalizes 24h, 12h AM/PM, and Excel numeric fraction times', () => {
    assert.equal(normalizeExcelTime('6:05'), '06:05');
    assert.equal(normalizeExcelTime('6:30 AM'), '06:30');
    assert.equal(normalizeExcelTime('2:15 PM'), '14:15');
    assert.equal(normalizeExcelTime('12:00 AM'), '00:00');
    assert.equal(normalizeExcelTime(0.25), '06:00');
    assert.equal(normalizeExcelTime(0.75), '18:00');
    assert.equal(normalizeExcelTime('invalid'), null);
  });

  it('normalizes ISO, DD/MM/YYYY, and Excel serial dates', () => {
    assert.equal(normalizeExcelDate('2026-12-05', '2026-12-04'), '2026-12-05');
    assert.equal(normalizeExcelDate('05/12/2026', '2026-12-04'), '2026-12-05');
    assert.equal(normalizeExcelDate('', '2026-12-04'), '2026-12-04');
    assert.equal(normalizeExcelDate(46361, '2026-12-04'), '2026-12-05');
  });

  it('builds and parses sample Excel schedule workbook cleanly', () => {
    const bytes = buildScheduleWorkbookBytes(SAMPLE_SCHEDULE_ROWS);
    const categories = [
      { id: 'cat_study', name: 'Study', color: '#3B82F6', icon: 'book' },
      { id: 'cat_health', name: 'Health', color: '#10B981', icon: 'fitness' },
      { id: 'cat_personal', name: 'Personal', color: '#8B5CF6', icon: 'person' },
    ];
    const parsed = parseScheduleWorkbook(bytes, categories, '2026-12-04');
    assert.equal(parsed.headerError, undefined);
    assert.equal(parsed.skippedRows.length, 0);
    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.items[0].task.title, 'Morning DSA Practice');
    assert.equal(parsed.items[0].task.scheduledStart, '06:00');
    assert.equal(parsed.items[0].task.scheduledEnd, '07:30');
    assert.equal(parsed.items[0].task.categoryId, 'cat_study');
    assert.equal(parsed.items[0].task.recurrence, 'daily');
    assert.equal(parsed.items[2].task.measurementType, 'quantity');
    assert.equal(parsed.items[2].task.measurementConfig.target, 20);
  });

  it('rejects spreadsheets missing required headings', () => {
    const csv = new TextEncoder().encode('TaskName,Notes\nRead,Some note');
    const parsed = parseScheduleWorkbook(csv, [], '2026-12-04');
    assert.ok(parsed.headerError?.includes('Missing required headings'));
    assert.equal(parsed.items.length, 0);
  });
});

describe('focusWellbeingLogic', () => {
  it('increments focus streak across consecutive days and resets after gaps', () => {
    const base = {
      streakDays: 2,
      lastFocusDate: '2026-12-06',
      focusMinutesToday: 30,
      focusMinutesDate: '2026-12-06',
      totalFocusMinutes: 120,
      sessionsCompleted: 4,
    };

    const nextDay = updateFocusStreakStats(base, 25, '2026-12-07', '2026-12-06');
    assert.equal(nextDay.streakDays, 3);
    assert.equal(nextDay.focusMinutesToday, 25);
    assert.equal(nextDay.totalFocusMinutes, 145);
    assert.equal(nextDay.sessionsCompleted, 5);

    const sameDay = updateFocusStreakStats(nextDay, 15, '2026-12-07', '2026-12-06');
    assert.equal(sameDay.streakDays, 3);
    assert.equal(sameDay.focusMinutesToday, 40);

    const afterGap = updateFocusStreakStats(nextDay, 0, '2026-12-10', '2026-12-09');
    assert.equal(afterGap.streakDays, 0);
    assert.equal(afterGap.focusMinutesToday, 0);
  });

  it('formats countdowns and computes Focus Buddy mood', () => {
    assert.equal(formatRemainingCountdown(65_000, 0), '01:05');
    assert.equal(formatRemainingCountdown(1_000, 5_000), '00:00');

    const buddy = computeFocusBuddyState(
      {
        streakDays: 4,
        lastFocusDate: '2026-12-07',
        focusMinutesToday: 50,
        focusMinutesDate: '2026-12-07',
        totalFocusMinutes: 300,
        sessionsCompleted: 8,
      },
      3,
      '2026-12-07'
    );
    assert.equal(buddy.mood, 'energized');
    assert.equal(buddy.levelLabel, 'Focus Builder');
    assert.ok(buddy.message.includes('3 short-video traps'));
  });
});



