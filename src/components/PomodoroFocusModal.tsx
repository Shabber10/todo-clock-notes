import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  StatusBar,
  Platform,
  Vibration,
  Alert
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { TaskOccurrence } from '../types';
import { Palette } from '../theme/colors';
import { ClayButton } from './ClayButton';
import { useApp } from '../context/AppContext';
import * as db from '../database/db';
import { playCompletionChime } from '../services/nativeAlarmService';
import { clearQuickUnlockForTask } from '../services/appLockService';
import { recordFocusSessionMinutes } from '../services/regainService';

interface PomodoroFocusModalProps {
  visible: boolean;
  occurrence: TaskOccurrence | null;
  onClose: () => void;
}

type PomodoroMode = 'focus' | 'short_break' | 'long_break';

const MODE_DURATIONS: Record<PomodoroMode, number> = {
  focus: 25 * 60,
  short_break: 5 * 60,
  long_break: 15 * 60,
};

const AMBIENT_SOUNDS = [
  { id: 'none', label: 'Mute', icon: 'volume-mute-outline' as const },
  { id: 'rain', label: 'Rain', icon: 'rainy-outline' as const },
  { id: 'whitenoise', label: 'White Noise', icon: 'radio-outline' as const },
  { id: 'forest', label: 'Forest', icon: 'leaf-outline' as const },
  { id: 'zen', label: 'Zen Bell', icon: 'notifications-outline' as const },
];

