import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TaskOccurrence } from '../types';
import { useApp } from '../context/AppContext';
import { Palette } from '../theme/colors';
import { PulseGlow } from './PulseGlow';
import { ClayButton } from './ClayButton';
import { formatTimeDisplay } from '../utils/timeUtils';

interface TaskCardProps {
  occurrence: TaskOccurrence;
}

export const TaskCard: React.FC<TaskCardProps> = ({ occurrence }) => {
  const { settings, setSelectedOccurrenceForProgress, openEditTask, currentTimeMinutes, selectedDate, openPomodoro } = useApp();
  const isDark = settings.theme === 'dark';
  const { task, status, progressPercentage, actualDisplay, scheduledStart, scheduledEnd } = occurrence;

  const isCompleted = status === 'completed';
  const isCancelled = status === 'cancelled';

  // Compute effective dynamic status based on real mobile clock time
  const now = new Date();
  const currentMinutes = typeof currentTimeMinutes === 'number'
    ? currentTimeMinutes
    : (now.getHours() * 60 + now.getMinutes());

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const occDate = occurrence.scheduledDate || selectedDate || todayStr;
  const isToday = occDate === todayStr;

  const startTimeStr = scheduledStart || task?.scheduledStart || '00:00';
  const endTimeStr = scheduledEnd || task?.scheduledEnd || '23:59';
  const [sh, sm] = startTimeStr.split(':').map(Number);
  const [eh, em] = endTimeStr.split(':').map(Number);
  const startMins = (sh || 0) * 60 + (sm || 0);
  const endMins = (eh || 0) * 60 + (em || 0);

  let effectiveStatus: 'completed' | 'cancelled' | 'ongoing' | 'overdue' | 'upcoming' = 'upcoming';

  if (isCompleted) {
    effectiveStatus = 'completed';
  } else if (isCancelled) {
    effectiveStatus = 'cancelled';
  } else if (isToday) {
    if (status === 'in_progress') {
      effectiveStatus = 'ongoing';
    } else if (currentMinutes >= startMins && currentMinutes < endMins) {
      effectiveStatus = 'ongoing';
    } else if (currentMinutes >= endMins) {
      effectiveStatus = 'overdue';
    } else {
      effectiveStatus = 'upcoming';
    }
  } else if (occDate < todayStr) {
    effectiveStatus = 'overdue';
  } else {
    effectiveStatus = 'upcoming';
  }

  const isOngoing = effectiveStatus === 'ongoing';
  const categoryColor = task.category?.color || Palette.neon.blue;

  const getPriorityBadge = () => {
    switch (task.priority) {
      case 'urgent':
        return { label: 'Urgent', bg: 'rgba(255, 51, 102, 0.15)', text: Palette.neon.coralBright, border: 'rgba(255, 51, 102, 0.35)' };
      case 'high':
        return { label: 'High', bg: 'rgba(249, 115, 22, 0.15)', text: '#FB923C', border: 'rgba(249, 115, 22, 0.35)' };
      case 'medium':
        return { label: 'Medium', bg: 'rgba(245, 158, 11, 0.15)', text: Palette.neon.amberBright, border: 'rgba(245, 158, 11, 0.35)' };
      case 'low':
      default:
        return { label: 'Low', bg: 'rgba(59, 130, 246, 0.15)', text: Palette.neon.blueBright, border: 'rgba(59, 130, 246, 0.35)' };
    }
  };

  const priorityStyle = getPriorityBadge();

  const renderStatusPill = () => {
    switch (effectiveStatus) {
      case 'completed':
        return (
          <View style={[styles.statusPill, isDark ? styles.darkCompletedPill : styles.completedPill]}>
            <Text style={[styles.completedText, isDark && styles.darkCompletedText]}>Completed</Text>
            <Ionicons name="checkmark-circle" size={13} color={Palette.neon.emeraldBright} style={{ marginLeft: 3 }} />
          </View>
        );
      case 'cancelled':
        return (
          <View style={[styles.statusPill, isDark ? styles.darkOverduePill : styles.overduePill]}>
            <Text style={[styles.overdueText, isDark && styles.darkOverdueText]}>Cancelled</Text>
          </View>
        );
      case 'ongoing':
        return (
          <View style={[styles.statusPill, isDark ? styles.darkOngoingPill : styles.ongoingPill]}>
            <View style={styles.ongoingDot} />
            <Text style={[styles.ongoingText, isDark && styles.darkOngoingText]}>Ongoing</Text>
          </View>
        );
      case 'overdue':
        return (
          <View style={[styles.statusPill, isDark ? styles.darkOverduePill : styles.overduePill]}>
            <Text style={[styles.overdueText, isDark && styles.darkOverdueText]}>Ended</Text>
          </View>
        );
      case 'upcoming':
      default:
        return (
          <View style={[styles.statusPill, isDark ? styles.darkUpcomingPill : styles.upcomingPill]}>
            <Text style={[styles.upcomingText, isDark && styles.darkUpcomingText]}>Upcoming</Text>
          </View>
        );
    }
  };

  return (
    <PulseGlow active={isOngoing} glowColor={Palette.neon.cyan} borderRadius={18} style={{ marginHorizontal: 16, marginBottom: 12 }}>
      <TouchableOpacity
        testID={`card-task-${occurrence.id}`}
        accessibilityLabel={`Task ${task.title}, ${effectiveStatus}, ${actualDisplay || 'Not started'}`}
        accessibilityRole="button"
        activeOpacity={0.88}
        onPress={() => setSelectedOccurrenceForProgress(occurrence)}
        onLongPress={() => openEditTask(occurrence)}
        style={[
          styles.card,
          isDark ? styles.darkCard : styles.lightCard,
          isOngoing && styles.ongoingCardBorder,
          { borderLeftColor: categoryColor, borderLeftWidth: 4 }
        ]}
      >
        <View style={[styles.specularLine, isDark ? styles.darkSpecular : styles.lightSpecular]} />

        {/* Top Row: Time, Category & Priority */}
        <View style={styles.topRow}>
          <View style={styles.timeCategory}>
            <Text style={[styles.timeText, isDark ? styles.darkSub : styles.lightSub]}>
              {formatTimeDisplay(scheduledStart, settings.timeFormat)} – {formatTimeDisplay(scheduledEnd, settings.timeFormat)}
            </Text>
            <View style={[styles.badge, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)', borderColor: categoryColor, borderWidth: 0.5 }]}>
              <Text style={[styles.badgeText, { color: categoryColor }]}>
                {task.category?.name || 'General'}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: priorityStyle.bg, borderColor: priorityStyle.border, borderWidth: 0.5 }]}>
              <Text style={[styles.badgeText, { color: priorityStyle.text }]}>
                {priorityStyle.label}
              </Text>
            </View>
          </View>

          {renderStatusPill()}
        </View>

        {/* Title & Target Row */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, isDark ? styles.darkText : styles.lightText]}>
              {task.title}
            </Text>
            <Text style={[styles.targetText, isDark ? styles.darkSub : styles.lightSub]}>
              {actualDisplay || 'Not started'}
            </Text>
            {task.lockApps && (task.lockedApps?.length || 0) > 0 && !isCompleted && !isCancelled && (
              <View style={styles.lockBadgeRow}>
                <Ionicons
                  name="lock-closed"
                  size={11}
                  color={isDark ? Palette.neon.cyan : '#0D9488'}
                />
                <Text
                  style={[
                    styles.lockBadgeText,
                    { color: isDark ? Palette.neon.cyan : '#0D9488' },
                  ]}
                  numberOfLines={1}
                >
                  Locks {task.lockedApps?.length} {task.lockedApps?.length === 1 ? 'app' : 'apps'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              testID={`btn-edit-task-${occurrence.id}`}
              accessibilityLabel={`Edit ${task.title}`}
              accessibilityRole="button"
              onPress={() => openEditTask(occurrence)}
              style={[styles.quickActionBtn, isDark ? styles.darkEditBtn : styles.lightEditBtn]}
            >
              <Ionicons name="create-outline" size={18} color={isDark ? '#CBD5E1' : '#475569'} />
            </TouchableOpacity>

            {!isCompleted && !isCancelled && (
              <TouchableOpacity
                testID={`btn-quick-pomodoro-${occurrence.id}`}
                accessibilityLabel={`Start Pomodoro for ${task.title}`}
                accessibilityRole="button"
                onPress={() => openPomodoro(occurrence)}
                style={[styles.quickActionBtn, isDark ? styles.darkQuickPomodoro : styles.lightQuickPomodoro]}
              >
                <Ionicons name="timer-outline" size={18} color={isDark ? Palette.neon.cyan : '#2563EB'} />
              </TouchableOpacity>
            )}

            <ClayButton
              testID={`btn-task-action-${occurrence.id}`}
              accessibilityLabel={`Action for ${task.title}`}
              onPress={() => setSelectedOccurrenceForProgress(occurrence)}
              isDark={isDark}
              borderRadius={21}
              variant={isCompleted ? 'success' : (isOngoing ? 'accent' : 'secondary')}
              glowColor={isCompleted ? Palette.neon.emeraldGlow : (isOngoing ? Palette.neon.cyanGlow : undefined)}
              style={styles.clayActionBtn}
            >
              <Ionicons
                name={isCompleted ? "checkmark" : (isOngoing ? "pause" : "play")}
                size={18}
                color={isCompleted ? "#FFFFFF" : (isOngoing ? "#FFFFFF" : (isDark ? "#94A3B8" : "#475569"))}
              />
            </ClayButton>
          </View>
        </View>

        {/* Progress Bar with Glowing Accent */}
        <View style={[styles.progressTrack, isDark ? styles.darkTrack : styles.lightTrack]}>
          <View
            style={[
              styles.progressThumb,
              {
                width: `${progressPercentage}%`,
                backgroundColor: isCompleted ? Palette.neon.emeraldBright : (isOngoing ? Palette.neon.cyan : Palette.neon.blue),
                shadowColor: isCompleted ? Palette.neon.emerald : (isOngoing ? Palette.neon.cyan : Palette.neon.blue),
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 4,
                elevation: 2,
              }
            ]}
          />
        </View>
      </TouchableOpacity>
    </PulseGlow>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  lightCard: {
    backgroundColor: Palette.glass.light,
    borderWidth: 1.5,
    borderColor: Palette.glass.lightBorder,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  darkCard: {
    backgroundColor: Palette.glass.dark,
    borderWidth: 1.5,
    borderColor: Palette.glass.darkBorder,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 4,
  },
  ongoingCardBorder: {
    borderColor: 'rgba(0, 240, 255, 0.45)',
  },
  specularLine: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
  lightSpecular: {
    backgroundColor: Palette.glass.lightBorderSpecular,
  },
  darkSpecular: {
    backgroundColor: Palette.glass.darkBorderSpecular,
  },
  clayActionBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  lightEditBtn: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  darkEditBtn: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  lightQuickPomodoro: {
    backgroundColor: '#EFF6FF',
    borderColor: '#DBEAFE',
  },
  darkQuickPomodoro: {
    backgroundColor: 'rgba(0, 240, 255, 0.08)',
    borderColor: 'rgba(0, 240, 255, 0.25)',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  timeCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flexShrink: 1,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  completedPill: {
    backgroundColor: '#ECFDF5',
  },
  darkCompletedPill: {
    backgroundColor: '#064E3B',
  },
  completedText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
  },
  darkCompletedText: {
    color: '#34D399',
  },
  ongoingPill: {
    backgroundColor: '#EFF6FF',
  },
  darkOngoingPill: {
    backgroundColor: '#1E3A8A',
  },
  ongoingText: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '700',
  },
  darkOngoingText: {
    color: '#60A5FA',
  },
  ongoingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2563EB',
    marginRight: 4,
  },
  overduePill: {
    backgroundColor: '#FEF2F2',
  },
  darkOverduePill: {
    backgroundColor: '#450A0A',
  },
  overdueText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  darkOverdueText: {
    color: '#F87171',
  },
  upcomingPill: {
    backgroundColor: '#FFFBEB',
  },
  darkUpcomingPill: {
    backgroundColor: '#451A03',
  },
  upcomingText: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '700',
  },
  darkUpcomingText: {
    color: '#FBBF24',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  targetText: {
    fontSize: 13,
    marginTop: 2,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  lightTrack: {
    backgroundColor: '#E2E8F0',
  },
  darkTrack: {
    backgroundColor: '#334155',
  },
  progressThumb: {
    height: '100%',
    borderRadius: 2,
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
  lockBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  lockBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
