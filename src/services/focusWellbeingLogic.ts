export interface ShortVideoBlockerConfig {
  blockYouTubeShorts: boolean;
  blockInstagramReels: boolean;
  blockSnapchatSpotlight: boolean;
  blockFacebookReels: boolean;
}

export interface ShortVideoBlockerStats extends ShortVideoBlockerConfig {
  blockedToday: number;
  blockedTotal: number;
}

export interface FocusBuddyStats {
  streakDays: number;
  lastFocusDate: string;
  focusMinutesToday: number;
  focusMinutesDate: string;
  totalFocusMinutes: number;
  sessionsCompleted: number;
}

export interface FocusBuddyState {
  mood: 'energized' | 'steady' | 'ready';
  headline: string;
  message: string;
  levelLabel: string;
}

export const DEFAULT_SHORT_VIDEO_CONFIG: ShortVideoBlockerConfig = {
  blockYouTubeShorts: false,
  blockInstagramReels: false,
  blockSnapchatSpotlight: false,
  blockFacebookReels: false,
};

export function formatRemainingCountdown(endTimeMillis: number, nowMs: number = Date.now()): string {
  const remainingSec = Math.max(0, Math.ceil((endTimeMillis - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function updateFocusStreakStats(
  current: FocusBuddyStats,
  addedMinutes: number,
  todayStr: string,
  yesterdayStr: string
): FocusBuddyStats {
  const safeMinutes = Math.max(0, Math.round(addedMinutes));
  const todayMinutes =
    (current.focusMinutesDate === todayStr ? current.focusMinutesToday : 0) + safeMinutes;

  let nextStreak = current.streakDays;
  if (safeMinutes > 0) {
    if (current.lastFocusDate === todayStr) {
      nextStreak = Math.max(1, current.streakDays);
    } else if (current.lastFocusDate === yesterdayStr) {
      nextStreak = current.streakDays + 1;
    } else {
      nextStreak = 1;
    }
  } else if (
    current.lastFocusDate &&
    current.lastFocusDate !== todayStr &&
    current.lastFocusDate !== yesterdayStr
  ) {
    nextStreak = 0;
  }

  return {
    streakDays: nextStreak,
    lastFocusDate: safeMinutes > 0 ? todayStr : current.lastFocusDate,
    focusMinutesToday: todayMinutes,
    focusMinutesDate: todayStr,
    totalFocusMinutes: current.totalFocusMinutes + safeMinutes,
    sessionsCompleted: current.sessionsCompleted + (safeMinutes > 0 ? 1 : 0),
  };
}

export function computeFocusBuddyState(
  stats: FocusBuddyStats,
  blockedToday: number,
  todayStr: string
): FocusBuddyState {
  const todayMins = stats.focusMinutesDate === todayStr ? stats.focusMinutesToday : 0;
  const levelLabel =
    stats.totalFocusMinutes >= 600
      ? 'Deep Work Master'
      : stats.totalFocusMinutes >= 180
      ? 'Focus Builder'
      : 'Focus Starter';

  if (todayMins >= 45 || stats.streakDays >= 3) {
    return {
      mood: 'energized',
      headline: `${stats.streakDays}-day focus streak!`,
      message:
        blockedToday > 0
          ? `You've logged ${todayMins}m of deep focus and dodged ${blockedToday} short-video traps today.`
          : `Strong momentum today — ${todayMins}m of distraction-free focus logged.`,
      levelLabel,
    };
  }

  if (todayMins > 0 || blockedToday > 0) {
    return {
      mood: 'steady',
      headline: 'Staying on track',
      message:
        blockedToday > 0
          ? `Blocked ${blockedToday} Reels/Shorts today. Keep a strict focus timer running for deep work.`
          : `${todayMins}m focused today. Start another block to build your streak.`,
      levelLabel,
    };
  }

  return {
    mood: 'ready',
    headline: 'Ready for deep focus',
    message:
      'Turn on the Reels & Shorts blocker or start a timer-locked Strict Focus session to protect your attention.',
    levelLabel,
  };
}