export const PomodoroFocusModal: React.FC<PomodoroFocusModalProps> = ({
  visible,
  occurrence,
  onClose,
}) => {
  const { settings, refreshData, setActiveFocusTaskId } = useApp();
  const isDark = settings.theme === 'dark';

  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [timeLeft, setTimeLeft] = useState<number>(MODE_DURATIONS.focus);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completedSessions, setCompletedSessions] = useState<number>(0);
  const [selectedAmbient, setSelectedAmbient] = useState<string>('none');
  const [strictModeEnabled, setStrictModeEnabled] = useState<boolean>(false);

  const isStrictLocked = strictModeEnabled && isRunning && mode === 'focus' && timeLeft > 0;

  const totalDuration = MODE_DURATIONS[mode];
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (visible && isRunning && mode === 'focus' && occurrence) {
      clearQuickUnlockForTask(occurrence.id);
      setActiveFocusTaskId(occurrence.id);
    } else {
      setActiveFocusTaskId(null);
    }
    return () => setActiveFocusTaskId(null);
  }, [visible, isRunning, mode, occurrence, setActiveFocusTaskId]);

  // Sync / Reset on open
  useEffect(() => {
    if (visible) {
      setMode('focus');
      setTimeLeft(MODE_DURATIONS.focus);
      setIsRunning(false);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRunning(false);
    }
  }, [visible]);

  // Timer loop
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, mode]);

  // Trigger session completion outside state updater to avoid nested setState during render/commit
  useEffect(() => {
    if (isRunning && timeLeft <= 0) {
      handleSessionComplete();
    }
  }, [isRunning, timeLeft]);

  const handleSessionComplete = () => {
    setIsRunning(false);
    if (settings.vibrateEnabled !== false) {
      Vibration.vibrate([0, 500, 200, 500]);
    }
    if (settings.completionSound !== false) {
      playCompletionChime();
    }

    if (mode === 'focus') {
      const nextCount = completedSessions + 1;
      setCompletedSessions(nextCount);
      const addedMinutes = Math.round(MODE_DURATIONS.focus / 60);
      recordFocusSessionMinutes(addedMinutes);

      // Record focus minutes into active task if present
      if (occurrence) {
        const currentMins = occurrence.actualData?.actualMinutes ? Number(occurrence.actualData.actualMinutes) : 0;
        const newTotalMins = currentMins + addedMinutes;
        db.saveOccurrenceProgressInDb(
          occurrence.id,
          Math.min(100, (occurrence.progressPercentage || 0) + 25),
          { ...occurrence.actualData, actualMinutes: newTotalMins },
          `${newTotalMins}m focused`,
          'in_progress'
        );
        refreshData();
      }

      // Switch to long break after 4 sessions, otherwise short break
      if (nextCount % 4 === 0) {
        setMode('long_break');
        setTimeLeft(MODE_DURATIONS.long_break);
      } else {
        setMode('short_break');
        setTimeLeft(MODE_DURATIONS.short_break);
      }
    } else {
      // Break finished -> back to focus
      setMode('focus');
      setTimeLeft(MODE_DURATIONS.focus);
    }
  };

  const notifyStrictLock = () => {
    Alert.alert(
      'Strict Mode Locked',
      `Your focus timer is locked for ${timeDisplay} remaining. Complete the session to unlock.`
    );
  };

  const handleRequestClose = () => {
    if (isStrictLocked) {
      notifyStrictLock();
      return;
    }
    onClose();
  };

  const handleModeSwitch = (newMode: PomodoroMode) => {
    if (isStrictLocked) {
      notifyStrictLock();
      return;
    }
    setIsRunning(false);
    setMode(newMode);
    setTimeLeft(MODE_DURATIONS[newMode]);
  };

  const handleReset = () => {
    if (isStrictLocked) {
      notifyStrictLock();
      return;
    }
    setIsRunning(false);
    setTimeLeft(MODE_DURATIONS[mode]);
  };

  const handleMarkTaskCompleted = () => {
    if (occurrence) {
      db.saveOccurrenceProgressInDb(
        occurrence.id,
        100,
        { ...occurrence.actualData, completed: true },
        'Completed in Focus Mode',
        'completed'
      );
      refreshData();
    }
    setIsRunning(false);
    onClose();
  };

  // SVG circular progress calculation
  const ringSize = 220;
  const strokeWidth = 10;
  const center = ringSize / 2;
  const radius = center - strokeWidth / 2;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = totalDuration > 0 ? (totalDuration - timeLeft) / totalDuration : 0;
  const strokeDashoffset = circumference - (circumference * progressRatio);

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const timeDisplay = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const taskTitle = occurrence?.task?.title || 'Deep Work Session';
  const categoryName = occurrence?.task?.category?.name || 'Focus';
  const categoryColor = occurrence?.task?.category?.color || Palette.neon.cyan;

  const modeAccent = mode === 'focus' ? Palette.neon.cyan : (mode === 'short_break' ? Palette.neon.emeraldBright : Palette.neon.violetBright);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={handleRequestClose}
    >
      <View style={[styles.overlay, isDark ? styles.darkOverlay : styles.lightOverlay]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

        {/* Top Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            testID="btn-close-pomodoro"
            accessibilityLabel="Close Pomodoro Focus"
            accessibilityRole="button"
            onPress={handleRequestClose}
            style={[styles.iconButton, isDark ? styles.darkPill : styles.lightPill]}
          >
            <Ionicons name={isStrictLocked ? "lock-closed" : "close"} size={20} color={isStrictLocked ? '#F59E0B' : (isDark ? '#94A3B8' : '#64748B')} />
          </TouchableOpacity>

          <View style={styles.sessionCounterBadge}>
            <Ionicons name="timer" size={14} color={modeAccent} />
            <Text style={[styles.sessionCounterText, { color: modeAccent }]}>
              Session {completedSessions + 1} • {completedSessions} Done
            </Text>
          </View>

          <View style={{ width: 36 }} />
        </View>

        {/* Task Context Card */}
        <View style={[styles.taskCard, isDark ? styles.darkTaskCard : styles.lightTaskCard]}>
          <View style={[styles.categoryBadge, { backgroundColor: `${categoryColor}22`, borderColor: categoryColor }]}>
            <Text style={[styles.categoryText, { color: categoryColor }]}>{categoryName}</Text>
          </View>
          <Text style={[styles.taskTitle, isDark ? styles.darkText : styles.lightText]} numberOfLines={1}>
            {taskTitle}
          </Text>
        </View>

        {/* Mode Selector Segmented Tabs */}
        <View style={[styles.modeTabsRow, isDark ? styles.darkTabsBg : styles.lightTabsBg]}>
          <TouchableOpacity
            onPress={() => handleModeSwitch('focus')}
            style={[styles.modeTab, mode === 'focus' && { backgroundColor: Palette.neon.cyan }]}
          >
            <Text style={[styles.modeTabText, mode === 'focus' ? styles.activeTabText : (isDark ? styles.darkSub : styles.lightSub)]}>
              Focus 25m
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleModeSwitch('short_break')}
            style={[styles.modeTab, mode === 'short_break' && { backgroundColor: Palette.neon.emeraldBright }]}
          >
            <Text style={[styles.modeTabText, mode === 'short_break' ? styles.activeTabText : (isDark ? styles.darkSub : styles.lightSub)]}>
              Break 5m
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleModeSwitch('long_break')}
            style={[styles.modeTab, mode === 'long_break' && { backgroundColor: Palette.neon.violetBright }]}
          >
            <Text style={[styles.modeTabText, mode === 'long_break' ? styles.activeTabText : (isDark ? styles.darkSub : styles.lightSub)]}>
              Long 15m
            </Text>
          </TouchableOpacity>
        </View>

        {/* Circular Progress Countdown Dial */}
        <View style={styles.dialContainer}>
          <Svg width={ringSize} height={ringSize}>
            <Defs>
              <LinearGradient id="pomodoroGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={modeAccent} />
                <Stop offset="100%" stopColor="#2563EB" />
              </LinearGradient>
            </Defs>
            <Circle
              stroke={isDark ? 'rgba(51, 65, 85, 0.4)' : '#E2E8F0'}
              fill="none"
              cx={center}
              cy={center}
              r={radius}
              strokeWidth={strokeWidth}
            />
            <Circle
              stroke="url(#pomodoroGrad)"
              fill="none"
              cx={center}
              cy={center}
              r={radius}
              strokeWidth={strokeWidth}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              rotation="-90"
              origin={`${center}, ${center}`}
            />
          </Svg>

          {/* Digital Time Centerpiece */}
          <View style={styles.timeCenter}>
            <Text style={[styles.digitalTime, isDark ? styles.darkText : styles.lightText]}>
              {timeDisplay}
            </Text>
            <Text style={[styles.modeLabel, { color: modeAccent }]}>
              {mode === 'focus' ? 'DEEP FOCUS' : 'REST & RECHARGE'}
            </Text>
          </View>
        </View>

        {/* Ambient Noise Selector */}
        <View style={styles.ambientRow}>
          {AMBIENT_SOUNDS.map(sound => {
            const isSelected = selectedAmbient === sound.id;
            return (
              <TouchableOpacity
                key={sound.id}
                onPress={() => setSelectedAmbient(sound.id)}
                style={[
                  styles.ambientChip,
                  isSelected ? (isDark ? styles.darkAmbientSelected : styles.lightAmbientSelected) : (isDark ? styles.darkAmbient : styles.lightAmbient)
                ]}
              >
                <Ionicons
                  name={sound.icon}
                  size={14}
                  color={isSelected ? (isDark ? Palette.neon.cyan : '#2563EB') : (isDark ? '#64748B' : '#94A3B8')}
                />
                <Text
                  style={[
                    styles.ambientLabel,
                    isSelected ? (isDark ? { color: Palette.neon.cyan } : { color: '#2563EB' }) : (isDark ? styles.darkSub : styles.lightSub)
                  ]}
                >
                  {sound.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Strict Mode Toggle Pill */}
        {mode === 'focus' && (
          <TouchableOpacity
            testID="btn-toggle-pomodoro-strict"
            accessibilityLabel="Toggle Strict Mode"
            accessibilityRole="button"
            onPress={() => {
              if (isStrictLocked) {
                notifyStrictLock();
                return;
              }
              setStrictModeEnabled(!strictModeEnabled);
            }}
            style={[
              styles.ambientChip,
              {
                marginBottom: 14,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderColor: strictModeEnabled ? '#F59E0B' : (isDark ? '#334155' : '#CBD5E1'),
                backgroundColor: strictModeEnabled
                  ? 'rgba(245, 158, 11, 0.14)'
                  : (isDark ? 'rgba(255,255,255,0.04)' : '#F1F5F9'),
              },
            ]}
          >
            <Ionicons
              name={strictModeEnabled ? 'lock-closed' : 'lock-open-outline'}
              size={14}
              color={strictModeEnabled ? '#F59E0B' : (isDark ? '#94A3B8' : '#64748B')}
            />
            <Text
              style={[
                styles.ambientLabel,
                { color: strictModeEnabled ? '#F59E0B' : (isDark ? '#94A3B8' : '#64748B') },
              ]}
            >
              {isStrictLocked
                ? 'Strict Mode Active (Locked)'
                : strictModeEnabled
                ? 'Strict Mode: Lock Until Timer Ends'
                : 'Strict Mode: Off'}
            </Text>
          </TouchableOpacity>
        )}

        {/* Action Controls */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            testID="btn-reset-pomodoro"
            accessibilityLabel="Reset Timer"
            accessibilityRole="button"
            onPress={handleReset}
            style={[styles.secondaryActionBtn, isDark ? styles.darkSecondaryBtn : styles.lightSecondaryBtn]}
          >
            <Ionicons name="refresh" size={20} color={isDark ? '#94A3B8' : '#64748B'} />
          </TouchableOpacity>

          {/* Primary Play / Pause Clay Button */}
          <ClayButton
            testID="btn-toggle-pomodoro-timer"
            accessibilityLabel={isRunning ? "Pause Focus Timer" : "Start Focus Timer"}
            onPress={() => {
              if (isStrictLocked) {
                notifyStrictLock();
                return;
              }
              setIsRunning(!isRunning);
            }}
            isDark={isDark}
            variant="accent"
            glowColor={isStrictLocked ? '#F59E0B' : modeAccent}
            borderRadius={28}
            style={styles.playClayBtn}
          >
            <View style={styles.playBtnInner}>
              <Ionicons name={isStrictLocked ? "lock-closed" : (isRunning ? "pause" : "play")} size={24} color="#FFFFFF" />
              <Text style={styles.playBtnText}>
                {isStrictLocked ? "Locked" : (isRunning ? "Pause" : "Start Focus")}
              </Text>
            </View>
          </ClayButton>

          {occurrence && (
            <TouchableOpacity
              testID="btn-complete-pomodoro-task"
              accessibilityLabel="Mark Task Completed"
              accessibilityRole="button"
              onPress={handleMarkTaskCompleted}
              style={[styles.secondaryActionBtn, { borderColor: Palette.neon.emeraldBright, borderWidth: 1 }]}
            >
              <Ionicons name="checkmark" size={20} color={Palette.neon.emeraldBright} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? Math.max((StatusBar.currentHeight || 0) + 12, 44) : 48,
    paddingBottom: Platform.OS === 'android' ? 24 : 36,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lightOverlay: {
    backgroundColor: '#F8FAFC',
  },
  darkOverlay: {
    backgroundColor: '#080C16',
  },
  headerBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  darkPill: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  sessionCounterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 240, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.25)',
  },
  sessionCounterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  taskCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  lightTaskCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  darkTaskCard: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  categoryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 6,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  taskTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  modeTabsRow: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 5,
    width: '100%',
    maxWidth: 360,
  },
  lightTabsBg: {
    backgroundColor: '#E2E8F0',
  },
  darkTabsBg: {
    backgroundColor: '#1E293B',
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  activeTabText: {
    color: '#0F172A',
    fontWeight: '800',
  },
  dialContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 10,
  },
  timeCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitalTime: {
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: -1,
  },
  modeLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  ambientRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    maxWidth: 360,
  },
  ambientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  lightAmbient: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  darkAmbient: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  lightAmbientSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  darkAmbientSelected: {
    backgroundColor: 'rgba(0, 240, 255, 0.12)',
    borderColor: Palette.neon.cyan,
  },
  ambientLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    width: '100%',
    paddingBottom: 10,
  },
  secondaryActionBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightSecondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  darkSecondaryBtn: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  playClayBtn: {
    width: 180,
    height: 58,
    borderRadius: 29,
  },
  playBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  playBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  lightText: {
    color: '#0F172A',
  },
  darkText: {
    color: '#F8FAFC',
  },
  lightSub: {
    color: '#64748B',
  },
  darkSub: {
    color: '#94A3B8',
  },
});
