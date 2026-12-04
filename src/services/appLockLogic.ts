import { TaskOccurrence } from '../types';

export interface PersistedLockRule {
  taskId: string;
  occurrenceId: string;
  taskTitle: string;
  startTimeMillis: number;
  endTimeMillis: number;
  manualFocusActive: boolean;
  lockedPackages: string[];
  packageAppNames: Record<string, string>;
}

/**
 * Parses a YYYY-MM-DD date string and HH:mm time string into a local epoch timestamp (ms).
 */
export function parseOccurrenceTimestamp(dateStr: string, timeStr: string): number {
  if (!dateStr || !timeStr) return 0;
  const dateParts = dateStr.split('-').map((n) => parseInt(n, 10));
  const timeParts = timeStr.split(':').map((n) => parseInt(n, 10));
  if (dateParts.length !== 3 || dateParts.some((n) => Number.isNaN(n))) {
    return 0;
  }
  const [year, month, day] = dateParts;
  const hours = !Number.isNaN(timeParts[0]) ? Math.min(23, Math.max(0, timeParts[0])) : 0;
  const mins = !Number.isNaN(timeParts[1]) ? Math.min(59, Math.max(0, timeParts[1])) : 0;
  return new Date(year, month - 1, day, hours, mins, 0, 0).getTime();
}

/**
 * Builds all non-expired, non-completed, non-cancelled lock rules for persistence in native storage
 * so the AccessibilityService can continue enforcing scheduled windows even if the app closes.
 */
export function buildPersistedLockRules(
  occurrences: TaskOccurrence[],
  activeFocusOccurrenceOrTaskId: string | null = null,
  nowMs: number = Date.now()
): PersistedLockRule[] {
  const rules: PersistedLockRule[] = [];

  for (const occ of occurrences) {
    if (occ.status === 'completed' || occ.status === 'cancelled') {
      continue;
    }

    const task = occ.task;
    if (!task || !task.lockApps || !Array.isArray(task.lockedApps) || task.lockedApps.length === 0) {
      continue;
    }

    const startTimeMillis = parseOccurrenceTimestamp(occ.scheduledDate, occ.scheduledStart);
    let endTimeMillis = parseOccurrenceTimestamp(occ.scheduledDate, occ.scheduledEnd);
    if (startTimeMillis > 0 && endTimeMillis > 0 && endTimeMillis < startTimeMillis) {
      // Handle overnight tasks crossing midnight (e.g. 23:00 -> 01:00)
      endTimeMillis += 24 * 60 * 60 * 1000;
    }

    const manualFocusActive =
      Boolean(activeFocusOccurrenceOrTaskId) &&
      (activeFocusOccurrenceOrTaskId === occ.id || activeFocusOccurrenceOrTaskId === occ.taskId);

    // Prune already-expired rules unless the user explicitly started manual focus for them
    if (!manualFocusActive && endTimeMillis > 0 && nowMs >= endTimeMillis) {
      continue;
    }

    const lockedPackages: string[] = [];
    const packageAppNames: Record<string, string> = {};
    for (const app of task.lockedApps) {
      const pkg = app.packageName?.trim();
      if (!pkg || packageAppNames[pkg]) continue;
      lockedPackages.push(pkg);
      packageAppNames[pkg] = app.appName?.trim() || pkg;
    }

    if (lockedPackages.length === 0) {
      continue;
    }

    rules.push({
      taskId: occ.id,
      occurrenceId: occ.id,
      taskTitle: task.title || 'Active Task',
      startTimeMillis,
      endTimeMillis,
      manualFocusActive,
      lockedPackages,
      packageAppNames,
    });
  }

  return rules;
}

/**
 * Returns only the rules whose app blocking is currently active right now at `nowMs`.
 */
export function computeCurrentlyEnforcedRules(
  occurrences: TaskOccurrence[],
  activeFocusOccurrenceOrTaskId: string | null = null,
  nowMs: number = Date.now()
): PersistedLockRule[] {
  return buildPersistedLockRules(occurrences, activeFocusOccurrenceOrTaskId, nowMs).filter((rule) => {
    if (rule.manualFocusActive) return true;
    return (
      rule.startTimeMillis > 0 &&
      rule.endTimeMillis > rule.startTimeMillis &&
      nowMs >= rule.startTimeMillis &&
      nowMs < rule.endTimeMillis
    );
  });
}

