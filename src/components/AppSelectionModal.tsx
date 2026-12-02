import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LockedAppInfo } from '../types';
import { getInstalledApps, InstalledAppEntry } from '../services/appLockService';
import { Palette } from '../theme/colors';

type FilterMode = 'all' | 'selected' | 'unselected';

interface AppSelectionModalProps {
  visible: boolean;
  isDark: boolean;
  initialSelectedApps: LockedAppInfo[];
  onCancel: () => void;
  onSave: (selectedApps: LockedAppInfo[]) => void;
}

export const AppSelectionModal: React.FC<AppSelectionModalProps> = ({
  visible,
  isDark,
  initialSelectedApps,
  onCancel,
  onSave,
}) => {
  const [installedApps, setInstalledApps] = useState<InstalledAppEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedMap, setSelectedMap] = useState<Record<string, LockedAppInfo>>({});
  const searchInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!visible) return;

    const initialMap: Record<string, LockedAppInfo> = {};
    for (const app of initialSelectedApps) {
      if (app?.packageName) {
        initialMap[app.packageName] = {
          packageName: app.packageName,
          appName: app.appName || app.packageName,
        };
      }
    }
    setSelectedMap(initialMap);
    setSearchQuery('');
    setFilterMode('all');

    let cancelled = false;
    setIsLoading(true);
    getInstalledApps()
      .then((apps) => {
        if (cancelled) return;
        const safeApps = apps.filter((a) => a.packageName !== 'com.consistrack.app');
        setInstalledApps(safeApps);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, initialSelectedApps]);

  const toggleApp = (app: InstalledAppEntry) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[app.packageName]) {
        delete next[app.packageName];
      } else {
        next[app.packageName] = {
          packageName: app.packageName,
          appName: app.appName,
        };
      }
      return next;
    });
  };

  const selectedCount = useMemo(() => Object.keys(selectedMap).length, [selectedMap]);

  const filteredApps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return installedApps.filter((app) => {
      const isSelected = Boolean(selectedMap[app.packageName]);
      if (filterMode === 'selected' && !isSelected) return false;
      if (filterMode === 'unselected' && isSelected) return false;
      if (query) {
        return (
          app.appName.toLowerCase().includes(query) ||
          app.packageName.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [installedApps, searchQuery, filterMode, selectedMap]);

  const handleSave = () => {
    const chosen = Object.values(selectedMap).sort((a, b) =>
      a.appName.localeCompare(b.appName)
    );
    onSave(chosen);
  };

  const bg = isDark ? Palette.canvas.dark : '#F8FAFC';
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const subTextColor = isDark ? '#94A3B8' : '#64748B';
  const borderColor = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const accentColor = isDark ? Palette.neon.cyan : '#0D9488';

  const renderAppRow = ({ item }: { item: InstalledAppEntry }) => {
    const isSelected = Boolean(selectedMap[item.packageName]);
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => toggleApp(item)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isSelected }}
        style={[
          styles.appRow,
          { backgroundColor: cardBg, borderBottomColor: borderColor },
        ]}
      >
        <View style={styles.appLeft}>
          {item.iconBase64 ? (
            <Image source={{ uri: item.iconBase64 }} style={styles.appIcon} />
          ) : (
            <View
              style={[
                styles.appIconFallback,
                { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' },
              ]}
            >
              <Ionicons name="apps-outline" size={22} color={subTextColor} />
            </View>
          )}
          <View style={styles.appMeta}>
            <Text style={[styles.appName, { color: textColor }]} numberOfLines={1}>
              {item.appName}
            </Text>
            <Text
              style={[
                styles.appStatus,
                { color: isSelected ? accentColor : subTextColor },
              ]}
            >
              {isSelected ? 'Locked during task' : 'Unlocked'}
            </Text>
          </View>
        </View>

        <View style={styles.appControls}>
          <Ionicons
            name={isSelected ? 'checkbox' : 'square-outline'}
            size={21}
            color={isSelected ? accentColor : subTextColor}
            style={{ marginRight: 10 }}
          />
          <Switch
            value={isSelected}
            onValueChange={() => toggleApp(item)}
            trackColor={{
              false: isDark ? '#334155' : '#CBD5E1',
              true: isDark ? 'rgba(0, 240, 255, 0.4)' : 'rgba(13, 148, 136, 0.35)',
            }}
            thumbColor={isSelected ? accentColor : isDark ? '#94A3B8' : '#FFFFFF'}
          />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: bg,
            paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 44,
          },
        ]}
      >
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={cardBg}
        />
        {/* Top App Bar matching App list design */}
        <View style={[styles.header, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
          <TouchableOpacity
            onPress={onCancel}
            accessibilityLabel="Back from App list"
            style={styles.headerIconBtn}
          >
            <Ionicons name="chevron-back" size={24} color={textColor} />
          </TouchableOpacity>

          <Text style={[styles.headerTitle, { color: textColor }]}>App list</Text>

          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={() => searchInputRef.current?.focus()}
              accessibilityLabel="Focus Search"
              style={styles.headerIconBtn}
            >
              <Ionicons name="search" size={21} color={textColor} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowFilters((v) => !v)}
              accessibilityLabel="Filter Apps"
              style={styles.headerIconBtn}
            >
              <Ionicons
                name="options-outline"
                size={21}
                color={showFilters || filterMode !== 'all' ? accentColor : textColor}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search & Summary Strip */}
        <View style={[styles.searchContainer, { backgroundColor: cardBg, borderBottomColor: borderColor }]}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                borderColor,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={subTextColor} />
            <TextInput
              ref={searchInputRef}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search installed apps..."
              placeholderTextColor={subTextColor}
              style={[styles.searchInput, { color: textColor }]}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={subTextColor} />
              </TouchableOpacity>
            )}
          </View>

          {showFilters && (
            <View style={styles.filterRow}>
              {(
                [
                  { id: 'all', label: `All (${installedApps.length})` },
                  { id: 'selected', label: `Locked (${selectedCount})` },
                  {
                    id: 'unselected',
                    label: `Unlocked (${Math.max(0, installedApps.length - selectedCount)})`,
                  },
                ] as { id: FilterMode; label: string }[]
              ).map((pill) => {
                const active = filterMode === pill.id;
                return (
                  <TouchableOpacity
                    key={pill.id}
                    onPress={() => setFilterMode(pill.id)}
                    style={[
                      styles.filterPill,
                      {
                        borderColor: active ? accentColor : borderColor,
                        backgroundColor: active
                          ? isDark
                            ? 'rgba(0, 240, 255, 0.14)'
                            : 'rgba(13, 148, 136, 0.12)'
                          : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: active ? accentColor : subTextColor },
                      ]}
                    >
                      {pill.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={styles.summaryRow}>
            <Text style={[styles.summaryText, { color: subTextColor }]}>
              {selectedCount} {selectedCount === 1 ? 'app' : 'apps'} selected to lock
            </Text>
            {selectedCount > 0 && (
              <TouchableOpacity onPress={() => setSelectedMap({})}>
                <Text style={[styles.clearText, { color: '#EF4444' }]}>Clear selection</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Installed Apps List */}
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={accentColor} />
            <Text style={[styles.emptyTitle, { color: textColor, marginTop: 12 }]}>
              Loading installed apps...
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredApps}
            keyExtractor={(item) => item.packageName}
            renderItem={renderAppRow}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={
              filteredApps.length === 0 ? styles.emptyContainer : styles.listContent
            }
            ListEmptyComponent={
              <View style={styles.centerState}>
                <Ionicons name="apps-outline" size={44} color={subTextColor} />
                <Text style={[styles.emptyTitle, { color: textColor, marginTop: 10 }]}>
                  No matching applications found
                </Text>
                <Text style={[styles.emptySubtitle, { color: subTextColor }]}>
                  Critical phone, settings, launcher, and ConsisTrack system apps are safely excluded.
                </Text>
              </View>
            }
          />
        )}

        {/* Bottom Action Bar */}
        <View style={[styles.footer, { backgroundColor: cardBg, borderTopColor: borderColor }]}>
          <TouchableOpacity
            onPress={onCancel}
            style={[styles.footerBtn, styles.cancelBtn, { borderColor }]}
          >
            <Text style={[styles.cancelBtnText, { color: textColor }]}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSave}
            style={[styles.footerBtn, styles.saveBtn, { backgroundColor: accentColor }]}
          >
            <Text style={[styles.saveBtnText, { color: isDark ? '#0F172A' : '#FFFFFF' }]}>
              Save Selected Apps ({selectedCount})
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchContainer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: 16,
  },
  emptyContainer: {
    flexGrow: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  appLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  appIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  appIconFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appMeta: {
    marginLeft: 14,
    flex: 1,
  },
  appName: {
    fontSize: 15,
    fontWeight: '600',
  },
  appStatus: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  appControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  footerBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    flex: 0.4,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 0.6,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
});
