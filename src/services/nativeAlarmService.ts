import { NativeModules, Platform } from 'react-native';
import { AppSettings, TaskOccurrence } from '../types';
import { formatTimeDisplay } from '../utils/timeUtils';

const { NativeAlarmModule } = NativeModules;

export interface NativeAlarmPayload {
  id: string;
  timeInMillis: number;
  title: string;
  message: string;
  stage: 'pre_start' | 'start' | 'pre_end';
  targetTime: string;
}

export const scheduleNativeAlarm = async (payload: NativeAlarmPayload): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return false;
  }
  try {
    return await NativeAlarmModule.scheduleAlarm(
      payload.id,
      payload.timeInMillis,
      payload.title,
      payload.message,
      payload.stage,
      payload.targetTime
    );
  } catch (error) {
    console.warn('[NativeAlarm] Failed to schedule alarm:', error);
    return false;
  }
};

export const cancelNativeAlarm = async (alarmId: string): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return false;
  }
  try {
    return await NativeAlarmModule.cancelAlarm(alarmId);
  } catch (error) {
    console.warn('[NativeAlarm] Failed to cancel alarm:', error);
    return false;
  }
};

export const cancelAllNativeAlarms = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return false;
  }
  try {
    return await NativeAlarmModule.cancelAllAlarms();
  } catch (error) {
    console.warn('[NativeAlarm] Failed to cancel all alarms:', error);
    return false;
  }
};

export const playCompletionChime = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule?.playCompletionChime) {
    return false;
  }
  try {
    return await NativeAlarmModule.playCompletionChime();
  } catch {
    return false;
  }
};

export const stopActiveNativeAlarm = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return false;
  }
  try {
    return await NativeAlarmModule.stopActiveAlarm();
  } catch (error) {
    console.warn('[NativeAlarm] Failed to stop active alarm:', error);
    return false;
  }
};

export const testLockScreenAlarm = async (
  delaySeconds = 5,
  title = 'Deep Focus Task',
  message = 'Your scheduled focus task begins now!'
): Promise<string | null> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return null;
  }
  try {
    return await NativeAlarmModule.testAlarm(title, message, delaySeconds);
  } catch (error) {
    console.warn('[NativeAlarm] Failed to trigger test alarm:', error);
    return null;
  }
};

export const cancelOccurrenceNativeAlarms = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule?.cancelOccurrenceAlarms) {
    return false;
  }
  try {
    return await NativeAlarmModule.cancelOccurrenceAlarms();
  } catch (error) {
    console.warn('[NativeAlarm] Failed to cancel occurrence alarms:', error);
    return false;
  }
};

export const checkCanScheduleExactAlarms = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule?.checkCanScheduleExactAlarms) {
    return true;
  }
  try {
    return await NativeAlarmModule.checkCanScheduleExactAlarms();
  } catch {
    return true;
  }
};

export const checkCanDrawOverlays = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule?.checkCanDrawOverlays) {
    return true;
  }
  try {
    return await NativeAlarmModule.checkCanDrawOverlays();
  } catch {
    return false;
  }
};

export const openExactAlarmSettings = (): void => {
  if (Platform.OS === 'android' && NativeAlarmModule?.openExactAlarmSettings) {
    NativeAlarmModule.openExactAlarmSettings();
  }
};

export const openOverlaySettings = (): void => {
  if (Platform.OS === 'android' && NativeAlarmModule?.openOverlaySettings) {
    NativeAlarmModule.openOverlaySettings();
  }
};

export const syncAlarmPreferences = async (settings: Partial<AppSettings>): Promise<boolean> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule?.setAlarmPreferences) {
    return false;
  }
  try {
    return await NativeAlarmModule.setAlarmPreferences(
      settings.vibrateEnabled !== false,
      settings.pauseAlarmMins || 10,
      settings.alarmSoundUri || ''
    );
  } catch (error) {
    console.warn('[NativeAlarm] Failed to sync alarm preferences:', error);
    return false;
  }
};

/**
 * Synchronizes today's task occurrences with Android's system AlarmManager.
 * Clears stale occurrence alarms first (preserving active 5s test alarms) and
 * schedules only enabled alarm stages.
 */
export const syncTodayOccurrencesToNativeAlarms = async (
  todayOccurrences: TaskOccurrence[],
  settings?: Partial<AppSettings>
): Promise<number> => {
  if (Platform.OS !== 'android' || !NativeAlarmModule) {
    return 0;
  }

  // Clear stale task occurrence alarms before rescheduling
  await cancelOccurrenceNativeAlarms();

  if (settings?.alarmEnabled === false) {
    return 0;
  }

  const preStartEnabled = settings?.preStartAlarmEnabled !== false;
  const startEnabled = settings?.startAlarmEnabled !== false;
  const wrapUpEnabled = settings?.wrapUpAlarmEnabled !== false;
  const preStartLeadMins = settings?.defaultReminderMins && settings.defaultReminderMins > 0
    ? settings.defaultReminderMins
    : 5;
  const timeFmt = settings?.timeFormat || '12h';

  const now = new Date();
  const currentMillis = now.getTime();
  let scheduledCount = 0;

  for (const occ of todayOccurrences) {
    if (occ.status === 'completed' || occ.status === 'missed') {
      continue;
    }

    const { task, scheduledStart, scheduledEnd } = occ;
    const startStr = scheduledStart || task?.scheduledStart;
    const endStr = scheduledEnd || task?.scheduledEnd;

    if (!startStr) continue;

    const [sh = 0, sm = 0] = startStr.split(':').map(Number);
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0, 0);
    const startMillis = startDate.getTime();
    const startDisplay = formatTimeDisplay(startStr, timeFmt);

    // 1. Pre-Start Alarm
    const preStartMillis = startMillis - preStartLeadMins * 60 * 1000;
    if (preStartEnabled && preStartMillis > currentMillis) {
      await scheduleNativeAlarm({
        id: `${occ.id}_pre_start`,
        timeInMillis: preStartMillis,
        title: `Upcoming: ${task.title}`,
        message: `Task starts in ${preStartLeadMins} minutes (${startDisplay}). Get ready!`,
        stage: 'pre_start',
        targetTime: startDisplay,
      });
      scheduledCount++;
    }

    // 2. Exact Start Alarm (At scheduledStart)
    if (startEnabled && startMillis > currentMillis) {
      await scheduleNativeAlarm({
        id: `${occ.id}_start`,
        timeInMillis: startMillis,
        title: task.title,
        message: `It is time for "${task.title}". Focus session is now active.`,
        stage: 'start',
        targetTime: startDisplay,
      });
      scheduledCount++;
    }

    // 3. Pre-End Wrap-Up Alarm (5 minutes before scheduledEnd)
    if (wrapUpEnabled && endStr) {
      const [eh = 0, em = 0] = endStr.split(':').map(Number);
      const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eh, em, 0, 0);
      const preEndMillis = endDate.getTime() - 5 * 60 * 1000;
      const endDisplay = formatTimeDisplay(endStr, timeFmt);
      if (preEndMillis > currentMillis) {
        await scheduleNativeAlarm({
          id: `${occ.id}_pre_end`,
          timeInMillis: preEndMillis,
          title: `Wrap Up: ${task.title}`,
          message: `Last 5 minutes! Scheduled end time is ${endDisplay}.`,
          stage: 'pre_end',
          targetTime: endDisplay,
        });
        scheduledCount++;
      }
    }
  }

  return scheduledCount;
};

