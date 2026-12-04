import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  inspectPermissionsStatus,
  openAndroidPermissionSettings,
  openAppInfoSettings,
  PermissionId,
  PermissionsSnapshot,
  PermissionStatusItem,
  requestOrOpenPermission,
} from '../services/permissionsService';

interface PermissionsGateScreenProps {
  onAllPermissionsGranted: () => void;
}

export const PermissionsGateScreen: React.FC<PermissionsGateScreenProps> = ({
  onAllPermissionsGranted,
}) => {
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [snapshot, setSnapshot] = useState<PermissionsSnapshot | null>(null);
  const [permanentlyDeniedMap, setPermanentlyDeniedMap] = useState<
    Partial<Record<PermissionId, boolean>>
  >({});

  const refreshPermissions = useCallback(async () => {
    if (Platform.OS !== 'android') {
      onAllPermissionsGranted();
      return;
    }

    try {
      setIsChecking(true);
      const next = await inspectPermissionsStatus(permanentlyDeniedMap);
      setSnapshot(next);
    } catch (e) {
      console.warn('[PermissionsGate] Inspect error:', e);
    } finally {
      setIsChecking(false);
    }
  }, [onAllPermissionsGranted, permanentlyDeniedMap]);

  useEffect(() => {
    refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshPermissions();
      }
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  const handleEnablePermission = async (item: PermissionStatusItem) => {
    if (item.isGranted) return;

    if (item.permanentlyDenied) {
      openAndroidPermissionSettings(item.id);
      return;
    }

    const res = await requestOrOpenPermission(item.id);
    if (res.permanentlyDenied) {
      setPermanentlyDeniedMap((prev) => ({ ...prev, [item.id]: true }));
    }
    await refreshPermissions();
  };

  const mandatoryItems = (snapshot?.items || []).filter(
    (item) => item.category === 'mandatory'
  );
  const featureItems = (snapshot?.items || []).filter(
    (item) => item.category === 'feature'
  );
  const allMandatoryGranted = Boolean(snapshot?.allMandatoryGranted);

  const renderPermissionCard = (item: PermissionStatusItem) => {
    const isGranted = item.isGranted;
    const isMandatory = item.category === 'mandatory';

    return (
      <View
        key={item.id}
        style={[
          styles.card,
          isGranted ? styles.cardGranted : isMandatory ? styles.cardPending : styles.cardOptional,
        ]}
      >
        <View
          style={[
            styles.cardIconWrap,
            isGranted ? styles.cardIconGranted : styles.cardIconPending,
          ]}
        >
          <Ionicons
            name={item.iconName}
            size={22}
            color={isGranted ? '#059669' : isMandatory ? '#D97706' : '#0284C7'}
          />
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>{item.name}</Text>
          </View>

          <View style={styles.badgesRow}>
            <View
              style={[
                styles.typeBadge,
                isMandatory ? styles.typeBadgeRequired : styles.typeBadgeOptional,
              ]}
            >
              <Text
                style={[
                  styles.typeBadgeText,
                  isMandatory ? styles.typeTextRequired : styles.typeTextOptional,
                ]}
              >
                {isMandatory ? 'Required' : 'Optional'}
              </Text>
            </View>

            <View
              style={[
                styles.badge,
                isGranted ? styles.badgeGranted : styles.badgePending,
              ]}
            >
              <Ionicons
                name={isGranted ? 'checkmark-circle' : 'alert-circle'}
                size={13}
                color={isGranted ? '#059669' : '#D97706'}
              />
              <Text
                style={[
                  styles.badgeText,
                  isGranted ? styles.badgeTextGranted : styles.badgeTextPending,
                ]}
              >
                {isGranted ? 'Granted' : 'Not Granted'}
              </Text>
            </View>
          </View>

          <Text style={styles.featureTag}>{item.featureTag}</Text>
          <Text style={styles.cardDescription}>{item.whyNeeded}</Text>

          {item.permanentlyDenied && !isGranted && (
            <View style={styles.deniedBox}>
              <Text style={styles.deniedText}>{item.settingsGuidance}</Text>
            </View>
          )}

          {!isGranted && (
            <>
              <TouchableOpacity
                onPress={() => handleEnablePermission(item)}
                style={[
                  styles.enableButton,
                  isMandatory ? styles.enableButtonPrimary : styles.enableButtonSecondary,
                ]}
              >
                <Ionicons
                  name={item.permanentlyDenied ? 'settings-outline' : 'shield-checkmark-outline'}
                  size={16}
                  color={isMandatory ? '#FFFFFF' : '#0284C7'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.enableButtonText,
                    isMandatory ? styles.enableButtonTextPrimary : styles.enableButtonTextSecondary,
                  ]}
                >
                  {item.permanentlyDenied ? 'Open Settings' : 'Enable Permission'}
                </Text>
              </TouchableOpacity>

              {!isMandatory && (
                <View style={{ marginTop: 8 }}>
                  <Text style={{ fontSize: 11.5, color: '#64748B', lineHeight: 16, marginBottom: 6 }}>
                    {item.settingsGuidance}
                  </Text>
                  <TouchableOpacity
                    onPress={openAppInfoSettings}
                    style={[styles.enableButton, styles.enableButtonSecondary]}
                  >
                    <Ionicons
                      name="key-outline"
                      size={15}
                      color="#0284C7"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[styles.enableButtonText, styles.enableButtonTextSecondary]}>
                      Unlock Restricted Settings (App Info)
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 44 },
      ]}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.iconCircle}>
            <Ionicons name="shield-checkmark" size={40} color="#0284C7" />
          </View>
          <Text style={styles.title}>Permissions Setup</Text>
          <Text style={styles.subtitle}>
            ConsisTrack only asks for permissions actually needed by active features.
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Mandatory Permissions</Text>
          <Text style={styles.sectionSubtitle}>
            Required for core task reminders & exact alarm triggers
          </Text>
        </View>
        <View style={styles.listContainer}>
          {mandatoryItems.map(renderPermissionCard)}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Feature-Specific Permissions</Text>
          <Text style={styles.sectionSubtitle}>
            Optional — enable now or later when turning on Lock Apps or Floating Alarms
          </Text>
        </View>
        <View style={styles.listContainer}>
          {featureItems.map(renderPermissionCard)}
        </View>

        <View style={styles.actions}>
          {isChecking ? (
            <ActivityIndicator size="large" color="#0284C7" style={{ marginVertical: 14 }} />
          ) : (
            <>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  if (allMandatoryGranted) {
                    onAllPermissionsGranted();
                  }
                }}
                disabled={!allMandatoryGranted}
                style={[
                  styles.primaryButton,
                  !allMandatoryGranted && styles.primaryButtonDisabled,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {allMandatoryGranted
                    ? 'Continue to ConsisTrack'
                    : 'Grant Mandatory Permissions to Continue'}
                </Text>
                {allMandatoryGranted && (
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color="#FFFFFF"
                    style={{ marginLeft: 8 }}
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={refreshPermissions}
                style={styles.checkAgainButton}
              >
                <Ionicons
                  name="refresh-outline"
                  size={16}
                  color="#64748B"
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.checkAgainText}>Recheck Permission Status</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  listContainer: {
    gap: 12,
    marginBottom: 22,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardGranted: {
    borderColor: '#A7F3D0',
  },
  cardPending: {
    borderColor: '#FDE68A',
  },
  cardOptional: {
    borderColor: '#E2E8F0',
  },
  cardIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cardIconGranted: {
    backgroundColor: '#ECFDF5',
  },
  cardIconPending: {
    backgroundColor: '#FFFBEB',
  },
  cardContent: {
    flex: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 6,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  typeBadgeRequired: {
    backgroundColor: '#FEE2E2',
  },
  typeBadgeOptional: {
    backgroundColor: '#E0F2FE',
  },
  typeBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  typeTextRequired: {
    color: '#DC2626',
  },
  typeTextOptional: {
    color: '#0369A1',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
    gap: 4,
  },
  badgeGranted: {
    backgroundColor: '#DCFCE7',
  },
  badgePending: {
    backgroundColor: '#FEF3C7',
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  badgeTextGranted: {
    color: '#059669',
  },
  badgeTextPending: {
    color: '#D97706',
  },
  featureTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284C7',
    marginBottom: 3,
  },
  cardDescription: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  deniedBox: {
    marginTop: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 9,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  deniedText: {
    fontSize: 11.5,
    color: '#B91C1C',
    lineHeight: 16,
    fontWeight: '500',
  },
  enableButton: {
    marginTop: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  enableButtonPrimary: {
    backgroundColor: '#0284C7',
  },
  enableButtonSecondary: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  enableButtonText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  enableButtonTextPrimary: {
    color: '#FFFFFF',
  },
  enableButtonTextSecondary: {
    color: '#0284C7',
  },
  actions: {
    gap: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButton: {
    width: '100%',
    backgroundColor: '#0284C7',
    paddingVertical: 15,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryButtonDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  checkAgainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  checkAgainText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
});
