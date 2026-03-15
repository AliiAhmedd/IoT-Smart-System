import { useAuth } from "@/contexts/AuthContext";
import { useBranch } from "@/contexts/BranchContext";
import { useRooms } from "@/contexts/RoomContext";
import { useVisitors } from "@/contexts/VisitorContext";
import { useAppointments } from "@/contexts/AppointmentContext";
import { useWorkingHours } from "@/contexts/WorkingHoursContext";
import { useStaff } from "@/contexts/StaffContext";
import {SERVER_URL} from '@/data/config';
import axios from "axios";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDomain } from "@/contexts/DomainContext";

export default function Reception() {
  const { checkIn, checkOut, activeVisitors, visitorLogs, loadData } = useVisitors();
  const { signOut, role } = useAuth();
  const { rooms, getRoomById, loadRooms } = useRooms();
  const { domain, theme } = useDomain();
  const { appointments, getAppointmentById } = useAppointments();
  const { refreshWorkingHours } = useWorkingHours();
  const { activeBranch } = useBranch();
  const { staff, loadStaff, createStaff } = useStaff();
  
  //domain check for zoo-specific labels
  const isZooDomain = domain === "zoo";
  const [visitorName, setVisitorName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [roomId, setRoomId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [zooKeeperName, setZooKeeperName] = useState("");
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(
    null,
  );
  const [roomDropdownVisible, setRoomDropdownVisible] = useState(false);
  const [appointmentDropdownVisible, setAppointmentDropdownVisible] =
    useState(false);

  React.useEffect(() => { //this is needed to load staff for zoo keeper lookup
    if (isZooDomain) {
      loadStaff();
    }
  }, [isZooDomain]);

  // Find or create zoo keeper by name
  const findOrCreateZooKeeper = async (name: string): Promise<number | null> => {
    const trimmedName = name.trim();
    if (!trimmedName) return null;
    
    // Check if staff already exists (case-insensitive)
    const existingStaff = staff.find(
      s => s.name.toLowerCase() === trimmedName.toLowerCase()
    );
    
    if (existingStaff) {
      console.log("Found existing zoo keeper:", existingStaff.staffID, existingStaff.name);
      return existingStaff.staffID;
    }
    
    // Create new zoo keeper
    try {
      const result = await createStaff({
        name: trimmedName,
        staffType: "zoo_keeper"
      });
      // createStaff returns staffID (number) despite type saying Staff
      const newStaffId = typeof result === 'number' ? result : (result as any)?.staffID ?? (result as any);
      console.log("Created new zoo keeper:", newStaffId, trimmedName);
      await loadStaff(); // Refresh staff list
      return newStaffId;
    } catch (error) {
      console.error("Failed to create zoo keeper:", error);
      return null;
    }
  };

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}\n\n${message}`);
      return;
    }
    Alert.alert(title, message);
  };

  const getAvailableRooms = () => {
    return rooms.filter((room) => {
      const roomVisitors = activeVisitors.filter(
        (v) => v.roomId === room.id || v.roomId === room.name,
      );
      return roomVisitors.length < room.maxCapacity;
    });
  };

  const availableRooms = getAvailableRooms();
  const occupiedRooms = new Set(activeVisitors.map((v) => v.roomId));

  const handleCheckIn = async () => {
    // Zoo mode: cage required, session optional
    if (isZooDomain) {
      if (!visitorName.toString().trim() || !phoneNumber.toString().trim()) {
        showAlert("Error", "Please enter visitor name and phone number");
        return;
      }
      
      let targetRoomId: number | null = null;
      let zooKeeperStaffId: number | null = null;
      
      // If session is selected, use session's cage
      if (appointmentId) {
        const selectedAppointment = getAppointmentById(appointmentId);
        if (!selectedAppointment) {
          showAlert("Error", "Invalid session selected");
          return;
        }
        const sessionRoomId = selectedAppointment.roomId;
        if (!sessionRoomId) {
          showAlert("Error", "Session has no cage assigned");
          return;
        }
        targetRoomId = typeof sessionRoomId === 'string' ? parseInt(sessionRoomId, 10) : sessionRoomId;
      } else {
        // No session - require manual cage selection for regular visitor
        if (!roomId.toString().trim()) {
          showAlert("Error", "Please select a cage");
          return;
        }
        targetRoomId = typeof roomId === 'string' ? parseInt(roomId, 10) : roomId;
      }
      
      const selectedRoom = getRoomById(targetRoomId);
      if (!selectedRoom) {
        showAlert("Error", "Cage not found");
        return;
      }
      
      // If zoo keeper name is provided, find or create them
      if (zooKeeperName.trim()) {
        zooKeeperStaffId = await findOrCreateZooKeeper(zooKeeperName);
        if (!zooKeeperStaffId) {
          showAlert("Error", "Failed to register zoo keeper"); 
          return;
        }
      }

      try {
        // Pass zoo keeper staff ID to check-in for hour tracking
        await checkIn(visitorName.trim(), phoneNumber.trim(), selectedRoom.id, appointmentId || undefined, zooKeeperStaffId || undefined);
        await loadData();
        await refreshWorkingHours();
        await loadRooms();
        showAlert("Success", "Visitor checked in successfully");
        setVisitorName("");
        setPhoneNumber("");
        setRoomId("");
        setAppointmentId("");
        setZooKeeperName("");
      } catch (error: any) {
        const errorCode = error?.response?.data?.error;
        const errorMessage = error?.response?.data?.message;

        if (errorCode === "room_full") {
          showAlert("Cage Full", errorMessage || `Cage is at capacity. Visitor has been sent to the Waiting Area.`);
          await loadData();
          await refreshWorkingHours();
          await loadRooms();
        } else if (errorCode === "private_session") {
          showAlert("Private Session in Progress", errorMessage || `A private photography session is currently in progress. Visitor has been sent to the Waiting Area.`);
          await loadData();
          await refreshWorkingHours();
          await loadRooms();
        } else if (errorCode === "private_session_needs_empty") {
          showAlert("Cage Not Empty", errorMessage || `This private session requires an empty cage but there are still visitors inside. Visitor has been sent to the Waiting Area.`);
          await loadData();
          await refreshWorkingHours();
          await loadRooms();
        } else if (errorCode === "waiting_area_missing") {
          showAlert("Cannot Check-In", errorMessage || "Waiting Area was not found.");
        } else {
          showAlert("Error", errorMessage || "Failed to check in visitor");
        }
      }
      return;
    }

    if (!visitorName.toString().trim() || !phoneNumber.toString().trim() || !roomId.toString().trim()) {
      showAlert("Error", "Please enter visitor name, phone number, and select a room");
      return;
    }

    const roomIdNumber = typeof roomId === 'string' ? parseInt(roomId, 10) : roomId;
    const selectedRoom = getRoomById(roomIdNumber);
    if (!selectedRoom) {
      showAlert("Error", "Invalid room selected");
      return;
    }

    if (appointmentId) {
      const selectedAppointment = getAppointmentById(appointmentId);
      if (!selectedAppointment) {
        showAlert("Error", "Invalid appointment selected");
        return;
      }
    }

    // Check if cage is at max capacity
    const roomVisitors = activeVisitors.filter(
      (v) => v.roomId === selectedRoom.id || v.roomId === selectedRoom.name,
    );
    if (roomVisitors.length >= selectedRoom.maxCapacity) {
      showAlert(
        "Cage Full",
        `Cage ${selectedRoom.name} is at maximum capacity (${selectedRoom.maxCapacity}). Please wait until someone checks out.`,
      );
      return;
    }

    try {
      await checkIn(
        visitorName.trim(),
        phoneNumber.trim(),
        selectedRoom.id,
        appointmentId || undefined,
      );
      await loadData();
      await refreshWorkingHours();
      await loadRooms();
      showAlert("Success", "Visitor checked in successfully");
      setVisitorName("");
      setPhoneNumber("");
      setRoomId("");
      setAppointmentId("");
    } catch (error: any) {
      const errorCode = error?.response?.data?.error;
      const errorMessage = error?.response?.data?.message;

      // Handle room full - visitor sent to waiting area
      if (errorCode === "room_full") {
        const title = isZooDomain ? "Cage Full" : "Room Full";
        const fallback = isZooDomain 
          ? `Cage is at capacity. Visitor has been sent to the Waiting Area.`
          : `Room is at capacity. Visitor has been sent to the Waiting Area.`;
        showAlert(title, errorMessage || fallback);
        await loadData();
        await refreshWorkingHours();
        await loadRooms();
      }
      // Handle private session blocking normal visitor - visitor sent to waiting area (zoo domain)
      else if (errorCode === "private_session") {
        showAlert("Private Session in Progress", errorMessage || `A private photography session is currently in progress. Visitor has been sent to the Waiting Area.`);
        await loadData();
        await refreshWorkingHours();
        await loadRooms();
      }
      // Handle private visitor trying to enter occupied cage - visitor sent to waiting area (zoo domain)
      else if (errorCode === "private_session_needs_empty") {
        showAlert("Cage Not Empty", errorMessage || `This private session requires an empty cage but there are still visitors inside. Visitor has been sent to the Waiting Area.`);
        await loadData();
        await refreshWorkingHours();
        await loadRooms();
      }
      // Handle staff unavailable (hospital domain)
      else if (errorCode === "staff_unavailable") {
        const fallbackMessage = isZooDomain
          ? `Can't check-in visitor, "${visitorName.trim()}" as their photographer is busy. Visitor has been sent to the Waiting Area.`
          : `Can't check-in visitor, "${visitorName.trim()}" as their doctor is busy. Visitor has been sent to the Waiting Area.`;
        showAlert("Cannot Check-In", errorMessage || fallbackMessage);
        await loadData();
        await refreshWorkingHours();
        await loadRooms();
      }
      // Handle waiting area not found
      else if (errorCode === "waiting_area_missing") {
        const fallback = isZooDomain
          ? "Waiting Area cage was not found."
          : "Waiting Area room was not found.";
        showAlert("Cannot Check-In", errorMessage || fallback);
      }
      // Generic error
      else {
        showAlert("Error", errorMessage || "Failed to check in visitor");
      }
    }
  };

  const selectRoom = (room: { id: number; name: string }) => {
    setRoomId(room.id.toString());
    setRoomDropdownVisible(false);
  };

  const handleCheckOut = async () => {
    console.log("start checkout");
    if (!selectedVisitorId) {
      showAlert("Error", "Please select a visitor to check out");
      return;
    }

    try {
      console.log("Starting check out for visitor ID:",selectedVisitorId);
      await checkOut(parseInt(selectedVisitorId));
      console.log("Checkout ok");
      // Reload visitor data to update room occupancy
      //await loadData();
      console.log("load fine no error");
      await refreshWorkingHours();
      console.log("refresh work hrs no error");
      await loadRooms();
      console.log("Load rooms okay");
      showAlert("Success", "Visitor checked out successfully");
      setSelectedVisitorId(null);
    } catch (error) {
      showAlert("Error", "Failed to check out visitor");
      console.log("Check-out error:", error);
    }
  };

  /* if (role !== 'reception') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permissionContainer}>
          <Text style={styles.permissionText}>
            You do not have permission to view this data. Please contact the administrator.
          </Text>
        </View>
      </SafeAreaView>
    );
  } */

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Reception</Text>
            <Text style={styles.subtitle}>{activeBranch}</Text>
          </View>
          <Pressable onPress={signOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        {/* Check In Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Check In Visitor</Text>
          <TextInput
            style={styles.input}
            placeholder="Visitor Name"
            value={visitorName}
            onChangeText={setVisitorName}
          />
          <TextInput
            style={styles.input}
            placeholder="Phone Number"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
          />

          {/* Cage dropdown - always shown */}
          <Pressable
            style={styles.dropdownButton}
            onPress={() => setRoomDropdownVisible(true)}
          >
            <Text
              style={roomId ? styles.dropdownText : styles.dropdownPlaceholder}
            >
              {roomId ? getRoomById(typeof roomId === 'string' ? parseInt(roomId, 10) : roomId)?.name || roomId : (isZooDomain ? "Select Cage" : "Select Room")}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </Pressable>

          {/* Zoo Mode: Zoo Keeper name input */}
          {isZooDomain && (
            <TextInput
              style={styles.input}
              placeholder="Zoo Keeper Name (Optional)"
              value={zooKeeperName}
              onChangeText={setZooKeeperName}
            />
          )}

          <Pressable
            style={styles.dropdownButton}
            onPress={() => setAppointmentDropdownVisible(true)}
          >
            <Text
              style={
                appointmentId ? styles.dropdownText : styles.dropdownPlaceholder
              }
            >
              {appointmentId ? (() => {
                const selectedAppointment = getAppointmentById(appointmentId);
                if (!selectedAppointment) return appointmentId;
                
                // For zoo domain, display "{visitorName} Photography Session"
                if (isZooDomain) {
                  const visitorName = selectedAppointment.visitorName || selectedAppointment.visitorId || "Unknown";
                  return `${visitorName} Photography Session`;
                }
                
                // For hospital domain, display appointment name (difficulty level)
                return selectedAppointment.name || appointmentId;
              })() : (isZooDomain ? "Select Session (Optional)" : "Select Appointment")}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </Pressable>
          <Pressable
            style={[styles.checkInButton, { backgroundColor: theme.primary }]}
            onPress={handleCheckIn}
          >
            <Text style={styles.buttonText}>Check In</Text>
          </Pressable>
          <Pressable
            style={[
              styles.saveToServerButton,
              { backgroundColor: theme.primary },
            ]}
            onPress={async () => {
              try {
                console.log("Saving visitors to server");
                console.log("Active Branch:", activeBranch);
                console.log("Active Visitors:", activeVisitors.length);

                // Send current visitor state to backend
                const response = await axios.post(
                  `${SERVER_URL}/api/visitors/sync`,
                  {
                    visitors: activeVisitors.map((v) => ({
                      name: v.visitorName,
                      phoneNumber: v.phoneNumber,
                      roomId: v.roomId,
                    })),
                  },
                );

                Alert.alert(
                  "Success",
                  `${response.data.synced} visitors saved to database for ${activeBranch}`,
                );

                // Reload visitor data after save (same pattern as map layout)
                await loadData();
              } catch (error) {
                console.error("Sync error:", error);
                Alert.alert("Error", "Failed to save visitors to server");
              }
            }}
          >
            <Text style={styles.saveToServerButtonText}>
              Save Visitors to Server
            </Text>
          </Pressable>
        </View>

        {/* Cage Dropdown Modal */}
        <Modal
          visible={roomDropdownVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setRoomDropdownVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {isZooDomain ? "Select Cage" : "Select Room"}
              </Text>
              <FlatList
                data={availableRooms}
                keyExtractor={(item) => item.id.toString()}
                renderItem={({ item }) => {
                  const roomVisitors = activeVisitors.filter(
                    (v) => v.roomId === item.id || v.roomId === item.name,
                  );
                  const isFull = roomVisitors.length >= item.maxCapacity;
                  return (
                    <Pressable
                      style={[
                        styles.roomOption,
                        isFull && styles.roomOptionDisabled,
                      ]}
                      onPress={() => !isFull && selectRoom(item)}
                      disabled={isFull}
                    >
                      <Text style={styles.roomOptionText}>
                        {item.name} ({roomVisitors.length}/{item.maxCapacity})
                      </Text>
                      {isFull && <Text style={styles.fullText}>Full</Text>}
                    </Pressable>
                  );
                }}
              />
              <Pressable
                style={styles.closeButton}
                onPress={() => setRoomDropdownVisible(false)}
              >
                <Text style={styles.closeButtonText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Appointment Dropdown Modal */}
        <Modal
          visible={appointmentDropdownVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setAppointmentDropdownVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>{isZooDomain ? "Select Session (Optional)" : "Select Appointment"}</Text>
              {(() => {
                if (!appointments || appointments.length === 0) {
                  return (
                    <View style={styles.emptyAppointmentContainer}>
                      <Text style={styles.emptyAppointmentText}>
                        {isZooDomain ? "No sessions available" : "No appointments available"}
                      </Text>
                      <Text style={styles.emptyAppointmentSubtext}>
                        {isZooDomain ? "Create a session in the admin panel first" : "Create an appointment in the admin panel first"}
                      </Text>
                    </View>
                  );
                }
                return (
                  <FlatList
                    data={appointments}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                      <Pressable
                        style={styles.appointmentOption}
                        onPress={() => {
                          console.log("Selected appointment:", item.id, item.name);
                          setAppointmentId(item.id);
                          setAppointmentDropdownVisible(false);
                        }}
                      >
                        <View style={styles.appointmentContent}>
                          <Text style={styles.appointmentOptionText}>
                            {isZooDomain ? "Private Photography Session" : (item.name || 'No title')}
                          </Text>
                          <Text style={styles.appointmentMeta}>
                            {isZooDomain ? `Visitor: ${item.visitorName || item.visitorId}` : `Staff: ${item.staffName || item.staffId}`}
                          </Text>
                          <Text style={styles.appointmentMeta}>
                            {isZooDomain ? `Cage: ${item.roomName || item.roomId || 'N/A'}` : `Room: ${item.roomName || item.roomId || 'N/A'}`}
                          </Text>
                          {isZooDomain && (
                            <Text style={styles.appointmentMeta}>
                              Zoo Keeper: {item.staffName || item.staffId || 'N/A'}
                            </Text>
                          )}
                        </View>
                      </Pressable>
                    )}
                  />
                );
              })()}
              <Pressable
                style={styles.closeButton}
                onPress={() => setAppointmentDropdownVisible(false)}
              >
                <Text style={styles.closeButtonText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Check Out Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Check Out Visitor</Text>
          {visitorLogs.filter(log => log.checkOutTime === null).length > 0 ? (
            <>
              <ScrollView style={styles.visitorList}>
                {visitorLogs.filter(log => log.checkOutTime === null).map((log) => (
                  <Pressable
                    key={log.id}
                    style={[
                      styles.visitorItem,
                      selectedVisitorId === log.visitorId &&
                        styles.visitorItemSelected,
                    ]}
                    onPress={() => setSelectedVisitorId(log.visitorId)}
                  >
                    <View>
                      <Text style={styles.visitorName}>{log.visitorName}</Text>
                      <Text style={styles.visitorPhone}>
                        {log.phoneNumber}
                      </Text>
                      <Text style={styles.visitorRoom}>
                        Cage {log.roomId}
                      </Text>
                      <Text style={styles.visitorTime}>
                        Since {log.checkInTime instanceof Date ? log.checkInTime.toLocaleTimeString() : log.checkInTime}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable
                style={[
                  styles.checkOutButton,
                  !selectedVisitorId && styles.buttonDisabled,
                ]}
                onPress={handleCheckOut}
                disabled={!selectedVisitorId}
              >
                <Text style={styles.buttonText}>Check Out</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.emptyText}>No active visitors</Text>
          )}
        </View>

        {/* Cage Availability */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {domain == "hospital" ? "Ward Availability" : "Cage Availability"}
          </Text>
          <View style={styles.roomStats}>
            <View style={styles.roomStat}>
              <Text style={[styles.roomStatValue, { color: theme.primary }]}>
                {occupiedRooms.size}
              </Text>
              <Text style={styles.roomStatLabel}>Occupied</Text>
            </View>
            <View style={styles.roomStat}>
              <Text style={[styles.roomStatValue, { color: theme.primary }]}>
                {availableRooms.length}
              </Text>
              <Text style={styles.roomStatLabel}>Available</Text>
            </View>
            <View style={styles.roomStat}>
              <Text style={[styles.roomStatValue, { color: theme.primary }]}>
                {rooms.length}
              </Text>
              <Text style={styles.roomStatLabel}>Total Cages</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
  },
  subtitle: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  signOutButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#d32f2f",
    borderRadius: 6,
  },
  signOutText: {
    color: "#fff",
    fontWeight: "600",
  },
  section: {
    backgroundColor: "#fff",
    margin: 16,
    padding: 16,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 12,
    backgroundColor: "#f9f9f9",
  },
  checkInButton: {
    backgroundColor: "#4caf50",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  saveToServerButton: {
    backgroundColor: "#4caf50",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  saveToServerButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  checkOutButton: {
    backgroundColor: "#ff9800",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 12,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  visitorList: {
    maxHeight: 200,
    marginBottom: 12,
  },
  visitorItem: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: "#f9f9f9",
  },
  visitorItemSelected: {
    borderColor: "#16a34a",
    backgroundColor: "#dcfce7",
  },
  visitorName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 4,
  },
  visitorPhone: {
    fontSize: 14,
    color: "#666",
    marginBottom: 4,
  },
  visitorRoom: {
    fontSize: 14,
    color: "#666",
    marginBottom: 2,
  },
  visitorTime: {
    fontSize: 12,
    color: "#999",
  },
  dropdownButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#f9f9f9",
  },
  dropdownText: {
    fontSize: 16,
    color: "#333",
  },
  dropdownPlaceholder: {
    fontSize: 16,
    color: "#999",
  },
  dropdownArrow: {
    fontSize: 12,
    color: "#666",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    width: "90%",
    maxWidth: 400,
    maxHeight: "80%",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  roomOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  roomOptionDisabled: {
    opacity: 0.5,
  },
  roomOptionText: {
    fontSize: 16,
    color: "#333",
  },
  fullText: {
    fontSize: 12,
    color: "#d32f2f",
    marginTop: 4,
  },
  appointmentOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  appointmentContent: {
    flex: 1,
  },
  appointmentOptionText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "600",
    marginBottom: 4,
  },
  appointmentMeta: {
    fontSize: 12,
    color: "#666",
    marginBottom: 4,
  },
  appointmentDate: {
    fontSize: 12,
    color: "#999",
  },
  emptyAppointmentContainer: {
    padding: 20,
    alignItems: "center",
  },
  emptyAppointmentText: {
    fontSize: 16,
    color: "#666",
    marginBottom: 8,
  },
  emptyAppointmentSubtext: {
    fontSize: 12,
    color: "#999",
  },
  closeButton: {
    marginTop: 16,
    padding: 12,
    backgroundColor: "#16a34a",
    borderRadius: 8,
    alignItems: "center",
  },
  closeButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  emptyText: {
    fontSize: 14,
    color: "#999",
    textAlign: "center",
    padding: 20,
    fontStyle: "italic",
  },
  roomStats: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  roomStat: {
    alignItems: "center",
  },
  roomStatValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#16a34a",
    marginBottom: 8,
  },
  roomStatLabel: {
    fontSize: 14,
    color: "#666",
  },
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  permissionText: {
    fontSize: 16,
    color: "#d32f2f",
    textAlign: "center",
  },
});
