import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView,
  Platform,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Switch,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { LockedAppInfo, MeasurementType, TaskPriority } from '../types';
import * as db from '../database/db';
import { MaterialTimePickerModal } from './MaterialTimePickerModal';
import { AppSelectionModal } from './AppSelectionModal';
import { addMinutesToHHmm, formatTimeDisplay, parseTimeToMinutes } from '../utils/timeUtils';
import {
  clearQuickUnlockForTask,
  isAccessibilityServiceEnabled,
  openAccessibilitySettings,
} from '../services/appLockService';
import { Palette } from '../theme/colors';

interface DayOption {
  key: string;
  label: string;
  dayIndex: number;
  fullName: string;
}

const WEEK_DAYS: DayOption[] = [
  { key: 'sun', label: 'S', dayIndex: 0, fullName: 'Sunday' },
  { key: 'mon', label: 'M', dayIndex: 1, fullName: 'Monday' },
  { key: 'tue', label: 'T', dayIndex: 2, fullName: 'Tuesday' },
  { key: 'wed', label: 'W', dayIndex: 3, fullName: 'Wednesday' },
  { key: 'thu', label: 'T', dayIndex: 4, fullName: 'Thursday' },
  { key: 'fri', label: 'F', dayIndex: 5, fullName: 'Friday' },
  { key: 'sat', label: 'S', dayIndex: 6, fullName: 'Saturday' },
];

