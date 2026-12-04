import { format } from 'date-fns';
import { AppSettings, TaskOccurrence } from '../types';
import { formatTimeDisplay, parseTimeToMinutes } from '../utils/timeUtils';

export type AlarmStage = 'pre_start' | 'start' | 'pre_end';

export interface TaskAlarm {
  id: string;
  occurrence: TaskOccurrence;
  stage: AlarmStage;
  title: string;
  message: string;
  targetTime: string;
  nextTaskTitle?: string;
  nextTaskTime?: string;
}

// In-memory set to prevent duplicate triggers for the same alarm cycle
const triggeredAlarms = new Set<string>();

export function checkTaskAlarms(
  todayOccurrences: TaskOccurrence[],
  settings?: Partial<AppSettings>
): TaskAlarm | null {
  if (settings?.alarmEnabled === false) {
    return null;
  }

  const preStartEnabled = settings?.preStartAlarmEnabled !== false;
  const startEnabled = settings?.startAlarmEnabled !== false;
  const wrapUpEnabled = settings?.wrapUpAlarmEnabled !== false;
  const preStartLeadMins = settings?.defaultReminderMins && settings.defaultReminderMins > 0
    ? settings.defaultReminderMins
    : 5;
  const timeFmt = settings?.timeFormat || '12h';

  const now = new Date();
  const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();
  const todayStr = format(now, 'yyyy-MM-dd');

  // Filter today's occurrences that are not already completed or missed
  const activeOccs = todayOccurrences
    .filter(o => o.scheduledDate === todayStr && o.status !== 'completed' && o.status !== 'missed')
    .sort((a, b) => parseTimeToMinutes(a.scheduledStart) - parseTimeToMinutes(b.scheduledStart));

  for (let i = 0; i < activeOccs.length; i++) {
    const occ = activeOccs[i];
    if (!occ.scheduledStart || !occ.scheduledEnd) continue;

    const startMins = parseTimeToMinutes(occ.scheduledStart);
    const endMins = parseTimeToMinutes(occ.scheduledEnd);
    const startDisplay = formatTimeDisplay(occ.scheduledStart, timeFmt);
    const endDisplay = formatTimeDisplay(occ.scheduledEnd, timeFmt);

    // 1. Pre-Start Alarm: Configurable minutes before scheduled start
    const preStartMins = startMins - preStartLeadMins;
    const preStartId = `${occ.id}_pre_start_${occ.scheduledStart}_${preStartLeadMins}`;
    if (preStartEnabled && currentTotalMinutes === preStartMins && !triggeredAlarms.has(preStartId)) {
      return {
        id: preStartId,
        occurrence: occ,
        stage: 'pre_start',
        title: `Task Starts in ${preStartLeadMins} Minutes!`,
        message: `Next task "${occ.task.title}" is going to start in ${preStartLeadMins} mins (${startDisplay}).`,
        targetTime: occ.scheduledStart
      };
    }

    // 2. Start Alarm: At the exact scheduled start time
    const startId = `${occ.id}_start_${occ.scheduledStart}`;
    if (startEnabled && currentTotalMinutes === startMins && !triggeredAlarms.has(startId)) {
      return {
        id: startId,
        occurrence: occ,
        stage: 'start',
        title: 'Task Has Begun!',
        message: `It is time for "${occ.task.title}". Scheduled until ${endDisplay}.`,
        targetTime: occ.scheduledStart
      };
    }

    // 3. Pre-End Alarm: 5 minutes before completion / end
    const preEndMins = endMins - 5;
    const preEndId = `${occ.id}_pre_end_${occ.scheduledEnd}`;
    if (wrapUpEnabled && currentTotalMinutes === preEndMins && !triggeredAlarms.has(preEndId)) {
      // Check if there is an upcoming next task
      const nextOcc = activeOccs[i + 1];
      let nextTitle: string | undefined;
      let nextTime: string | undefined;
      let message = `Last 5 mins for "${occ.task.title}"! Wrap up your tasks before ${endDisplay}.`;

      if (nextOcc && nextOcc.scheduledStart) {
        const nextStartMins = parseTimeToMinutes(nextOcc.scheduledStart);
        if (nextStartMins - endMins <= 5) {
          nextTitle = nextOcc.task.title;
          nextTime = nextOcc.scheduledStart;
          const nextTimeDisplay = formatTimeDisplay(nextTime, timeFmt);
          message = `Last 5 mins for "${occ.task.title}"! Next task "${nextTitle}" is within 5 mins (${nextTimeDisplay}).`;
        }
      }

      return {
        id: preEndId,
        occurrence: occ,
        stage: 'pre_end',
        title: 'Last 5 Minutes!',
        message,
        targetTime: occ.scheduledEnd,
        nextTaskTitle: nextTitle,
        nextTaskTime: nextTime
      };
    }
  }

  return null;
}

export function markAlarmTriggered(alarmId: string) {
  triggeredAlarms.add(alarmId);
}

export function resetAlarmTrigger(alarmId: string) {
  triggeredAlarms.delete(alarmId);
}
