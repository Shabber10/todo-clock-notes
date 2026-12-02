import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { format, subDays, startOfWeek, addDays } from 'date-fns';
import { Habit } from '../types';
import { Palette } from '../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import { diffCalendarDays } from '../utils/timeUtils';

interface HabitConsistencyHeatmapProps {
  habits: Habit[];
  isDark: boolean;
}

interface HeatmapDay {
  date: Date;
  dateStr: string;
  dayOfWeek: number; // 0 = Sun, 6 = Sat
  completionCount: number;
  level: 0 | 1 | 2 | 3;
}

export const HabitConsistencyHeatmap: React.FC<HabitConsistencyHeatmapProps> = ({
  habits,
  isDark,
}) => {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const WEEKS_TO_SHOW = 16; // 16 weeks (~4 months) of scrollable consistency history
  const totalDays = WEEKS_TO_SHOW * 7;

  // Calculate overall habit metrics
  const activeHabitsCount = habits.length;
  const currentStreak = habits.length > 0
    ? Math.max(...habits.map(h => h.streakCount || 0))
    : 0;

  // Build grid of days backwards from end of current week
  const currentWeekEnd = addDays(startOfWeek(today, { weekStartsOn: 0 }), 6);
  const startDate = subDays(currentWeekEnd, totalDays - 1);

  // Generate heatmap day cells using calendar-day comparisons (DST/time-of-day safe)
  const days: HeatmapDay[] = [];
  let totalActiveDays = 0;
  let elapsedDaysCount = 0;

  for (let i = 0; i < totalDays; i++) {
    const d = addDays(startDate, i);
    const dateStr = format(d, 'yyyy-MM-dd');
    const dayOfWeek = d.getDay();

    let count = 0;
    const isFuture = dateStr > todayStr;

    if (!isFuture) {
      elapsedDaysCount++;
      habits.forEach(h => {
        if (dateStr === todayStr && h.completedToday) {
          count++;
        } else {
          const daysAgo = diffCalendarDays(dateStr, todayStr);
          if (daysAgo > 0 && daysAgo <= (h.streakCount || 0)) {
            count++;
          }
        }
      });
    }

    if (count > 0) totalActiveDays++;

    let level: 0 | 1 | 2 | 3 = 0;
    if (count === 1) level = 1;
    else if (count === 2) level = 2;
    else if (count >= 3) level = 3;

    days.push({
      date: d,
      dateStr,
      dayOfWeek,
      completionCount: count,
      level,
    });
  }

  // Chunk days into columns of 7 days (Sunday to Saturday)
  const columns: HeatmapDay[][] = [];
  for (let c = 0; c < WEEKS_TO_SHOW; c++) {
    columns.push(days.slice(c * 7, (c + 1) * 7));
  }

  const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const getTileColor = (day: HeatmapDay) => {
    if (day.dateStr > todayStr) {
      return isDark ? 'rgba(30, 41, 59, 0.25)' : 'rgba(226, 232, 240, 0.3)';
    }

    switch (day.level) {
      case 3:
        return Palette.neon.emeraldBright;
      case 2:
        return isDark ? Palette.neon.cyan : '#2563EB';
      case 1:
        return isDark ? 'rgba(0, 240, 255, 0.45)' : 'rgba(37, 99, 235, 0.45)';
      case 0:
      default:
        return isDark ? '#1E293B' : '#E2E8F0';
    }
  };

  return (
    <View style={[styles.card, isDark ? styles.darkCard : styles.lightCard]}>
      {/* Top Specular Edge Line */}
      <View style={[styles.specularLine, isDark ? styles.darkSpecular : styles.lightSpecular]} />

      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleWithIcon}>
          <View style={[styles.iconWrap, isDark ? styles.darkIconWrap : styles.lightIconWrap]}>
            <Ionicons name="grid-outline" size={16} color={isDark ? Palette.neon.cyan : '#2563EB'} />
          </View>
          <View>
            <Text style={[styles.title, isDark ? styles.darkText : styles.lightText]}>
              Consistency Heatmap
            </Text>
            <Text style={styles.subtitle}>
              Past 16 Weeks Consistency Matrix
            </Text>
          </View>
        </View>

        {/* Streak Badge */}
        <View style={[styles.badge, isDark ? styles.darkBadge : styles.lightBadge]}>
          <Ionicons name="flame" size={14} color={Palette.neon.amberBright} />
          <Text style={[styles.badgeText, { color: Palette.neon.amberBright }]}>
            {currentStreak}d Streak
          </Text>
        </View>
      </View>

      {/* Stat Bar */}
      <View style={[styles.statsBar, isDark ? styles.darkStatsBar : styles.lightStatsBar]}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Active Days</Text>
          <Text style={[styles.statValue, isDark ? styles.darkText : styles.lightText]}>
            {totalActiveDays}
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Tracked Habits</Text>
          <Text style={[styles.statValue, isDark ? { color: Palette.neon.cyan } : { color: '#2563EB' }]}>
            {activeHabitsCount}
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Consistency</Text>
          <Text style={[styles.statValue, { color: Palette.neon.emeraldBright }]}>
            {elapsedDaysCount > 0 ? Math.min(100, Math.round((totalActiveDays / elapsedDaysCount) * 100)) : 0}%
          </Text>
        </View>
      </View>

      {/* Heatmap Matrix Row with Day Labels */}
      <View style={styles.gridContainer}>
        {/* Left Day Labels (S, M, T, W, T, F, S) */}
        <View style={styles.labelsColumn}>
          {DAY_LABELS.map((lbl, idx) => (
            <Text key={idx} style={styles.dayLabelText}>
              {idx % 2 === 1 ? lbl : ''}
            </Text>
          ))}
        </View>

        {/* Horizontal Scrollable Grid of Week Columns */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollGrid}
        >
          {columns.map((col, colIdx) => (
            <View key={colIdx} style={styles.weekColumn}>
              {col.map((dayItem, rowIdx) => {
                const tileColor = getTileColor(dayItem);
                const isRealToday = dayItem.dateStr === todayStr;

                return (
                  <View
                    key={rowIdx}
                    style={[
                      styles.tile,
                      { backgroundColor: tileColor },
                      isRealToday && styles.todayTileBorder,
                    ]}
                  />
                );
              })}
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Legend Footer */}
      <View style={styles.footerRow}>
        <Text style={styles.legendText}>Less</Text>
        <View style={[styles.legendTile, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' }]} />
        <View style={[styles.legendTile, { backgroundColor: isDark ? 'rgba(0, 240, 255, 0.45)' : 'rgba(37, 99, 235, 0.45)' }]} />
        <View style={[styles.legendTile, { backgroundColor: isDark ? Palette.neon.cyan : '#2563EB' }]} />
        <View style={[styles.legendTile, { backgroundColor: Palette.neon.emeraldBright }]} />
        <Text style={styles.legendText}>More</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  lightCard: {
    backgroundColor: Palette.glass.light,
    borderColor: Palette.glass.lightBorder,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  darkCard: {
    backgroundColor: Palette.glass.dark,
    borderColor: Palette.glass.darkBorder,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  specularLine: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
  },
  lightSpecular: {
    backgroundColor: Palette.glass.lightBorderSpecular,
  },
  darkSpecular: {
    backgroundColor: Palette.glass.darkBorderSpecular,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightIconWrap: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  darkIconWrap: {
    backgroundColor: 'rgba(0, 240, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.25)',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  lightBadge: {
    backgroundColor: '#FEF3C7',
  },
  darkBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 14,
  },
  lightStatsBar: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  darkStatsBar: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
  },
  statValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  gridContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  labelsColumn: {
    justifyContent: 'space-between',
    paddingRight: 6,
    height: 112,
  },
  dayLabelText: {
    fontSize: 9,
    color: '#94A3B8',
    fontWeight: '600',
    height: 14,
    lineHeight: 14,
  },
  scrollGrid: {
    paddingVertical: 2,
    gap: 4,
  },
  weekColumn: {
    justifyContent: 'space-between',
    height: 112,
    marginRight: 4,
  },
  tile: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  todayTileBorder: {
    borderWidth: 1.5,
    borderColor: Palette.neon.cyan,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 12,
  },
  legendText: {
    fontSize: 10,
    color: '#94A3B8',
    marginHorizontal: 4,
  },
  legendTile: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  lightText: {
    color: '#0F172A',
  },
  darkText: {
    color: '#F8FAFC',
  },
});

