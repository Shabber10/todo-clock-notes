import React, { useState, useEffect } from 'react';
import { View, StyleSheet, StatusBar, Platform } from 'react-native';
import { AppProvider, useApp } from './src/context/AppContext';
import {
  getPermissionsSetupCompletedFromDb,
  initDatabase,
  setPermissionsSetupCompletedInDb,
} from './src/database/db';
import { inspectPermissionsStatus } from './src/services/permissionsService';
import { Header } from './src/components/Header';
import { BottomNavBar } from './src/components/BottomNavBar';
import { TodayScreen } from './src/screens/TodayScreen';
import { TrackScreen } from './src/screens/TrackScreen';
import { GoalsScreen } from './src/screens/GoalsScreen';
import { HabitsScreen } from './src/screens/HabitsScreen';
import { FocusScreen } from './src/screens/FocusScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { PermissionsGateScreen } from './src/screens/PermissionsGateScreen';
import { AddTaskModal } from './src/components/AddTaskModal';
import { RecordProgressModal } from './src/components/RecordProgressModal';
import { MonthCalendarModal } from './src/components/MonthCalendarModal';

import { TaskAlarmModal } from './src/components/TaskAlarmModal';
import { PomodoroFocusModal } from './src/components/PomodoroFocusModal';
import { SplashLaunchScreen } from './src/components/SplashLaunchScreen';

// Keep runtime warnings visible during development/QA builds instead of suppressing LogBox

const MainNavigator: React.FC = () => {
  const {
    activeTab,
    settings,
    activeAlarm,
    dismissAlarm,
    isPomodoroModalOpen,
    setIsPomodoroModalOpen,
    pomodoroOccurrence
  } = useApp();
  const isDark = settings.theme === 'dark';

  return (
    <View style={[styles.safeArea, isDark ? styles.darkBg : styles.lightBg]}>
      <StatusBar 
        barStyle={isDark ? "light-content" : "dark-content"} 
        backgroundColor={isDark ? "#080C16" : "#F4F7FB"}
        translucent={Platform.OS === 'android'}
      />

      {/* Top Header */}
      <Header />

      {/* Active Screen */}
      <View style={styles.screenContainer}>
        {activeTab === 'today' && <TodayScreen />}
        {activeTab === 'track' && <TrackScreen />}
        {activeTab === 'focus' && <FocusScreen />}
        {activeTab === 'goals' && <GoalsScreen />}
        {activeTab === 'habits' && <HabitsScreen />}
        {(activeTab === 'settings' || activeTab === 'profile') && <SettingsScreen />}
      </View>

      {/* Fixed Bottom Navigation */}
      <BottomNavBar />

      {/* Interactive Modals */}
      <AddTaskModal />
      <RecordProgressModal />
      <MonthCalendarModal />
      <TaskAlarmModal alarm={activeAlarm} onDismiss={dismissAlarm} />
      <PomodoroFocusModal
        visible={isPomodoroModalOpen}
        occurrence={pomodoroOccurrence}
        onClose={() => setIsPomodoroModalOpen(false)}
      />
    </View>
  );
};

export default function App() {
  const [hasAllPermissions, setHasAllPermissions] = useState<boolean>(Platform.OS !== 'android');
  const [isInitializing, setIsInitializing] = useState<boolean>(Platform.OS === 'android');
  const [showSplash, setShowSplash] = useState<boolean>(true);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      setHasAllPermissions(true);
      setIsInitializing(false);
      return;
    }

    const checkInitialPermissions = async () => {
      try {
        try {
          initDatabase();
        } catch (dbErr) {
          console.warn('Database init warning:', dbErr);
        }

        const setupCompleted = getPermissionsSetupCompletedFromDb();
        const snapshot = await inspectPermissionsStatus();

        // Gate first-time onboarding OR whenever a mandatory permission is missing
        setHasAllPermissions(snapshot.allMandatoryGranted && setupCompleted);
      } catch (e) {
        console.warn('Initial permission check error:', e);
      } finally {
        setIsInitializing(false);
      }
    };

    checkInitialPermissions();
  }, []);

  if (isInitializing || showSplash) {
    return (
      <View style={[styles.safeArea, { backgroundColor: '#080C16' }]}>
        <SplashLaunchScreen
          isReady={!isInitializing}
          onFinish={() => setShowSplash(false)}
        />
      </View>
    );
  }

  // Show Permissions Setup when onboarding hasn't completed or mandatory permissions are revoked
  if (!hasAllPermissions) {
    return (
      <PermissionsGateScreen
        onAllPermissionsGranted={() => {
          try {
            initDatabase();
            setPermissionsSetupCompletedInDb(true);
          } catch (e) {
            console.warn('Persist permissions setup flag failed:', e);
          }
          setHasAllPermissions(true);
        }}
      />
    );
  }

  return (
    <AppProvider>
      <MainNavigator />
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  lightBg: {
    backgroundColor: '#F4F7FB',
  },
  darkBg: {
    backgroundColor: '#080C16',
  },
  screenContainer: {
    flex: 1,
  },
});