export const AddTaskModal: React.FC = () => {
  const {
    isAddTaskModalOpen,
    setIsAddTaskModalOpen,
    editingTaskOccurrence,
    setEditingTaskOccurrence,
    selectedDate,
    setSelectedDate,
    categories,
    settings,
    refreshData,
  } = useApp();
  const isDark = settings.theme === 'dark';

  // Core Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<TaskPriority | null>(null);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');

  // Measurement State
  const [measurementType, setMeasurementType] = useState<MeasurementType>('quantity');
  const [isMeasurementPopupOpen, setIsMeasurementPopupOpen] = useState(false);
  const [targetAmount, setTargetAmount] = useState('');
  const [unit, setUnit] = useState('');
  const [plannedMinutes, setPlannedMinutes] = useState('');

  // Repeat / Days of week state (all unselected by default)
  const [selectedDays, setSelectedDays] = useState<string[]>([]);

  // Focus & App Restrictions State
  const [lockApps, setLockApps] = useState(false);
  const [lockedApps, setLockedApps] = useState<LockedAppInfo[]>([]);
  const [isAppSelectionOpen, setIsAppSelectionOpen] = useState(false);
  const [isAccessibilityGranted, setIsAccessibilityGranted] = useState(false);
  const [showAccessibilityBanner, setShowAccessibilityBanner] = useState(false);
  const [pendingEnableLockApps, setPendingEnableLockApps] = useState(false);


  // Time Picker Modal State
  const [isTimePickerOpen, setIsTimePickerOpen] = useState(false);
  const [timePickerTarget, setTimePickerTarget] = useState<'start' | 'end'>('start');

  const MEASUREMENT_TYPES: { type: MeasurementType; label: string; icon: string }[] = [
    { type: 'quantity', label: 'Quantity (km, pages, etc.)', icon: 'speedometer' },
    { type: 'duration', label: 'Duration (minutes/hours)', icon: 'time' },
    { type: 'checklist', label: 'Checklist / Milestones', icon: 'list' },
    { type: 'percentage', label: 'Percentage (0-100%)', icon: 'pie-chart' },
    { type: 'rating', label: 'Self-Rating (1-5 stars)', icon: 'star' },
    { type: 'binary', label: 'Done / Not Done', icon: 'checkbox' },
  ];

  const selectedMeasurement = MEASUREMENT_TYPES.find(m => m.type === measurementType) || MEASUREMENT_TYPES[0];
  const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

  const toggleDay = (key: string) => {
    setSelectedDays(prev =>
      prev.includes(key) ? prev.filter(d => d !== key) : [...prev, key]
    );
  };

  const getRepeatSummary = () => {
    if (selectedDays.length === 7) return 'Everyday';
    if (selectedDays.length === 0) return 'No repeat (Once)';
    const hasWeekend = selectedDays.includes('sun') || selectedDays.includes('sat');
    if (selectedDays.length === 5 && !hasWeekend) return 'Weekdays (Mon - Fri)';
    if (selectedDays.length === 2 && selectedDays.includes('sun') && selectedDays.includes('sat')) {
      return 'Weekends (Sat - Sun)';
    }
    return WEEK_DAYS
      .filter(d => selectedDays.includes(d.key))
      .map(d => d.fullName.slice(0, 3))
      .join(', ');
  };

  const displayTime = (time24: string) =>
    formatTimeDisplay(time24, settings.timeFormat || '12h');

  const openTimePickerModal = (target: 'start' | 'end') => {
    setTimePickerTarget(target);
    setIsTimePickerOpen(true);
  };

  const resetForm = () => {
    const defaultDuration = settings.defaultTaskDuration || 60;
    setTitle('');
    setDescription('');
    setCategoryId('');
    setPriority(null);
    setStartTime('09:00');
    setEndTime(addMinutesToHHmm('09:00', defaultDuration));
    setMeasurementType('quantity');
    setTargetAmount('');
    setUnit('');
    setPlannedMinutes(String(defaultDuration));
    setSelectedDays([]);
    setLockApps(false);
    setLockedApps([]);
    setShowAccessibilityBanner(false);
    setPendingEnableLockApps(false);
  };

  useEffect(() => {
    if (!isAddTaskModalOpen) return;

    if (editingTaskOccurrence?.task) {
      const editTask = editingTaskOccurrence.task;
      setTitle(editTask.title || '');
      setDescription(editTask.description || '');
      setCategoryId(editTask.categoryId || '');
      setPriority(editTask.priority || null);
      setStartTime(editingTaskOccurrence.scheduledStart || editTask.scheduledStart || '09:00');
      setEndTime(editingTaskOccurrence.scheduledEnd || editTask.scheduledEnd || '10:00');
      setMeasurementType(editTask.measurementType || 'quantity');
      setTargetAmount(
        editTask.measurementConfig?.target !== undefined
          ? String(editTask.measurementConfig.target)
          : ''
      );
      setUnit(editTask.measurementConfig?.unit || '');
      setPlannedMinutes(
        editTask.measurementConfig?.plannedMinutes !== undefined
          ? String(editTask.measurementConfig.plannedMinutes)
          : String(settings.defaultTaskDuration || 60)
      );
      if (editTask.recurrence === 'daily') {
        setSelectedDays(WEEK_DAYS.map(d => d.key));
      } else if (editTask.recurrence === 'weekdays') {
        setSelectedDays(['mon', 'tue', 'wed', 'thu', 'fri']);
      } else if (editTask.recurrence === 'weekly') {
        const [y, m, d] = (editingTaskOccurrence.scheduledDate || '').split('-').map(Number);
        const dayKey = y && m && d ? WEEK_DAYS[new Date(y, m - 1, d).getDay()]?.key : 'mon';
        setSelectedDays(dayKey ? [dayKey] : ['mon']);
      } else {
        setSelectedDays([]);
      }
      setLockApps(Boolean(editTask.lockApps));
      setLockedApps(Array.isArray(editTask.lockedApps) ? editTask.lockedApps : []);
      setShowAccessibilityBanner(false);
      setPendingEnableLockApps(false);
    } else {
      resetForm();
    }
  }, [isAddTaskModalOpen, editingTaskOccurrence]);

  const checkAccessibilityAndSync = async () => {
    const granted = await isAccessibilityServiceEnabled();
    setIsAccessibilityGranted(granted);
    if (granted) {
      setShowAccessibilityBanner(false);
      if (pendingEnableLockApps) {
        setLockApps(true);
        setPendingEnableLockApps(false);
      }
    }
  };

  useEffect(() => {
    if (!isAddTaskModalOpen) return;
    checkAccessibilityAndSync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkAccessibilityAndSync();
      }
    });
    return () => sub.remove();
  }, [isAddTaskModalOpen, pendingEnableLockApps]);

  const handleToggleLockApps = async (nextVal: boolean) => {
    if (!nextVal) {
      setLockApps(false);
      setPendingEnableLockApps(false);
      setShowAccessibilityBanner(false);
      return;
    }

    const granted = await isAccessibilityServiceEnabled();
    setIsAccessibilityGranted(granted);
    if (granted) {
      setLockApps(true);
      setShowAccessibilityBanner(false);
      setPendingEnableLockApps(false);
    } else {
      setLockApps(false);
      setPendingEnableLockApps(true);
      setShowAccessibilityBanner(true);
    }
  };

  const closeModal = () => {
    setEditingTaskOccurrence(null);
    resetForm();
    setIsAddTaskModalOpen(false);
  };

  const buildMeasurementConfig = (type: MeasurementType) => {
    switch (type) {
      case 'quantity':
        return { target: parseFloat(targetAmount) || 1, unit: unit || 'units' };
      case 'duration':
        return { plannedMinutes: parseFloat(plannedMinutes) || 60 };
      case 'checklist':
        return {
          subtasks: [
            { id: 'sub_1', title: 'Phase 1 - Planning', weight: 1, completed: false },
            { id: 'sub_2', title: 'Phase 2 - Execution', weight: 1, completed: false },
          ],
        };
      case 'rating':
        return { maxRating: 5 };
      default:
        return {};
    }
  };

  const handleSaveTask = async () => {
    if (!title.trim()) {
      Alert.alert('Required Field', 'Please enter a task title.');
      return;
    }

    const accessibilityOk = lockApps ? await isAccessibilityServiceEnabled() : false;
    const effectiveLockApps = lockApps && accessibilityOk;
    if (lockApps && !accessibilityOk) {
      setIsAccessibilityGranted(false);
      setShowAccessibilityBanner(true);
    }

    const measurementConfig = buildMeasurementConfig(measurementType);
    const finalCategoryId = categoryId || categories[0]?.id || 'cat_1';
    const finalPriority: TaskPriority = priority ?? 'medium';
    const hasWeekend = selectedDays.includes('sun') || selectedDays.includes('sat');
    const recurrence = selectedDays.length === 7
      ? 'daily'
      : selectedDays.length === 5 && !hasWeekend
      ? 'weekdays'
      : selectedDays.length > 0
      ? 'weekly'
      : 'one_time';

    if (editingTaskOccurrence?.task) {
      const updatedTask = {
        id: editingTaskOccurrence.task.id,
        title: title.trim(),
        description,
        categoryId: finalCategoryId,
        priority: finalPriority,
        measurementType,
        measurementConfig:
          measurementType === editingTaskOccurrence.task.measurementType
            ? { ...editingTaskOccurrence.task.measurementConfig, ...measurementConfig }
            : measurementConfig,
        scheduledStart: startTime,
        scheduledEnd: endTime,
        recurrence,
        lockApps: effectiveLockApps,
        lockedApps,
      };
      db.updateTaskInDb(
        updatedTask as any,
        editingTaskOccurrence.id,
        editingTaskOccurrence.scheduledDate
      );
      await clearQuickUnlockForTask(editingTaskOccurrence.id);
      refreshData();
      closeModal();
      return;
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const [sh = 0, sm = 0] = startTime.split(':').map(Number);
    const startMins = sh * 60 + sm;

    const isSchedulingForToday = !selectedDate || selectedDate === todayStr;
    const isPastTimeToday = isSchedulingForToday && startMins <= currentMins;

    let targetDate = selectedDate || todayStr;
    if (isPastTimeToday) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      targetDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    }

    const newTask = {
      id: `tsk_${Date.now()}`,
      title: title.trim(),
      description,
      categoryId: finalCategoryId,
      priority: finalPriority,
      measurementType,
      measurementConfig,
      scheduledStart: startTime,
      scheduledEnd: endTime,
      recurrence,
      lockApps: effectiveLockApps,
      lockedApps,
    };

    db.insertNewTaskInDb(newTask as any, targetDate, selectedDays);
    refreshData();
    closeModal();

    if (isPastTimeToday) {
      setSelectedDate(targetDate);
      Alert.alert(
        'Scheduled for Tomorrow',
        `Since ${displayTime(startTime)} has already passed today, this task has been scheduled for tomorrow (${targetDate}).`
      );
    }
  };

  const handleDeleteDraft = () => {
    closeModal();
  };

  return (
    <Modal
      visible={isAddTaskModalOpen}
      animationType="slide"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={closeModal}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <View style={[styles.modalSheet, isDark ? styles.darkSheet : styles.lightSheet]}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerHandle} />
            <View style={styles.headerTitleRow}>
              <Text style={[styles.modalTitle, isDark ? styles.darkText : styles.lightText]}>
                {editingTaskOccurrence ? 'Edit Task' : 'Create a Task'}
              </Text>
              <TouchableOpacity
                testID="btn-close-add-task"
                accessibilityLabel="Close Create Task Modal"
                accessibilityRole="button"
                onPress={closeModal}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={24} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Task Name */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
              Task Title *
            </Text>
            <TextInput
              testID="input-task-title"
              accessibilityLabel="Task Title Input"
              style={[styles.input, isDark ? styles.darkInput : styles.lightInput]}
              placeholder="e.g. Study Python, Morning Run"
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              value={title}
              onChangeText={setTitle}
            />

            {/* Description */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
              Description (optional)
            </Text>
            <TextInput
              testID="input-task-description"
              accessibilityLabel="Task Description Input"
              style={[styles.input, isDark ? styles.darkInput : styles.lightInput, { height: 60 }]}
              placeholder="Add details, links, or notes..."
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            {/* Category Selector */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
              Category
            </Text>
            <View style={styles.chipsRow}>
              {categories.map((cat) => {
                const isSelected = categoryId === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    testID={`btn-category-${cat.id}`}
                    accessibilityLabel={`Category ${cat.name}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      isSelected ? { backgroundColor: cat.color } : (isDark ? styles.darkChip : styles.lightChip)
                    ]}
                  >
                    <Text style={[styles.chipText, isSelected ? styles.selectedChipText : (isDark ? styles.darkText : styles.lightText)]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Time Pickers (Dedicated Time Selection) */}
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
                  Start Time
                </Text>
                <TouchableOpacity
                  testID="btn-time-start"
                  accessibilityLabel={`Start time: ${displayTime(startTime)}. Tap to select start time.`}
                  accessibilityRole="button"
                  onPress={() => openTimePickerModal('start')}
                  style={[styles.timePickerButton, isDark ? styles.darkInput : styles.lightInput]}
                >
                  <Ionicons name="time-outline" size={18} color="#0D9488" style={{ marginRight: 8 }} />
                  <Text style={[styles.timePickerButtonText, isDark ? styles.darkText : styles.lightText]}>
                    {displayTime(startTime)}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
                  End Time
                </Text>
                <TouchableOpacity
                  testID="btn-time-end"
                  accessibilityLabel={`End time: ${displayTime(endTime)}. Tap to select end time.`}
                  accessibilityRole="button"
                  onPress={() => openTimePickerModal('end')}
                  style={[styles.timePickerButton, isDark ? styles.darkInput : styles.lightInput]}
                >
                  <Ionicons name="time-outline" size={18} color="#0D9488" style={{ marginRight: 8 }} />
                  <Text style={[styles.timePickerButtonText, isDark ? styles.darkText : styles.lightText]}>
                    {displayTime(endTime)}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Repeat Days in a Week (Circular Chips from user's image) */}
            <View style={styles.alarmSectionCard}>
              <View style={styles.daysHeaderRow}>
                <Text style={[styles.sectionSubtitle, isDark ? styles.darkLabel : styles.lightLabel]}>
                  Repeat on days
                </Text>
                <Text style={styles.repeatSummaryText}>
                  {getRepeatSummary()}
                </Text>
              </View>

              <View style={styles.daysRow}>
                {WEEK_DAYS.map((day) => {
                  const isDaySelected = selectedDays.includes(day.key);
                  return (
                    <TouchableOpacity
                      key={day.key}
                      testID={`btn-repeat-day-${day.key}`}
                      accessibilityLabel={`Repeat on ${day.fullName}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isDaySelected }}
                      onPress={() => toggleDay(day.key)}
                      style={[
                        styles.dayCircle,
                        isDaySelected ? styles.dayCircleActive : (isDark ? styles.dayCircleDark : styles.dayCircleLight)
                      ]}
                    >
                      <Text style={[styles.dayCircleText, isDaySelected ? styles.dayCircleTextActive : (isDark ? styles.darkText : styles.lightText)]}>
                        {day.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Measurement Method Dropdown Selector (Clean Trigger, No Layout Push) */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel, { marginTop: 14 }]}>
              How do you want to measure this task?
            </Text>
            <TouchableOpacity
              testID="btn-measurement-dropdown-trigger"
              accessibilityLabel={`Measurement method: ${selectedMeasurement.label}. Tap to choose method.`}
              accessibilityRole="combobox"
              onPress={() => setIsMeasurementPopupOpen(true)}
              style={[styles.dropdownTrigger, isDark ? styles.darkDropdownTrigger : styles.lightDropdownTrigger]}
              activeOpacity={0.7}
            >
              <View style={styles.dropdownSelectedLeft}>
                <View style={[styles.dropdownIconCircle, isDark ? styles.darkIconCircle : styles.lightIconCircle]}>
                  <Ionicons
                    name={selectedMeasurement.icon as any}
                    size={18}
                    color="#0D9488"
                  />
                </View>
                <Text style={[styles.dropdownSelectedText, isDark ? styles.darkText : styles.lightText]}>
                  {selectedMeasurement.label}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={18}
                color={isDark ? '#94A3B8' : '#64748B'}
              />
            </TouchableOpacity>

            {/* Dynamic Target Fields (shown based on measurement choice) */}
            {measurementType === 'quantity' && (
              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
                    Target Amount
                  </Text>
                  <TextInput
                    testID="input-target-amount"
                    accessibilityLabel="Target Amount Input"
                    placeholder="e.g. 5"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    style={[styles.input, isDark ? styles.darkInput : styles.lightInput]}
                    keyboardType="numeric"
                    value={targetAmount}
                    onChangeText={setTargetAmount}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
                    Unit (e.g. km, pages)
                  </Text>
                  <TextInput
                    testID="input-target-unit"
                    accessibilityLabel="Target Unit Input"
                    placeholder="e.g. km, pages"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    style={[styles.input, isDark ? styles.darkInput : styles.lightInput]}
                    value={unit}
                    onChangeText={setUnit}
                  />
                </View>
              </View>
            )}

            {measurementType === 'duration' && (
              <View>
                <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel]}>
                  Planned Duration (minutes)
                </Text>
                <TextInput
                  testID="input-planned-minutes"
                  accessibilityLabel="Planned Duration Minutes Input"
                  placeholder="e.g. 60"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  style={[styles.input, isDark ? styles.darkInput : styles.lightInput]}
                  keyboardType="numeric"
                  value={plannedMinutes}
                  onChangeText={setPlannedMinutes}
                />
              </View>
            )}

            {/* Priority Selection */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel, { marginTop: 14 }]}>
              Priority
            </Text>
            <View style={styles.chipsRow}>
              {PRIORITIES.map((p) => {
                const isSelected = priority === p;
                return (
                  <TouchableOpacity
                    key={p}
                    testID={`btn-priority-${p}`}
                    accessibilityLabel={`Priority ${p}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setPriority(p)}
                    style={[
                      styles.chip,
                      isSelected ? styles.priorityChipSelected : (isDark ? styles.darkChip : styles.lightChip)
                    ]}
                  >
                    <Text style={[styles.chipText, isSelected ? styles.selectedChipText : (isDark ? styles.darkText : styles.lightText)]}>
                      {p.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Focus & App Restrictions Section */}
            <Text style={[styles.label, isDark ? styles.darkLabel : styles.lightLabel, { marginTop: 18 }]}>
              Focus & App Restrictions
            </Text>
            <View
              style={[
                styles.lockAppsCard,
                isDark ? styles.lockAppsCardDark : styles.lockAppsCardLight,
              ]}
            >
              <View style={styles.lockAppsToggleRow}>
                <View style={styles.lockAppsToggleLeft}>
                  <View style={[styles.dropdownIconCircle, isDark ? styles.darkIconCircle : styles.lightIconCircle]}>
                    <Ionicons
                      name={lockApps ? 'lock-closed' : 'lock-open-outline'}
                      size={18}
                      color={isDark ? Palette.neon.cyan : '#0D9488'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.lockAppsTitle, isDark ? styles.darkText : styles.lightText]}>
                      Lock Apps
                    </Text>
                    <Text style={styles.lockAppsSubtitle}>
                      {lockApps
                        ? 'Restrict selected apps while this task runs'
                        : 'Block distracting apps during this task window'}
                    </Text>
                  </View>
                </View>

                <Switch
                  testID="switch-lock-apps"
                  accessibilityLabel="Lock Apps Toggle"
                  value={lockApps}
                  onValueChange={handleToggleLockApps}
                  trackColor={{
                    false: isDark ? '#334155' : '#CBD5E1',
                    true: isDark ? 'rgba(0, 240, 255, 0.45)' : 'rgba(13, 148, 136, 0.45)',
                  }}
                  thumbColor={lockApps ? (isDark ? Palette.neon.cyan : '#0D9488') : '#FFFFFF'}
                />
              </View>

              {(showAccessibilityBanner || (lockApps && !isAccessibilityGranted)) && (
                <View style={styles.accessibilityWarningBox}>
                  <View style={styles.accessibilityWarningHeader}>
                    <Ionicons name="shield-half-outline" size={16} color="#D97706" />
                    <Text style={styles.accessibilityWarningTitle}>
                      Accessibility Permission Needed
                    </Text>
                  </View>
                  <Text style={styles.accessibilityWarningBody}>
                    ConsisTrack needs Android Accessibility Service to detect when you open a restricted app during focus time. It never reads screen content or passwords.
                  </Text>
                  <View style={styles.accessibilityActionsRow}>
                    <TouchableOpacity
                      testID="btn-grant-accessibility"
                      onPress={openAccessibilitySettings}
                      style={styles.grantPermissionBtn}
                    >
                      <Ionicons name="settings-outline" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.grantPermissionBtnText}>Grant Permission</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={checkAccessibilityAndSync}
                      style={styles.recheckPermissionBtn}
                    >
                      <Text style={styles.recheckPermissionBtnText}>Recheck</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {lockApps && (
                <View style={styles.selectedAppsSection}>
                  <View style={styles.selectedAppsHeaderRow}>
                    <Text style={[styles.selectedAppsCountText, isDark ? styles.darkText : styles.lightText]}>
                      Selected Apps ({lockedApps.length})
                    </Text>
                    <TouchableOpacity
                      testID="btn-select-apps"
                      accessibilityLabel="Select Apps to Lock"
                      onPress={() => setIsAppSelectionOpen(true)}
                      style={styles.selectAppsBtn}
                    >
                      <Ionicons name="apps-outline" size={15} color="#FFFFFF" style={{ marginRight: 5 }} />
                      <Text style={styles.selectAppsBtnText}>
                        {lockedApps.length > 0 ? 'Edit Selected Apps' : 'Select Apps'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {lockedApps.length === 0 ? (
                    <Text style={styles.noAppsSelectedHint}>
                      No apps selected yet. Tap "Select Apps" to pick distracting apps to block during this task.
                    </Text>
                  ) : (
                    <View style={styles.selectedAppsChipsWrap}>
                      {lockedApps.map((app) => (
                        <View
                          key={app.packageName}
                          style={[
                            styles.selectedAppChip,
                            isDark ? styles.selectedAppChipDark : styles.selectedAppChipLight,
                          ]}
                        >
                          <Ionicons name="lock-closed" size={12} color={isDark ? Palette.neon.cyan : '#0D9488'} />
                          <Text
                            style={[styles.selectedAppChipText, isDark ? styles.darkText : styles.lightText]}
                            numberOfLines={1}
                          >
                            {app.appName}
                          </Text>
                          <TouchableOpacity
                            onPress={() =>
                              setLockedApps((prev) =>
                                prev.filter((item) => item.packageName !== app.packageName)
                              )
                            }
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="close-circle" size={15} color="#94A3B8" />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>


            {/* Bottom Action Buttons: Delete/Cancel and Save */}
            <View style={styles.bottomActionsRow}>
              <TouchableOpacity
                testID="btn-task-delete"
                accessibilityLabel={editingTaskOccurrence ? 'Cancel Editing Task' : 'Discard Draft Task'}
                accessibilityRole="button"
                onPress={handleDeleteDraft}
                style={[styles.deleteButton, isDark ? styles.deleteButtonDark : styles.deleteButtonLight]}
              >
                <Ionicons
                  name={editingTaskOccurrence ? 'close-outline' : 'trash-outline'}
                  size={18}
                  color="#EF4444"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.deleteButtonText}>
                  {editingTaskOccurrence ? 'Cancel' : 'Delete'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="btn-task-save"
                accessibilityLabel={editingTaskOccurrence ? 'Update Task' : 'Save Task'}
                accessibilityRole="button"
                onPress={handleSaveTask}
                style={styles.saveButton}
              >
                <Ionicons name="checkmark" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.saveButtonText}>
                  {editingTaskOccurrence ? 'Update Task' : 'Save'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* POPUP MODAL 1: Measurement Method Picker (Does NOT push content down!) */}
      <Modal
        visible={isMeasurementPopupOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsMeasurementPopupOpen(false)}
      >
        <TouchableOpacity
          style={styles.popupOverlay}
          activeOpacity={1}
          onPress={() => setIsMeasurementPopupOpen(false)}
        >
          <View style={[styles.popupCard, isDark ? styles.darkSheet : styles.lightSheet]}>
            <View style={styles.popupHeader}>
              <Text style={[styles.popupTitle, isDark ? styles.darkText : styles.lightText]}>
                Measurement Method
              </Text>
              <TouchableOpacity onPress={() => setIsMeasurementPopupOpen(false)}>
                <Ionicons name="close" size={22} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 360 }}>
              {MEASUREMENT_TYPES.map((m, idx) => {
                const isSelected = measurementType === m.type;
                const isLast = idx === MEASUREMENT_TYPES.length - 1;
                return (
                  <TouchableOpacity
                    key={m.type}
                    testID={`btn-measure-type-${m.type}`}
                    accessibilityLabel={`Choose ${m.label}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setMeasurementType(m.type);
                      setIsMeasurementPopupOpen(false);
                    }}
                    style={[
                      styles.popupItem,
                      isSelected && (isDark ? styles.popupItemSelectedDark : styles.popupItemSelectedLight),
                      !isLast && (isDark ? styles.popupItemBorderDark : styles.popupItemBorderLight)
                    ]}
                  >
                    <View style={styles.popupItemLeft}>
                      <View style={[styles.popupIconCircle, isSelected ? styles.popupIconCircleActive : (isDark ? styles.darkIconCircle : styles.lightIconCircle)]}>
                        <Ionicons
                          name={m.icon as any}
                          size={18}
                          color={isSelected ? '#FFFFFF' : '#0D9488'}
                        />
                      </View>
                      <Text style={[styles.popupItemText, isSelected ? styles.popupItemTextActive : (isDark ? styles.darkText : styles.lightText)]}>
                        {m.label}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={20} color="#0D9488" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* POPUP MODAL 2: Material Design Clock Dial Time Picker */}
      <MaterialTimePickerModal
        visible={isTimePickerOpen}
        initialTime={timePickerTarget === 'start' ? startTime : endTime}
        title={timePickerTarget === 'start' ? 'Select start time' : 'Select end time'}
        isDark={isDark}
        onCancel={() => setIsTimePickerOpen(false)}
        onConfirm={(newTime) => {
          if (timePickerTarget === 'start') {
            setStartTime(newTime);
            if (parseTimeToMinutes(newTime) >= parseTimeToMinutes(endTime)) {
              setEndTime(addMinutesToHHmm(newTime, settings.defaultTaskDuration || 60));
            }
          } else {
            setEndTime(newTime);
          }
          setIsTimePickerOpen(false);
        }}
      />

      {/* POPUP MODAL 3: Installed App Selection Screen */}
      <AppSelectionModal
        visible={isAppSelectionOpen}
        isDark={isDark}
        initialSelectedApps={lockedApps}
        onCancel={() => setIsAppSelectionOpen(false)}
        onSave={(selected) => {
          setLockedApps(selected);
          setIsAppSelectionOpen(false);
        }}
      />

    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    flex: 1,
    marginTop: Platform.OS === 'android' ? Math.max((StatusBar.currentHeight || 0) + 10, 44) : 54,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  lightSheet: {
    backgroundColor: '#FFFFFF',
  },
  darkSheet: {
    backgroundColor: '#0F172A',
  },
  headerRow: {
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  headerHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#94A3B8',
    marginBottom: 8,
  },
  headerTitleRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingVertical: 14,
    paddingBottom: 110,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
  },
  lightLabel: {
    color: '#334155',
  },
  darkLabel: {
    color: '#94A3B8',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  lightInput: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    color: '#0F172A',
  },
  darkInput: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    color: '#F8FAFC',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  lightChip: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  darkChip: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  selectedChipText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  twoCol: {
    flexDirection: 'row',
    marginTop: 6,
  },
  timePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  timePickerButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  alarmSectionCard: {
    marginTop: 14,
    borderRadius: 16,
  },
  daysHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  repeatSummaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D9488',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  dayCircle: {
    flex: 1,
    maxWidth: 42,
    aspectRatio: 1,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: {
    backgroundColor: '#0D9488',
  },
  dayCircleLight: {
    backgroundColor: '#F1F5F9',
  },
  dayCircleDark: {
    backgroundColor: '#1E293B',
  },
  dayCircleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dayCircleTextActive: {
    color: '#FFFFFF',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  lightDropdownTrigger: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  darkDropdownTrigger: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  dropdownSelectedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  dropdownIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightIconCircle: {
    backgroundColor: '#CCFBF1',
  },
  darkIconCircle: {
    backgroundColor: '#134E4A',
  },
  dropdownSelectedText: {
    fontSize: 13,
    fontWeight: '600',
  },
  priorityChipSelected: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
  },
  bottomActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    gap: 12,
  },
  deleteButton: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 26,
  },
  deleteButtonLight: {
    backgroundColor: '#FEE2E2',
  },
  deleteButtonDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  deleteButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '700',
  },
  saveButton: {
    flex: 1.4,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 26,
    backgroundColor: '#0D9488',
    elevation: 3,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  lightText: {
    color: '#0F172A',
  },
  darkText: {
    color: '#F8FAFC',
  },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popupCard: {
    width: '100%',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    elevation: 6,
  },
  popupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  popupTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  popupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 8,
  },
  popupItemSelectedLight: {
    backgroundColor: '#F0FDFA',
    borderRadius: 10,
  },
  popupItemSelectedDark: {
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderRadius: 10,
  },
  popupItemBorderLight: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  popupItemBorderDark: {
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  popupItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  popupIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupIconCircleActive: {
    backgroundColor: '#0D9488',
  },
  popupItemText: {
    fontSize: 13,
    fontWeight: '500',
  },
  popupItemTextActive: {
    color: '#0D9488',
    fontWeight: '700',
  },
  lockAppsCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
  },
  lockAppsCardLight: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  lockAppsCardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  lockAppsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  lockAppsToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  lockAppsTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  lockAppsSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  accessibilityWarningBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  accessibilityWarningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  accessibilityWarningTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D97706',
  },
  accessibilityWarningBody: {
    fontSize: 11.5,
    color: '#94A3B8',
    lineHeight: 16,
    marginBottom: 10,
  },
  accessibilityActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grantPermissionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284C7',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  grantPermissionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  recheckPermissionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  recheckPermissionBtnText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  selectedAppsSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  selectedAppsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectedAppsCountText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  selectAppsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  selectAppsBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  noAppsSelectedHint: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  selectedAppsChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  selectedAppChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: '100%',
  },
  selectedAppChipLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  selectedAppChipDark: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
  },
  selectedAppChipText: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 140,
  },
});
