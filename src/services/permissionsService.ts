import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { checkCanDrawOverlays, checkCanScheduleExactAlarms } from './nativeAlarmService';
import {
  isAccessibilityServiceEnabled,
  openAccessibilitySettings,
  openAppDetailsSettings,
} from './appLockService';

export type PermissionCategory = 'mandatory' | 'feature';

export type PermissionId =
  | 'notifications'
  | 'exact_alarms'
  | 'accessibility_lock_apps'
  | 'display_overlay';

export interface PermissionStatusItem {
  id: PermissionId;
  name: string;
  category: PermissionCategory;
  featureTag: string;
  whyNeeded: string;
  isGranted: boolean;
  permanentlyDenied: boolean;
  settingsGuidance: string;
  iconName: 'notifications-outline' | 'alarm-outline' | 'lock-closed-outline' | 'layers-outline';
}

export interface PermissionsSnapshot {
  items: PermissionStatusItem[];
  allMandatoryGranted: boolean;
  allGranted: boolean;
}

const { NativeAlarmModule } = NativeModules;

function getAndroidSdkVersion(): number {
  if (Platform.OS !== 'android') return 0;
  return typeof Platform.Version === 'number'
    ? Platform.Version
    : parseInt(String(Platform.Version), 10) || 0;
}

export async function inspectPermissionsStatus(
  permanentlyDeniedIds: Partial<Record<PermissionId, boolean>> = {}
): Promise<PermissionsSnapshot> {
  if (Platform.OS !== 'android') {
    const items: PermissionStatusItem[] = [
      {
        id: 'notifications',
        name: 'Notifications',
        category: 'mandatory',
        featureTag: 'Core Reminders & Alarms',
        whyNeeded: 'Delivers scheduled task reminders and exact-time alerts.',
        isGranted: true,
        permanentlyDenied: false,
        settingsGuidance: 'Enable Notifications in system settings.',
        iconName: 'notifications-outline',
      },
      {
        id: 'exact_alarms',
        name: 'Alarms & Reminders',
        category: 'mandatory',
        featureTag: 'Exact Alarm Timing',
        whyNeeded: 'Wakes the device at the exact start time of scheduled tasks.',
        isGranted: true,
        permanentlyDenied: false,
        settingsGuidance: 'Enable Alarms & Reminders in Android settings.',
        iconName: 'alarm-outline',
      },
    ];
    return { items, allMandatoryGranted: true, allGranted: true };
  }

  const sdkVersion = getAndroidSdkVersion();

  let notifGranted = true;
  if (sdkVersion >= 33) {
    notifGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
    );
  }

  const [exactAlarmsGranted, accessibilityGranted, overlayGranted] = await Promise.all([
    checkCanScheduleExactAlarms(),
    isAccessibilityServiceEnabled(),
    checkCanDrawOverlays(),
  ]);

  const items: PermissionStatusItem[] = [
    {
      id: 'notifications',
      name: 'Notifications',
      category: 'mandatory',
      featureTag: 'Core Reminders & Alarms',
      whyNeeded:
        'Required to show upcoming task alerts, ongoing focus timers, and full-screen task alarms.',
      isGranted: notifGranted,
      permanentlyDenied: !notifGranted && Boolean(permanentlyDeniedIds.notifications),
      settingsGuidance:
        'Open Android App Settings > Notifications and turn on Allow notifications for ConsisTrack.',
      iconName: 'notifications-outline',
    },
    {
      id: 'exact_alarms',
      name: 'Alarms & Reminders',
      category: 'mandatory',
      featureTag: 'Exact Alarm Scheduling',
      whyNeeded:
        'Required so task alarms ring at the exact scheduled minute even when the phone is locked or idle.',
      isGranted: exactAlarmsGranted,
      permanentlyDenied: false,
      settingsGuidance:
        'Open Android Settings > Apps > ConsisTrack > Alarms & reminders and turn on Allow setting alarms.',
      iconName: 'alarm-outline',
    },
    {
      id: 'accessibility_lock_apps',
      name: 'App Lock Service (Accessibility)',
      category: 'feature',
      featureTag: 'Lock Apps Feature',
      whyNeeded:
        'Needed only if you enable Lock Apps on a task. Detects when you open a restricted app during focus hours without reading screen content.',
      isGranted: accessibilityGranted,
      permanentlyDenied: false,
      settingsGuidance:
        'If Android shows "Restricted setting": tap "Unlock Restricted Settings (App Info)" → tap ⋮ (top-right) → Allow restricted settings, then enable Use ConsisTrack.',
      iconName: 'lock-closed-outline',
    },
    {
      id: 'display_overlay',
      name: 'Display Over Other Apps',
      category: 'feature',
      featureTag: 'Alarms Over Active Apps',
      whyNeeded:
        'Optional: lets full-screen task alarms appear smoothly over other apps when you are actively using the phone.',
      isGranted: overlayGranted,
      permanentlyDenied: false,
      settingsGuidance:
        'If Android shows "Restricted setting": tap "Unlock Restricted Settings (App Info)" → tap ⋮ (top-right) → Allow restricted settings, then turn Display over other apps ON.',
      iconName: 'layers-outline',
    },
  ];

  const mandatoryItems = items.filter((item) => item.category === 'mandatory');
  const allMandatoryGranted = mandatoryItems.every((item) => item.isGranted);
  const allGranted = items.every((item) => item.isGranted);

  return {
    items,
    allMandatoryGranted,
    allGranted,
  };
}

