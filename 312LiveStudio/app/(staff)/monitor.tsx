import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVisitors } from '@/contexts/VisitorContext';
import { useAuth } from '@/contexts/AuthContext';
import { useRooms } from '@/contexts/RoomContext';
import { Pressable } from 'react-native';

export default function Monitor() {
  const { activeVisitors, getVisitorsByRoom } = useVisitors();
  const { signOut } = useAuth();
  const { rooms, getRoomById } = useRooms();

  const occupiedRooms = new Set(activeVisitors.map((v) => v.roomId));

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Text style={styles.title}>Monitor</Text>
          <Pressable onPress={signOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        {/* Room Status Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Room Status</Text>
          <View style={styles.roomGrid}>
            {rooms.map((room) => {
              const roomVisitors = getVisitorsByRoom(room.id);
              const isOccupied = roomVisitors.length > 0;
              const isFull = roomVisitors.length >= room.maxCapacity;
              return (
                <View
                  key={room.id}
                  style={[
                    styles.roomCard,
                    isFull ? styles.roomFull : isOccupied ? styles.roomOccupied : styles.roomAvailable,
                  ]}
                >
                  <Text style={styles.roomId}>{room.name}</Text>
                  <Text
                    style={[
                      styles.roomStatus,
                      isFull ? styles.statusFull : isOccupied ? styles.statusOccupied : styles.statusAvailable,
                    ]}
                  >
                    {isFull ? 'Full' : isOccupied ? 'Occupied' : 'Available'}
                  </Text>
                  <Text style={styles.roomCapacity}>
                    {roomVisitors.length}/{room.maxCapacity}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Current Visitors List */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Current Visitors</Text>
          {activeVisitors.length > 0 ? (
            activeVisitors.map((visitor) => {
              const room = getRoomById(visitor.roomId);
              return (
                <View key={visitor.id} style={styles.visitorCard}>
                  <Text style={styles.visitorName}>{visitor.name}</Text>
                  <Text style={styles.visitorPhone}>{visitor.phoneNumber}</Text>
                  <Text style={styles.visitorRoom}>Room {room?.name || visitor.roomId}</Text>
                  <Text style={styles.visitorTime}>
                    Checked in: {visitor.checkInTime.toLocaleString()}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyText}>No active visitors</Text>
          )}
        </View>

        {/* Temperature Monitoring Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Temperature Monitoring</Text>
          <View style={styles.tempPlaceholder}>
            <Text style={styles.tempText}>
              Temperature sensors will be integrated here
            </Text>
            <Text style={styles.tempSubtext}>
              This section will display real-time temperature data from PSense sensors
              for each room/ward
            </Text>
          </View>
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
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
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
  roomGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  roomCard: {
    width: '30%',
    minWidth: 100,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 2,
  },
  roomAvailable: {
    backgroundColor: '#e8f5e9',
    borderColor: '#4caf50',
  },
  roomOccupied: {
    backgroundColor: '#fff3e0',
    borderColor: '#ff9800',
  },
  roomFull: {
    backgroundColor: '#ffebee',
    borderColor: '#f44336',
  },
  roomId: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  roomStatus: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  statusAvailable: {
    color: '#4caf50',
  },
  statusOccupied: {
    color: '#ff9800',
  },
  statusFull: {
    color: '#f44336',
  },
  roomCapacity: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  visitorCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#f9f9f9',
  },
  visitorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  visitorPhone: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  visitorRoom: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  visitorTime: {
    fontSize: 12,
    color: '#999',
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    padding: 20,
    fontStyle: 'italic',
  },
  tempPlaceholder: {
    padding: 24,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    alignItems: 'center',
  },
  tempText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  tempSubtext: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
});
