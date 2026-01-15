/**
 Integrating the Database onto App
 * 
 * Steps for using the database in your hospital smart system
 */

/*
===========================================
STEP 1: Use DAOs in Your Pages
===========================================

Import and use DAO methods in your page components.
*/

// Example: app/(tabs)/index.tsx - Admin Dashboard
import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { VisitorDAO, StaffDAO, WaitingListDAO } from '../../db/dao';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    loadDashboardData(); 
  }, []);

  async function loadDashboardData() {
    try {
      const [visitorStats, staffStats, waitingStats] = await Promise.all([
        VisitorDAO.getVisitorStatistics(),
        StaffDAO.getStaffStatistics(),
        WaitingListDAO.getWaitingListStatistics()
      ]);

      setStats({
        visitors: visitorStats,
        staff: staffStats,
        waiting: waitingStats
      });
    } catch (error) {
      console.error('Error loading dashboard:', error);
    }
  }

  if (!stats) return <Text>Loading...</Text>;

  return (
    <ScrollView>
      <Text>Total Patients: {stats.visitors.totalVisitors}</Text>
      <Text>Active Patients: {stats.visitors.activeVisitors}</Text>
      <Text>Total Staff: {stats.staff.totalStaff}</Text>
      <Text>Waiting List: {stats.waiting.waitingCount}</Text>
    </ScrollView>
  );
}

/*
===========================================
STEP 2: Staff Page - View Assigned Patients
===========================================
*/

// Example: app/(tabs)/register.tsx - Staff Login/View
import { useState } from 'react';
import { View, Text, Button, FlatList } from 'react-native';
import { StaffDAO, WaitingListDAO } from '../../db/dao';

export default function StaffPage() {
  const [staff, setStaff] = useState(null);
  const [patients, setPatients] = useState([]);
  const [queue, setQueue] = useState([]);

  async function loginStaff(staffEmail) {
    try {
      const staffMember = await StaffDAO.getStaffByEmail(staffEmail);
      if (staffMember) {
        setStaff(staffMember);
        await loadStaffData(staffMember.staffID);
      }
    } catch (error) {
      console.error('Error logging in:', error);
    }
  }

  async function loadStaffData(staffID) {
    try {
      const [assignedPatients, waitingQueue] = await Promise.all([
        StaffDAO.getAssignedVisitors(staffID, staff.staffType === 'nurse' ? 'nurse' : 'doctor'),
        WaitingListDAO.getStaffQueue(staffID, 'waiting')
      ]);

      setPatients(assignedPatients);
      setQueue(waitingQueue);
    } catch (error) {
      console.error('Error loading staff data:', error);
    }
  }

  async function processNextPatient() {
    if (queue.length > 0) {
      try {
        const next = queue[0];
        await WaitingListDAO.startProcessing(next.waitingID);
        await StaffDAO.updateAvailability(staff.staffID, false);
        await loadStaffData(staff.staffID);
      } catch (error) {
        console.error('Error processing patient:', error);
      }
    }
  }

  return (
    <View>
      {staff ? (
        <>
          <Text>Welcome, {staff.firstName} {staff.lastName}</Text>
          <Text>Assigned Patients: {patients.length}</Text>
          <Text>Waiting Queue: {queue.length}</Text>
          
          <Button title="See Next Patient" onPress={processNextPatient} />

          <FlatList
            data={patients}
            keyExtractor={(item) => item.visitorID.toString()}
            renderItem={({ item }) => (
              <View>
                <Text>{item.firstName} {item.lastName}</Text>
                <Text>{item.medicalCondition}</Text>
              </View>
            )}
          />
        </>
      ) : (
        <Button title="Login" onPress={() => loginStaff('jane.smith@hospital.com')} />
      )}
    </View>
  );
}

/*
===========================================
STEP 3: Map Creator Page - Manage Hospital Maps
===========================================
*/

// Example: app/(tabs)/mapcreator.tsx
import { useEffect, useState } from 'react';
import { View, Button, TextInput } from 'react-native';
import { MapDAO, WardDAO } from '../../db/dao';

