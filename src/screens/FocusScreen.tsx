import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useApp } from '../context/AppContext';
import { LockedAppInfo } from '../types';
import { Palette } from '../theme/colors';
import { AppSelectionModal } from '../components/AppSelectionModal';
import { isAccessibilityServiceEnabled, openAccessibilitySettings } from '../services/appLockService';
import { openAppInfoSettings } from '../services/permissionsService';
import {
  computeFocusBuddyState,
  DEFAULT_SHORT_VIDEO_CONFIG,
  FocusBuddyStats,
  formatRemainingCountdown,
  ShortVideoBlockerConfig,
} from '../services/focusWellbeingLogic';
import {
  getFocusBuddyStats,
  getShortVideoBlockerStats,
  getStrictFocusStatus,
  recordFocusSessionMinutes,
  saveShortVideoBlockerConfig,
  startStrictFocusSession,
  StrictFocusStatus,
} from '../services/regainService';

const DURATION_PRESETS = [15, 25, 45, 60];

export const FocusScreen: React.FC = () => {
  const { settings, openPomodoro } = useApp();
  const isDark = settings.theme === 'dark';
  const accentColor = isDark ? Palette.neon.cyan : '#2563EB';
  const subtextColor = isDark ? '#94A3B8' : '#64748B';

  const [accessibilityEnabled, setAccessibilityEnabled] = useState<boolean>(false);
  const [shortsConfig, setShortsConfig] = useState<ShortVideoBlockerConfig>(DEFAULT_SHORT_VIDEO_CONFIG);
  const [blockedToday, setBlockedToday] = useState<number>(0);
  const [blockedTotal, setBlockedTotal] = useState<number>(0);
  const [buddyStats, setBuddyStats] = useState<FocusBuddyStats>(() => getFocusBuddyStats());

  const [selectedMinutes, setSelectedMinutes] = useState<number>(25);
  const [strictApps, setStrictApps] = useState<LockedAppInfo[]>([]);
  const [isAppPickerOpen, setIsAppPickerOpen] = useState<boolean>(false);
  const [strictStatus, setStrictStatus] = useState<StrictFocusStatus>({
    active: false,
    endTimeMillis: 0,
    title: '',
  });
  const [countdownText, setCountdownText] = useState<string>('00:00');

  const refreshState = useCallback(async () => {
    try {
      const [acc, stats, strict] = await Promise.all([
        isAccessibilityServiceEnabled(),
        getShortVideoBlockerStats(),
        getStrictFocusStatus(),
      ]);
      setAccessibilityEnabled(acc);
      setShortsConfig({
        blockYouTubeShorts: stats.blockYouTubeShorts,
        blockInstagramReels: stats.blockInstagramReels,
        blockSnapchatSpotlight: stats.blockSnapchatSpotlight,
        blockFacebookReels: stats.blockFacebookReels,
      });
      setBlockedToday(stats.blockedToday);
      setBlockedTotal(stats.blockedTotal);
      setStrictStatus(strict);
      setBuddyStats(getFocusBuddyStats());
    } catch (err) {
      console.warn('[FocusScreen] Failed to refresh state:', err);
    }
  }, []);

  useEffect(() => {
    refreshState();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshState();
      }
    });
    return () => sub.remove();
  }, [refreshState]);

  useEffect(() => {
    if (!strictStatus.active || strictStatus.endTimeMillis <= Date.now()) {
      setCountdownText('00:00');
      return;
    }
    const tick = () => {
      const now = Date.now();
      if (now >= strictStatus.endTimeMillis) {
        setStrictStatus({ active: false, endTimeMillis: 0, title: '' });
        setCountdownText('00:00');
      } else {
        setCountdownText(formatRemainingCountdown(strictStatus.endTimeMillis, now));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [strictStatus]);

  const handleToggleShortPlatform = async (
    key: keyof ShortVideoBlockerConfig,
    value: boolean
  ) => {
    const next = { ...shortsConfig, [key]: value };
    setShortsConfig(next);
    await saveShortVideoBlockerConfig(next);
    if (value && !accessibilityEnabled) {
      Alert.alert(
        'Enable Accessibility Service',
        'To block Reels & Shorts inside apps, enable ConsisTrack in Android Accessibility Settings.',
        [
          { text: 'Open Accessibility', onPress: openAccessibilitySettings },
          { text: 'Later', style: 'cancel' },
        ]
      );
    }
  };

  const handleStartStrictFocus = async () => {
    if (strictApps.length === 0) {
      Alert.alert(
        'Select Apps to Lock',
        'Choose at least one distracting app (e.g., Instagram, YouTube) before starting Strict Mode.',
        [{ text: 'Select Apps', onPress: () => setIsAppPickerOpen(true) }, { text: 'Cancel', style: 'cancel' }]
      );
      return;
    }
    if (!accessibilityEnabled) {
      Alert.alert(
        'Accessibility Required',
        'Enable ConsisTrack Accessibility Service so Strict Mode can block selected apps.',
        [{ text: 'Open Accessibility', onPress: openAccessibilitySettings }, { text: 'Cancel', style: 'cancel' }]
      );
      return;
    }

    const endMs = await startStrictFocusSession('Deep Focus', strictApps, selectedMinutes);
    const updatedBuddy = recordFocusSessionMinutes(selectedMinutes);
    setBuddyStats(updatedBuddy);
    setStrictStatus({
      active: true,
      endTimeMillis: endMs,
      title: 'Deep Focus (Strict Mode)',
    });
    Alert.alert(
      'Strict Mode Locked',
      `${strictApps.length} app(s) are locked for ${selectedMinutes} minutes. Strict Mode cannot be cancelled until the timer ends.`
    );
  };

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const buddy = computeFocusBuddyState(buddyStats, blockedToday, todayStr);

  return (
    <ScrollView
      style={[styles.container, isDark ? styles.darkBg : styles.lightBg]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, isDark ? styles.darkIconBox : styles.lightIconBox]}>
          <Ionicons name="shield-checkmark" size={22} color={accentColor} />
        </View>
        <View style={{ marginLeft: 12, flex: 1 }}>
          <Text style={[styles.mainTitle, isDark ? styles.darkText : styles.lightText]}>
            Focus & Wellbeing
          </Text>
          <Text style={[styles.subTitle, { color: subtextColor }]}>
            Reels/Shorts blocker, Strict Mode & Focus Buddy
          </Text>
        </View>
      </View>

      {/* 1. Offline Focus Buddy & Streaks Card */}
      <View style={[styles.glassCard, isDark ? styles.darkCard : styles.lightCard]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.titleIconRow}>
            <Ionicons
              name={buddy.mood === 'energized' ? 'flame' : buddy.mood === 'steady' ? 'sparkles' : 'rocket-outline'}
              size={18}
              color="#F59E0B"
              style={{ marginRight: 8 }}
            />
            <Text style={[styles.sectionTitle, isDark ? styles.darkText : styles.lightText]}>
              Focus Buddy
            </Text>
          </View>
          <View style={[styles.levelPill, { backgroundColor: isDark ? 'rgba(0, 240, 255, 0.14)' : '#EFF6FF' }]}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: accentColor }}>
              {buddy.levelLabel}
            </Text>
          </View>
        </View>

        <Text style={[styles.buddyHeadline, isDark ? styles.darkText : styles.lightText]}>
          {buddy.headline}
        </Text>
        <Text style={[styles.buddyMessage, { color: subtextColor }]}>
          {buddy.message}
        </Text>

        <View style={styles.statsGrid}>
          <View style={[styles.statBox, isDark ? styles.darkStatBox : styles.lightStatBox]}>
            <Text style={[styles.statValue, { color: '#F59E0B' }]}>{buddyStats.streakDays}d</Text>
            <Text style={[styles.statLabel, { color: subtextColor }]}>Focus Streak</Text>
          </View>
          <View style={[styles.statBox, isDark ? styles.darkStatBox : styles.lightStatBox]}>
            <Text style={[styles.statValue, { color: accentColor }]}>{buddyStats.focusMinutesToday}m</Text>
            <Text style={[styles.statLabel, { color: subtextColor }]}>Focused Today</Text>
          </View>
          <View style={[styles.statBox, isDark ? styles.darkStatBox : styles.lightStatBox]}>
            <Text style={[styles.statValue, { color: '#10B981' }]}>{blockedToday}</Text>
            <Text style={[styles.statLabel, { color: subtextColor }]}>Shorts Blocked</Text>
          </View>
        </View>
      </View>

      {/* 2. Reels & Shorts Blocker Card */}
      <View style={[styles.glassCard, isDark ? styles.darkCard : styles.lightCard]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.titleIconRow}>
            <Ionicons name="videocam-off-outline" size={18} color="#EF4444" style={{ marginRight: 8 }} />
            <Text style={[styles.sectionTitle, isDark ? styles.darkText : styles.lightText]}>
              Reels & Shorts Blocker
            </Text>
          </View>
          <View
            style={[
              styles.levelPill,
              { backgroundColor: accessibilityEnabled ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)' },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: accessibilityEnabled ? '#10B981' : '#D97706' }}>
              {accessibilityEnabled ? 'Service Active' : 'Needs Setup'}
            </Text>
          </View>
        </View>

        <Text style={[styles.helperText, { color: subtextColor }]}>
          Blocks addictive short-video feeds while keeping search, DMs, and regular videos usable. Total blocked: {blockedTotal}.
        </Text>

        {!accessibilityEnabled && (
          <View style={styles.setupBanner}>
            <Text style={[styles.setupText, { color: isDark ? '#FDE68A' : '#92400E' }]}>
              Enable ConsisTrack Accessibility Service to block Reels & Shorts automatically. If Android shows "Restricted setting", tap Unlock App Info → ⋮ → Allow restricted settings.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TouchableOpacity onPress={openAccessibilitySettings} style={[styles.smallBtn, { backgroundColor: '#2563EB' }]}>
                <Text style={styles.smallBtnText}>Open Accessibility</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={openAppInfoSettings} style={[styles.smallBtn, { backgroundColor: '#475569' }]}>
                <Text style={styles.smallBtnText}>Unlock App Info</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {[
          { key: 'blockYouTubeShorts' as const, label: 'YouTube Shorts', icon: 'logo-youtube' as const, color: '#EF4444' },
          { key: 'blockInstagramReels' as const, label: 'Instagram Reels', icon: 'logo-instagram' as const, color: '#EC4899' },
          { key: 'blockSnapchatSpotlight' as const, label: 'Snapchat Spotlight', icon: 'logo-snapchat' as const, color: '#F59E0B' },
          { key: 'blockFacebookReels' as const, label: 'Facebook Reels', icon: 'logo-facebook' as const, color: '#3B82F6' },
        ].map((item, idx, arr) => (
          <View
            key={item.key}
            style={[
              styles.toggleRow,
              idx === arr.length - 1 && { borderBottomWidth: 0 },
            ]}
          >
            <View style={styles.titleIconRow}>
              <Ionicons name={item.icon} size={19} color={item.color} style={{ marginRight: 10 }} />
              <Text style={[styles.rowLabel, isDark ? styles.darkText : styles.lightText]}>
                {item.label}
              </Text>
            </View>
            <Switch
              testID={`switch-${item.key}`}
              value={shortsConfig[item.key]}
              onValueChange={(val) => handleToggleShortPlatform(item.key, val)}
              trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </View>

      {/* 3. Timer-Locked Strict Focus Mode */}
      <View style={[styles.glassCard, isDark ? styles.darkCard : styles.lightCard, { marginBottom: 28 }]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.titleIconRow}>
            <Ionicons name="lock-closed-outline" size={18} color="#F59E0B" style={{ marginRight: 8 }} />
            <Text style={[styles.sectionTitle, isDark ? styles.darkText : styles.lightText]}>
              Timer-Locked Strict Mode
            </Text>
          </View>
          <TouchableOpacity onPress={() => openPomodoro(null)}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: accentColor }}>Open Pomodoro →</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.helperText, { color: subtextColor }]}>
          Lock distracting apps for a set duration. Once started, Strict Mode cannot be cancelled until the countdown ends.
        </Text>

        {strictStatus.active ? (
          <View style={[styles.activeStrictBox, { borderColor: '#F59E0B' }]}>
            <Ionicons name="lock-closed" size={24} color="#F59E0B" />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[styles.rowLabel, { fontWeight: '700' }, isDark ? styles.darkText : styles.lightText]}>
                Strict Mode Active (Locked)
              </Text>
              <Text style={{ fontSize: 12, color: subtextColor, marginTop: 2 }}>
                Time remaining: {countdownText}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.durationRow}>
              {DURATION_PRESETS.map((mins) => {
                const active = selectedMinutes === mins;
                return (
                  <TouchableOpacity
                    key={mins}
                    onPress={() => setSelectedMinutes(mins)}
                    style={[
                      styles.durationChip,
                      {
                        borderColor: active ? accentColor : (isDark ? '#334155' : '#CBD5E1'),
                        backgroundColor: active
                          ? (isDark ? 'rgba(0, 240, 255, 0.16)' : '#EFF6FF')
                          : 'transparent',
                      },
                    ]}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 13, color: active ? accentColor : subtextColor }}>
                      {mins}m
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              testID="btn-select-strict-apps"
              onPress={() => setIsAppPickerOpen(true)}
              style={[
                styles.pickAppsBtn,
                { borderColor: isDark ? '#334155' : '#CBD5E1' },
              ]}
            >
              <Ionicons name="apps-outline" size={18} color={accentColor} style={{ marginRight: 8 }} />
              <Text style={[styles.rowLabel, { flex: 1 }, isDark ? styles.darkText : styles.lightText]}>
                {strictApps.length > 0
                  ? `${strictApps.length} distracting app(s) selected`
                  : 'Select apps to lock during Strict Mode'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={subtextColor} />
            </TouchableOpacity>

            <TouchableOpacity
              testID="btn-start-strict-focus"
              onPress={handleStartStrictFocus}
              style={[styles.startStrictBtn, { backgroundColor: '#F59E0B' }]}
            >
              <Ionicons name="lock-closed" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.startStrictText}>
                Start {selectedMinutes}m Strict Focus Lock
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <AppSelectionModal
        visible={isAppPickerOpen}
        isDark={isDark}
        initialSelectedApps={strictApps}
        onSave={(apps) => {
          setStrictApps(apps);
          setIsAppPickerOpen(false);
        }}
        onCancel={() => setIsAppPickerOpen(false)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 40 },
  lightBg: { backgroundColor: '#F4F7FB' },
  darkBg: { backgroundColor: '#080C16' },
  lightText: { color: '#0F172A' },
  darkText: { color: '#F8FAFC' },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, paddingHorizontal: 4 },
  headerIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  lightIconBox: { backgroundColor: 'rgba(37, 99, 235, 0.1)', borderColor: 'rgba(37, 99, 235, 0.25)' },
  darkIconBox: { backgroundColor: 'rgba(0, 240, 255, 0.12)', borderColor: 'rgba(0, 240, 255, 0.3)' },
  mainTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  subTitle: { fontSize: 12, marginTop: 2 },
  glassCard: { borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1.2 },
  lightCard: { backgroundColor: Palette.glass.light, borderColor: Palette.glass.lightBorder },
  darkCard: { backgroundColor: Palette.glass.dark, borderColor: Palette.glass.darkBorder },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  titleIconRow: { flexDirection: 'row', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  levelPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  buddyHeadline: { fontSize: 17, fontWeight: '800', marginTop: 4 },
  buddyMessage: { fontSize: 12.5, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center' },
  lightStatBox: { backgroundColor: '#F1F5F9' },
  darkStatBox: { backgroundColor: 'rgba(255,255,255,0.05)' },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  helperText: { fontSize: 12, lineHeight: 17, marginBottom: 10 },
  setupBanner: { backgroundColor: 'rgba(245, 158, 11, 0.12)', borderRadius: 12, padding: 10, marginBottom: 10 },
  setupText: { fontSize: 11.5, lineHeight: 16 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  smallBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.14)',
  },
  rowLabel: { fontSize: 14, fontWeight: '500' },
  durationRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  durationChip: { flex: 1, paddingVertical: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  pickAppsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 10,
  },
  startStrictBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 12,
  },
  startStrictText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  activeStrictBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: 14,
    padding: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
  },
});