export interface RequestPermissionResult {
  granted: boolean;
  permanentlyDenied: boolean;
}

export async function requestOrOpenPermission(
  id: PermissionId
): Promise<RequestPermissionResult> {
  if (Platform.OS !== 'android') {
    return { granted: true, permanentlyDenied: false };
  }

  if (id === 'notifications') {
    const sdkVersion = getAndroidSdkVersion();
    if (sdkVersion < 33) {
      return { granted: true, permanentlyDenied: false };
    }
    const alreadyGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
    );
    if (alreadyGranted) {
      return { granted: true, permanentlyDenied: false };
    }

    const res = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
    );
    if (res === PermissionsAndroid.RESULTS.GRANTED) {
      return { granted: true, permanentlyDenied: false };
    }
    if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return { granted: false, permanentlyDenied: true };
    }
    return { granted: false, permanentlyDenied: false };
  }

  if (id === 'exact_alarms') {
    if (NativeAlarmModule?.openExactAlarmSettings) {
      NativeAlarmModule.openExactAlarmSettings();
    } else {
      await Linking.openSettings();
    }
    const nowGranted = await checkCanScheduleExactAlarms();
    return { granted: nowGranted, permanentlyDenied: false };
  }

  if (id === 'accessibility_lock_apps') {
    openAccessibilitySettings();
    return { granted: await isAccessibilityServiceEnabled(), permanentlyDenied: false };
  }

  if (id === 'display_overlay') {
    if (NativeAlarmModule?.openOverlaySettings) {
      NativeAlarmModule.openOverlaySettings();
    } else {
      await Linking.openSettings();
    }
    return { granted: await checkCanDrawOverlays(), permanentlyDenied: false };
  }

  return { granted: false, permanentlyDenied: false };
}

export function openAndroidPermissionSettings(id: PermissionId): void {
  if (Platform.OS !== 'android') return;
  if (id === 'exact_alarms' && NativeAlarmModule?.openExactAlarmSettings) {
    NativeAlarmModule.openExactAlarmSettings();
    return;
  }
  if (id === 'accessibility_lock_apps') {
    openAccessibilitySettings();
    return;
  }
  if (id === 'display_overlay' && NativeAlarmModule?.openOverlaySettings) {
    NativeAlarmModule.openOverlaySettings();
    return;
  }
  openAppDetailsSettings();
}

export function openAppInfoSettings(): void {
  if (Platform.OS !== 'android') return;
  openAppDetailsSettings();
}

