import { NativeModules, Platform } from 'react-native';
import { LockedAppInfo } from '../types';
import * as db from '../database/db';
import {
  DEFAULT_SHORT_VIDEO_CONFIG,
  FocusBuddyStats,
  ShortVideoBlockerConfig,
  ShortVideoBlockerStats,
} from './focusWellbeingLogic';

const { NativeAppLockModule } = NativeModules;

export interface StrictFocusStatus {
  active: boolean;
  endTimeMillis: number;
  title: string;
}

export async function getShortVideoBlockerStats(): Promise<ShortVideoBlockerStats> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.getShortVideoBlockerStats) {
    return {
      ...DEFAULT_SHORT_VIDEO_CONFIG,
      blockedToday: 0,
      blockedTotal: 0,
    };
  }
  try {
    const res = await NativeAppLockModule.getShortVideoBlockerStats();
    return {
      blockYouTubeShorts: Boolean(res?.blockYouTubeShorts),
      blockInstagramReels: Boolean(res?.blockInstagramReels),
      blockSnapchatSpotlight: Boolean(res?.blockSnapchatSpotlight),
      blockFacebookReels: Boolean(res?.blockFacebookReels),
      blockedToday: Number(res?.blockedToday || 0),
      blockedTotal: Number(res?.blockedTotal || 0),
    };
  } catch {
    return {
      ...DEFAULT_SHORT_VIDEO_CONFIG,
      blockedToday: 0,
      blockedTotal: 0,
    };
  }
}

export async function saveShortVideoBlockerConfig(config: ShortVideoBlockerConfig): Promise<void> {
  db.updateSettingInDb('shortVideoBlockerConfig', JSON.stringify(config));
  if (Platform.OS !== 'android' || !NativeAppLockModule?.setShortVideoBlockerConfig) {
    return;
  }
  try {
    await NativeAppLockModule.setShortVideoBlockerConfig(JSON.stringify(config));
  } catch (err) {
    console.warn('[RegainService] Failed to sync short-video blocker config:', err);
  }
}

export async function startStrictFocusSession(
  title: string,
  lockedApps: LockedAppInfo[],
  durationMinutes: number
): Promise<number> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.startStrictFocusSession) {
    return Date.now() + durationMinutes * 60_000;
  }
  const endMillis = await NativeAppLockModule.startStrictFocusSession(
    title,
    JSON.stringify(lockedApps),
    durationMinutes
  );
  return Number(endMillis || Date.now() + durationMinutes * 60_000);
}

export async function getStrictFocusStatus(): Promise<StrictFocusStatus> {
  if (Platform.OS !== 'android' || !NativeAppLockModule?.getStrictFocusStatus) {
    return { active: false, endTimeMillis: 0, title: '' };
  }
  try {
    const res = await NativeAppLockModule.getStrictFocusStatus();
    return {
      active: Boolean(res?.active),
      endTimeMillis: Number(res?.endTimeMillis || 0),
      title: String(res?.title || ''),
    };
  } catch {
    return { active: false, endTimeMillis: 0, title: '' };
  }
}

export function getFocusBuddyStats(): FocusBuddyStats {
  return db.getFocusBuddyStatsFromDb();
}

export function recordFocusSessionMinutes(minutes: number): FocusBuddyStats {
  return db.recordFocusMinutesInDb(minutes);
}
