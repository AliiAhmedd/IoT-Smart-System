import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVisitors } from '@/contexts/VisitorContext';
import { useBranch } from '@/contexts/BranchContext';
import ConfirmModal from '@/components/ConfirmModal';
import { SERVER_URL } from '@/data/config';
import { useDomain } from '@/contexts/DomainContext';

type UnifiedLog = {
  logID: number;
  logType: 'visitor' | 'alert';
  title: string;
  subtitle?: string | null;
  roomID?: number | null;
  timestamp: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  duration?: number | null;
  phoneNumber?: string | null;
  alertType?: string | null;
  status?: string | null;
  description?: string | null;
  roomName?: string | null;
};

export default function VisitorLogs() {
  const { domain, theme, setDomain } = useDomain();
  const roomType = domain == "zoo" ? "cage" : domain == "hospital" ? "ward" : "room";

  const { clearLogs } = useVisitors();
  const { activeBranch } = useBranch();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRoom, setFilterRoom] = useState('');
  const [clearLogsConfirmVisible, setClearLogsConfirmVisible] = useState(false);
  const [isClearingLogs, setIsClearingLogs] = useState(false);
  const [logs, setLogs] = useState<UnifiedLog[]>([]);

  const loadLogs = async () => {
    try {
      const response = await fetch(`${SERVER_URL}/api/logs?limit=500`);
      const data = await response.json();
      setLogs(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load logs:", error);
      setLogs([]);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [activeBranch]);

  const filteredLogs = useMemo(() => logs.filter((log) => {
    const nameOrCode = (log.title ?? "").toLowerCase();
    const message = (log.description ?? "").toLowerCase();
    const room = String(log.roomID ?? "").toLowerCase();
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      nameOrCode.includes(query) ||
      message.includes(query) ||
      room.includes(query);
    const matchesRoom = !filterRoom || String(log.roomID ?? "") === filterRoom;
    return matchesSearch && matchesRoom;
  }), [logs, searchQuery, filterRoom]);

const clearingLogsPopup = () => {
    setClearLogsConfirmVisible(true);
  };

  const handleClearLogs = async () => {
    try {
      setIsClearingLogs(true);
      await clearLogs();
      await loadLogs();
    } finally {
      setIsClearingLogs(false);
      setClearLogsConfirmVisible(false);
    }
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return 'N/A';
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return 'N/A';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString();
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Text style={styles.title}>Logs</Text>
          <Text style={styles.subtitle}>{activeBranch}</Text>
        </View>

        <View style={styles.filters}>
          
          <TextInput
            style={styles.searchInput}
            placeholder={`Search by visitor, alert, or ${roomType}...`}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <TextInput
            style={styles.filterInput}
            placeholder="Filter by cage ID..."
            value={filterRoom}
            onChangeText={setFilterRoom}
          />
        </View>
        <View style={styles.actionsRow}>
          <Pressable
          onPress={()=>clearingLogsPopup()}
          disabled={isClearingLogs}
          style={({ pressed }) => [
              styles.clearLogsButton,
              pressed && !isClearingLogs && styles.clearLogsButtonPressed,
              isClearingLogs && styles.clearLogsButtonDisabled,
            ]}
          >
            <Text style={styles.statusText}>
              Clear Logs
            </Text>
          </Pressable> 

        </View>
        <View>
        <ConfirmModal
          visible={clearLogsConfirmVisible}
          title="Clear Logs"
          message="Are you sure you want to clear all the logs? This action is permanent and they will be lost forever."
          cancelText="Cancel"
          confirmText="Clear Logs"
          destructive
          disabled={isClearingLogs}
          onCancel={() => {
            if (!isClearingLogs) {
              setClearLogsConfirmVisible(false);
            }
          }}
          onConfirm={handleClearLogs}
        />

        </View>
        <View style={styles.logsList}>
          {filteredLogs.length > 0 ? (
            filteredLogs.map((log) => (
              <View key={`${log.logType}-${log.logID}`} style={styles.logCard}>
                <View style={styles.logHeader}>
                  <Text style={styles.visitorName}>{log.title}</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      log.logType === 'alert'
                        ? styles.statusAlert
                        : log.checkOutTime
                          ? styles.statusCompleted
                          : styles.statusActive,
                    ]}
                  >
                    <Text style={styles.statusText}>
                      {log.logType === 'alert'
                        ? (log.status || 'Alert')
                        : log.checkOutTime
                          ? 'Checked Out'
                          : 'Active'}
                    </Text>
                  </View>
                </View>

                <View style={styles.logDetails}>
                  {log.subtitle ? (
                    <View style={styles.logRow}>
                      <Text style={styles.logLabel}>Type:</Text>
                      <Text style={styles.logValue}>{log.subtitle}</Text>
                    </View>
                  ) : null}

                  <View style={styles.logRow}>
                    <Text style={styles.logLabel}>Cage:</Text>
                    <Text style={styles.logValue}>{log.roomID ?? 'N/A'}</Text>
                  </View>

                  <View style={styles.logRow}>
                    <Text style={styles.logLabel}>
                      {log.logType === 'alert' ? 'Time:' : 'Check-in:'}
                    </Text>
                    <Text style={styles.logValue}>
                      {formatDateTime(log.logType === 'alert' ? log.timestamp : log.checkInTime)}
                    </Text>
                  </View>

                  {log.logType === 'visitor' && log.phoneNumber ? (
                    <View style={styles.logRow}>
                      <Text style={styles.logLabel}>Phone:</Text>
                      <Text style={styles.logValue}>{log.phoneNumber}</Text>
                    </View>
                  ) : null}

                  {log.logType === 'visitor' && log.checkOutTime ? (
                    <View style={styles.logRow}>
                      <Text style={styles.logLabel}>Check-out:</Text>
                      <Text style={styles.logValue}>
                        {formatDateTime(log.checkOutTime)}
                      </Text>
                    </View>
                  ) : null}

                  {log.logType === 'visitor' && log.duration !== undefined && log.duration !== null ? (
                    <View style={styles.logRow}>
                      <Text style={styles.logLabel}>Duration:</Text>
                      <Text style={styles.logValue}>{formatDuration(log.duration)}</Text>
                    </View>
                  ) : null}

                  {log.logType === 'alert' && log.description ? (
                    <View style={styles.logRow}>
                      <Text style={styles.logLabel}>Details:</Text>
                      <Text style={styles.logValue}>{log.description}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No logs found</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  subtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  filters: {
    padding: 16,
    gap: 12,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  filterInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  logsList: {
    padding: 16,
  },
  actionsRow:{
    paddingHorizontal:16,
    paddingBottom:4,
    alignItems:'flex-end',
  },
    clearLogsButton: {
    backgroundColor: '#d32f2f',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 118,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  clearLogsButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  clearLogsButtonDisabled: {
    opacity: 0.6,
  },
  clearLogsButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  logCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  visitorName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusActive: {
    backgroundColor: '#4caf50',
  },
  statusCompleted: {
    backgroundColor: '#999',
  },
  statusAlert: {
    backgroundColor: '#d32f2f',
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  logDetails: {
    gap: 8,
  },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  logLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  logValue: {
    fontSize: 14,
    color: '#333',
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    padding: 40,
    fontStyle: 'italic',
  },
});