export default function MapCreatorPage() {
  const [maps, setMaps] = useState([]);
  const [selectedMap, setSelectedMap] = useState(null);
  const [wards, setWards] = useState([]);

  useEffect(() => {
    loadMaps();
  }, []);

  async function loadMaps() {
    try {
      const allMaps = await MapDAO.getAllMaps();
      setMaps(allMaps);
      if (allMaps.length > 0) {
        selectMap(allMaps[0].mapID);
      }
    } catch (error) {
      console.error('Error loading maps:', error);
    }
  }

  async function selectMap(mapID) {
    try {
      const mapData = await MapDAO.getMapWithLayout(mapID);
      const mapWards = await MapDAO.getWardsByMap(mapID);
      setSelectedMap(mapData);
      setWards(mapWards);
    } catch (error) {
      console.error('Error loading map:', error);
    }
  }

  async function createNewMap() {
    try {
      const newMap = await MapDAO.createMap({
        mapName: 'New Hospital Floor',
        rows: 10,
        columns: 10,
        description: 'New floor layout'
      });
      await loadMaps();
    } catch (error) {
      console.error('Error creating map:', error);
    }
  }

  async function addWard() {
    if (!selectedMap) return;
    
    try {
      const newWard = await WardDAO.createWard({
        roomName: 'New Room',
        maxOccupancy: 4,
        size: 50,
        mapID: selectedMap.mapID,
        gridRow: 0,
        gridColumn: 0,
        roomType: 'general'
      });
      await selectMap(selectedMap.mapID);
    } catch (error) {
      console.error('Error adding ward:', error);
    }
  }

  return (
    <View>
      <Button title="Create New Map" onPress={createNewMap} />
      <Button title="Add Ward" onPress={addWard} />
      {/* Render your grid map here using the GridMap component */}
      {selectedMap && (
        <Text>
          Map: {selectedMap.mapName} ({selectedMap.rows}x{selectedMap.columns})
        </Text>
      )}
    </View>
  );
}

/*
===========================================
STEP 4: Settings Page - View Statistics
===========================================
*/

// Example: app/(tabs)/settings.tsx
import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Button } from 'react-native';
import { 
  MapDAO, 
  WardDAO, 
  VisitorDAO, 
  StaffDAO, 
  WaitingListDAO 
} from '../../db/dao';
import { resetDatabase } from '../../db/db';

export default function SettingsPage() {
  const [statistics, setStatistics] = useState(null);

  useEffect(() => {
    loadStatistics();
  }, []);

  async function loadStatistics() {
    try {
      const [
        maps,
        visitors,
        staff,
        waiting
      ] = await Promise.all([
        MapDAO.getAllMaps(),
        VisitorDAO.getVisitorStatistics(),
        StaffDAO.getStaffStatistics(),
        WaitingListDAO.getWaitingListStatistics()
      ]);

      setStatistics({
        totalMaps: maps.length,
        visitors,
        staff,
        waiting
      });
    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  }

  async function handleResetDatabase() {
    try {
      await resetDatabase();
      await loadStatistics();
      alert('Database reset successfully');
    } catch (error) {
      console.error('Error resetting database:', error);
      alert('Failed to reset database');
    }
  }

  if (!statistics) return <Text>Loading...</Text>;

  return (
    <ScrollView>
      <Text style={{ fontSize: 24, fontWeight: 'bold' }}>System Statistics</Text>
      
      <View style={{ marginTop: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Maps</Text>
        <Text>Total Maps: {statistics.totalMaps}</Text>
      </View>

      <View style={{ marginTop: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Visitors</Text>
        <Text>Total: {statistics.visitors.totalVisitors}</Text>
        <Text>Active: {statistics.visitors.activeVisitors}</Text>
        <Text>Discharged: {statistics.visitors.dischargedVisitors}</Text>
      </View>

      <View style={{ marginTop: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Staff</Text>
        <Text>Total Staff: {statistics.staff.totalStaff}</Text>
        <Text>Nurses: {statistics.staff.totalNurses}</Text>
        <Text>Doctors: {statistics.staff.totalDoctors}</Text>
        <Text>Admins: {statistics.staff.totalAdmins}</Text>
        <Text>Available: {statistics.staff.availableStaff}</Text>
      </View>

      <View style={{ marginTop: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Waiting List</Text>
        <Text>Total Entries: {statistics.waiting.totalEntries}</Text>
        <Text>Waiting: {statistics.waiting.waitingCount}</Text>
        <Text>In Progress: {statistics.waiting.inProgressCount}</Text>
        <Text>Completed: {statistics.waiting.completedCount}</Text>
      </View>

      <Button 
        title="Reset Database (Caution!)" 
        onPress={handleResetDatabase}
        color="red"
      />
    </ScrollView>
  );
}

/*
===========================================
QUICK REFERENCE: Common Operations
===========================================

// Get all active patients
const activePatients = await VisitorDAO.getActiveVisitors();

// Find available nurses
const nurses = await StaffDAO.getNurses(true);

// Get high priority waiting list
const urgent = await WaitingListDAO.getHighPriorityEntries();

// Admit new patient
await VisitorDAO.createVisitor({
  firstName: 'John',
  lastName: 'Doe',
  phoneNumber: '555-1234',
  medicalCondition: 'Checkup'
});

// Transfer patient to another room
await VisitorDAO.transferToRoom(visitorID, newRoomID);

// Add to waiting list
await WaitingListDAO.addToWaitingList({
  visitorID: 1,
  requestedStaffID: 2,
  urgency: 1,
  reason: 'Emergency'
});

// Check staff location
const location = await WaitingListDAO.getStaffLocation(staffID);

===========================================
*/
