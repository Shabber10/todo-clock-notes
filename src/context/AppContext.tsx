import React, { createContext, useContext, useState, useEffect } from 'react';
import { format } from 'date-fns';
import { TaskOccurrence, Category, Goal, Habit, AppSettings } from '../types';
import * as db from '../database/db';
import { checkTaskAlarms, markAlarmTriggered, TaskAlarm } from '../services/alarmService';
import { syncAlarmPreferences, syncTodayOccurrencesToNativeAlarms } from '../services/nativeAlarmService';
import { syncAppLocksForOccurrences } from '../services/appLockService';

export type NavTab = 'today' | 'track' | 'focus' | 'goals' | 'habits' | 'profile' | 'settings';

interface AppContextType {
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  occurrences: TaskOccurrence[];
  categories: Category[];
  goals: Goal[];
  habits: Habit[];
  settings: AppSettings;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  toggleTheme: () => void;
  updateSetting: (key: keyof AppSettings, value: any) => void;
  isAddTaskModalOpen: boolean;
  setIsAddTaskModalOpen: (open: boolean) => void;
  editingTaskOccurrence: TaskOccurrence | null;
  setEditingTaskOccurrence: (occ: TaskOccurrence | null) => void;
  openEditTask: (occ: TaskOccurrence) => void;
  selectedOccurrenceForProgress: TaskOccurrence | null;
  setSelectedOccurrenceForProgress: (occ: TaskOccurrence | null) => void;
  isMonthCalendarOpen: boolean;
  setIsMonthCalendarOpen: (open: boolean) => void;
  isPomodoroModalOpen: boolean;
  setIsPomodoroModalOpen: (open: boolean) => void;
  pomodoroOccurrence: TaskOccurrence | null;
  setPomodoroOccurrence: (occ: TaskOccurrence | null) => void;
  openPomodoro: (occ?: TaskOccurrence | null) => void;
  activeFocusTaskId: string | null;
  setActiveFocusTaskId: (taskOrOccId: string | null) => void;
  refreshData: () => void;
  toggleHabit: (id: string) => void;
  currentTimeMinutes: number;
  activeAlarm: TaskAlarm | null;
  triggerAlarm: (alarm: TaskAlarm | null) => void;
  dismissAlarm: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [occurrences, setOccurrences] = useState<TaskOccurrence[]>([]);
  const [todayOccurrences, setTodayOccurrences] = useState<TaskOccurrence[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<TaskAlarm | null>(null);
  const [currentTimeMinutes, setCurrentTimeMinutes] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const [settings, setSettings] = useState<AppSettings>(() => db.getSettingsFromDb());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState<boolean>(false);
  const [editingTaskOccurrence, setEditingTaskOccurrence] = useState<TaskOccurrence | null>(null);
  const [selectedOccurrenceForProgress, setSelectedOccurrenceForProgress] = useState<TaskOccurrence | null>(null);
  const [isMonthCalendarOpen, setIsMonthCalendarOpen] = useState<boolean>(false);
  const [isPomodoroModalOpen, setIsPomodoroModalOpen] = useState<boolean>(false);
  const [pomodoroOccurrence, setPomodoroOccurrence] = useState<TaskOccurrence | null>(null);
  const [activeFocusTaskId, setActiveFocusTaskId] = useState<string | null>(null);

  const openPomodoro = (occ?: TaskOccurrence | null) => {
    setPomodoroOccurrence(occ ?? null);
    setIsPomodoroModalOpen(true);
  };

  const openEditTask = (occ: TaskOccurrence) => {
    setSelectedOccurrenceForProgress(null);
    setEditingTaskOccurrence(occ);
    setIsAddTaskModalOpen(true);
  };

  useEffect(() => {
    const checkNow = () => {
      const now = new Date();
      const currentMin = now.getHours() * 60 + now.getMinutes();
      setCurrentTimeMinutes(prev => (prev !== currentMin ? currentMin : prev));

      const triggered = checkTaskAlarms(todayOccurrences, settings);
      if (triggered && !activeAlarm) {
        setActiveAlarm(triggered);
      }
    };

    checkNow();
    const interval = setInterval(checkNow, 3000);
    return () => clearInterval(interval);
  }, [todayOccurrences, activeAlarm, settings]);

  // Keep native Android alarm preferences, alarms, and Lock Apps rules synchronized
  useEffect(() => {
    syncAlarmPreferences(settings);
    syncTodayOccurrencesToNativeAlarms(todayOccurrences, settings);
    syncAppLocksForOccurrences(todayOccurrences, activeFocusTaskId, Date.now());
  }, [settings, todayOccurrences, activeFocusTaskId, currentTimeMinutes]);

  const triggerAlarm = (alarm: TaskAlarm | null) => {
    setActiveAlarm(alarm);
  };

  const dismissAlarm = () => {
    if (!activeAlarm) return;
    markAlarmTriggered(activeAlarm.id);
    setActiveAlarm(null);
  };


  const refreshData = () => {
    try {
      db.initDatabase();
      const latestSettings = db.getSettingsFromDb();
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      if (latestSettings.autoRollForward === true) {
        db.rollForwardIncompleteOccurrencesInDb(todayStr);
      }
      const cats = db.getCategoriesFromDb();
      setCategories(cats);

      const occs = db.getOccurrencesFromDb(selectedDate);
      setOccurrences(occs);
      const todayOccs = selectedDate === todayStr ? occs : db.getOccurrencesFromDb(todayStr);
      setTodayOccurrences(todayOccs);
      syncAlarmPreferences(latestSettings);
      syncTodayOccurrencesToNativeAlarms(todayOccs, latestSettings);
      syncAppLocksForOccurrences(todayOccs, activeFocusTaskId, Date.now());

      const g = db.getGoalsFromDb();
      setGoals(g);

      const h = db.getHabitsFromDb();
      setHabits(h);

      const s = db.getSettingsFromDb();
      setSettings(s);
    } catch (err) {
      console.error('Error refreshing SQLite data:', err);
    }
  };

  useEffect(() => {
    refreshData();
  }, [selectedDate]);

  const toggleTheme = () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    db.updateSettingInDb('theme', nextTheme);
    setSettings(prev => ({ ...prev, theme: nextTheme }));
  };

  const updateSetting = (key: keyof AppSettings, value: any) => {
    const strVal = typeof value === 'object' ? JSON.stringify(value) : String(value);
    db.updateSettingInDb(key, strVal);
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const toggleHabit = (id: string) => {
    db.toggleHabitInDb(id);
    setHabits(db.getHabitsFromDb());
  };

  return (
    <AppContext.Provider
      value={{
        selectedDate,
        setSelectedDate,
        occurrences,
        categories,
        goals,
        habits,
        settings,
        activeTab,
        setActiveTab,
        toggleTheme,
        updateSetting,
        isAddTaskModalOpen,
        setIsAddTaskModalOpen,
        editingTaskOccurrence,
        setEditingTaskOccurrence,
        openEditTask,
        selectedOccurrenceForProgress,
        setSelectedOccurrenceForProgress,
        isMonthCalendarOpen,
        setIsMonthCalendarOpen,
        isPomodoroModalOpen,
        setIsPomodoroModalOpen,
        pomodoroOccurrence,
        setPomodoroOccurrence,
        openPomodoro,
        activeFocusTaskId,
        setActiveFocusTaskId,
        refreshData,
        toggleHabit,
        currentTimeMinutes,
        activeAlarm,
        triggerAlarm,
        dismissAlarm
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
