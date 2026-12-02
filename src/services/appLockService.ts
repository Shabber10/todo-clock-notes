import { NativeModules, Platform } from 'react-native';
import { LockedAppInfo, TaskOccurrence } from '../types';
import {
  buildPersistedLockRules,
  computeCurrentlyEnforcedRules,
  PersistedLockRule,
} from './appLockLogic';

export { buildPersistedLockRules, computeCurrentlyEnforcedRules, PersistedLockRule };

export interface InstalledAppEntry extends LockedAppInfo {
  iconBase64?: string;
}

export interface NativeAppLockStatus {
  accessibilityEnabled: boolean;
  activeRulesCount: number;
  configuredRulesCount: number;
}

const { NativeAppLockModule } = NativeModules;

export async function getInstalledApps(): Promise<InstalledAppEntry[]> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.getInstalledApps) {
    return [];
  }
  try {
    const apps = await NativeAppLockModule.getInstalledApps();
    if (!Array.isArray(apps)) return [];
    return apps.filter(
      (item): item is InstalledAppEntry =>
        Boolean(item && typeof item.packageName === 'string' && typeof item.appName === 'string')
    );
  } catch (e) {
    console.warn('[AppLockService] Failed to query installed apps:', e);
    return [];
  }
}

export async function isAccessibilityServiceEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.isAccessibilityEnabled) {
    return false;
  }
  try {
    return Boolean(await NativeAppLockModule.isAccessibilityEnabled());
  } catch {
    return false;
  }
}

export function openAccessibilitySettings(): void {
  if (Platform.OS === 'android' && NativeAppLockModule?.openAccessibilitySettings) {
    NativeAppLockModule.openAccessibilitySettings();
  }
}

export function openAppDetailsSettings(): void {
  if (Platform.OS === 'android' && NativeAppLockModule?.openAppDetailsSettings) {
    NativeAppLockModule.openAppDetailsSettings();
  }
}

export async function syncAppLocksForOccurrences(
  occurrences: TaskOccurrence[],
  activeFocusOccurrenceOrTaskId: string | null = null,
  nowMs: number = Date.now()
): Promise<PersistedLockRule[]> {
  const rules = buildPersistedLockRules(occurrences, activeFocusOccurrenceOrTaskId, nowMs);
  if (Platform.OS === 'android' && NativeAppLockModule?.syncActiveAppLocks) {
    try {
      await NativeAppLockModule.syncActiveAppLocks(JSON.stringify(rules));
    } catch (e) {
      console.warn('[AppLockService] Failed to sync app lock rules:', e);
    }
  }
  return rules;
}

export async function clearAllAppLocks(): Promise<void> {
  if (Platform.OS === 'android' && NativeAppLockModule?.clearAppLocks) {
    try {
      await NativeAppLockModule.clearAppLocks();
    } catch (e) {
      console.warn('[AppLockService] Failed to clear app locks:', e);
    }
  }
}

export async function clearQuickUnlockForTask(taskOrOccurrenceId: string): Promise<void> {
  if (!taskOrOccurrenceId) return;
  if (Platform.OS === 'android' && NativeAppLockModule?.clearQuickUnlockForTask) {
    try {
      await NativeAppLockModule.clearQuickUnlockForTask(taskOrOccurrenceId);
    } catch {
      // Ignore
    }
  }
}

export async function getActiveLockStatus(): Promise<NativeAppLockStatus> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.getActiveLockStatus) {
    return { accessibilityEnabled: false, activeRulesCount: 0, configuredRulesCount: 0 };
  }
  try {
    return await NativeAppLockModule.getActiveLockStatus();
  } catch {
    return { accessibilityEnabled: false, activeRulesCount: 0, configuredRulesCount: 0 };
  }
}

