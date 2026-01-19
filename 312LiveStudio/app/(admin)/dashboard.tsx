import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { useVisitors } from '@/contexts/VisitorContext';
import { useRooms } from '@/contexts/RoomContext';
import { Pressable } from 'react-native';
import { useBranch } from '@/contexts/BranchContext';

export default function AdminDashboard() {
  const { user, signOut } = useAuth();
  const { activeVisitors, visitorLogs } = useVisitors();
  const { rooms } = useRooms();
  const { activeBranch } = useBranch();

  const totalRooms = rooms.length;
  const activeRooms = new Set(activeVisitors.map((v) => v.roomId)).size;
  const totalStaff = 5; // From user data

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <View>
            <Text style={styles.welcomeText}>Welcome, {user?.name || user?.email}</Text>
            <Text style={styles.roleText}>Administrator</Text>
            <Text style={styles.branchText}>{activeBranch}</Text>
          </View>
          <Pressable onPress={signOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeVisitors.length}</Text>
            <Text style={styles.statLabel}>Active Visitors</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeRooms}</Text>
            <Text style={styles.statLabel}>Occupied Rooms</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{totalStaff}</Text>
            <Text style={styles.statLabel}>Staff Members</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{visitorLogs.length}</Text>
            <Text style={styles.statLabel}>Total Logs</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          {visitorLogs.slice(0, 5).length > 0 ? (
            visitorLogs.slice(0, 5).map((log) => (
              <View key={log.id} style={styles.activityItem}>
                <Text style={styles.activityText}>
                  <Text style={styles.activityName}>{log.visitorName}</Text> checked{' '}
                  {log.checkOutTime ? 'out' : 'in'} of Room {log.roomId}
                </Text>
                <Text style={styles.activityTime}>{log.checkInTime.toLocaleString()}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No recent activity</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Currently Active Visitors</Text>
          {activeVisitors.length > 0 ? (
            activeVisitors.map((visitor) => (
              <View key={visitor.id} style={styles.visitorItem}>
                <Text style={styles.visitorName}>{visitor.name}</Text>
                <Text style={styles.visitorPhone}>{visitor.phoneNumber}</Text>
                <Text style={styles.visitorRoom}>Room {visitor.roomId}</Text>
                <Text style={styles.visitorTime}>Since {visitor.checkInTime.toLocaleTimeString()}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No active visitors</Text>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  welcomeText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  roleText: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  branchText: {
    fontSize: 12,
    color: '#2069f1',
    marginTop: 2,
  },
  signOutButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#d32f2f',
    borderRadius: 6,
  },
  signOutText: {
    color: '#fff',
    fontWeight: '600',
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2069f1',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  section: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  activityItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  activityText: {
    fontSize: 14,
    color: '#666',
  },
  activityName: {
    fontWeight: '600',
    color: '#333',
  },
  activityTime: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  visitorItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  visitorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  visitorPhone: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  visitorRoom: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  visitorTime: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
    textAlign: 'center',
    padding: 20,
  },
});
