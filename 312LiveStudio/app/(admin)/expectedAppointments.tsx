import React, { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppointments } from "@/contexts/AppointmentContext";
import { useRooms } from "@/contexts/RoomContext";
import { useDomain } from "@/contexts/DomainContext";

const deriveDifficulty = (title: string) => {
  const normalized = title.toLowerCase(); //normalize appointment title for easier matching
  if (/(surgery|critical-condition|complex|trauma|high|intensive therapy|nerosurgery)/.test(normalized)) {
    return "High";
  }
  if (/(assessment|procedure|follow-up|consultation|medium)/.test(normalized)) {
    return "Medium";
  }
  if (/(checkup|low)/.test(normalized)) {
    return "Low";
  }
  return title.trim() ? "Low" : "";
};

const formatDateTime = (value?: string) => {
  //this function formats date time strings into a readable format
  if (!value) return "";
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleString();
};

const computeEndTime = (start?: string, duration?: string) => {
  //this function computes the end time based on start time and duration
  const parsed = start ? Date.parse(start) : NaN;
  const minutes = Number(duration);
  if (Number.isNaN(parsed) || !Number.isFinite(minutes)) {
    return "";
  }
  const end = new Date(parsed + minutes * 60000);
  return end.toLocaleString();
};

export default function ExpectedAppointments() {
  const { appointments, addAppointment, removeAppointment } = useAppointments();
  const { rooms } = useRooms();
  const { domain, theme } = useDomain();
  const domainName = (
    (globalThis as { domainName?: string }).domainName || ""
  ).toLowerCase(); //for testing my zoo features, can be deleted once eddie adds the domain button on the log-in page
  const isZooDomain = domain === "zoo";
  const [modalVisible, setModalVisible] = useState(false);
  const [visitorIdOrName, setVisitorIdOrName] = useState("");
  const [staffIdOrName, setStaffIdOrName] = useState("");
  const [title, setTitle] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStaff, setFilterStaff] = useState("");

  //Zoo-specific state for cage dropdown
  const [cageDropdownVisible, setCageDropdownVisible] = useState(false);
  const [selectedCageName, setSelectedCageName] = useState("");

  const difficulty = useMemo(() => deriveDifficulty(title), [title]);

  //format today's date
  const today = new Date();
  const formattedDate = today.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  //filters appointments in real time, can filter appointments by visitor name, staff name/id, and appointment title
  const filteredAppointments = appointments.filter((appointment) => {
    const appointmentName = (appointment.name ?? "").toLowerCase();
    const visitorName = (appointment.visitorName ?? "").toLowerCase();
    const visitorId = String(appointment.visitorId ?? "").toLowerCase();
    const staffName = (appointment.staffName ?? "").toLowerCase();
    const staffId = String(appointment.staffId ?? "").toLowerCase();
    const query = searchQuery.toLowerCase();

    const matchesSearch = isZooDomain
      ? appointmentName.includes(query) ||
        visitorName.includes(query) ||
        visitorId.includes(query)
      : appointmentName.includes(query) ||
        visitorName.includes(query) ||
        staffName.includes(query) ||
        staffId.includes(query);

    const matchesStaff = isZooDomain
      ? !filterStaff ||
        visitorName.includes(filterStaff.toLowerCase()) ||
        String(appointment.visitorId ?? "").toLowerCase() ===
          filterStaff.toLowerCase()
      : !filterStaff ||
        staffName.includes(filterStaff.toLowerCase()) ||
        String(appointment.staffId) === filterStaff;

    return matchesSearch && matchesStaff;
  });

  //get unique staff for filter
  const uniqueStaff = Array.from(
    new Set(
      appointments.map((a) => a.staffName || String(a.staffId)).filter(Boolean),
    ),
  ).sort();

  const resetForm = () => {
    setVisitorIdOrName("");
    setStaffIdOrName("");
    setSelectedCageName("");
    setTitle("");
    setDurationMinutes("");
    setStartTime("");
    setEndTime("");
  };

  const handleAddAppointment = async () => {
    if (
      !visitorIdOrName.trim() ||
      !staffIdOrName.trim() ||
      !title.trim() ||
      !durationMinutes.trim() ||
      !startTime.trim() ||
      !endTime.trim()
    ) {
      Alert.alert("Error", "Please complete all fields.");
      return;
    }
    try {
      await addAppointment(
        visitorIdOrName.trim(),
        staffIdOrName.trim(),
        title.trim(),
        durationMinutes.trim(),
        difficulty || "Low",
        startTime.trim(),
        endTime.trim(),
      );
      resetForm();
      setModalVisible(false);
    } catch (error) {
      Alert.alert("Error", "Failed to save appointment to the database.");
    }
  };

  const handleRemoveAppointment = async (appointmentId: string) => {
    try {
      await removeAppointment(appointmentId);
    } catch (error) {
      Alert.alert("Error", "Failed to remove appointment.");
    }
  };

  //Zoo sessions have different entries so they'll require different handling functions
  const handleAddSession = async () => {
    if (
      !visitorIdOrName.trim() ||
      !staffIdOrName.trim() ||
      !selectedCageName.trim() ||
      !durationMinutes.trim() ||
      !startTime.trim() ||
      !endTime.trim()
    ) {
      Alert.alert("Error", "Please complete all fields.");
      return;
    }
    try {
      await addAppointment(
        visitorIdOrName.trim(),
        staffIdOrName.trim(), 
        "Private Photography Session", 
        durationMinutes.trim(),
        "Low", // Difficulty will be calculated based on occupancy at check-in, else it defaults to Low
        startTime.trim(),
        endTime.trim(),
        selectedCageName.trim(), // Cage name passed as additional param for zoo
      );
      resetForm();
      setModalVisible(false);
    } catch (error) {
      Alert.alert("Error", "Failed to save session to the database.");
    }
  };

  const handleRemoveSession = async (sessionId: string) => {
    try {
      await removeAppointment(sessionId);
    } catch (error) {
      Alert.alert("Error", "Failed to remove session.");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
<<<<<<< HEAD
        <Text style={styles.title}>{isZooDomain ? "Private Photography Sessions" : "Expected Appointments"}</Text>
        <Pressable style={[styles.addButton, !isZooDomain && { backgroundColor: "#2926dc" }]} onPress={() => setModalVisible(true)}>
=======
        <Text style={styles.title}>
          {isZooDomain
            ? "Private Photography Sessions"
            : "Expected Appointments"}
        </Text>
        <Pressable
          style={styles.addButton}
          onPress={() => setModalVisible(true)}
        >
>>>>>>> b27289c66473acd35b1af24849fa5837d429fcdf
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addButtonText}>
            {isZooDomain ? "Add Session" : "Add Appointment"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.filters}>
        <TextInput
          style={styles.filterInput}
          placeholder={
            isZooDomain
              ? "Filter by visitor name/ID..."
              : "Filter by staff name/ID..."
          }
          value={filterStaff}
          onChangeText={setFilterStaff}
        />
      </View>

      <ScrollView style={styles.scrollView}>
        <View style={styles.dateSection}>
          <Text style={styles.dateText}>Date: {formattedDate}</Text>
        </View>

        {filteredAppointments.length > 0 ? (
          filteredAppointments.map((appointment) => (
            <View key={appointment.id} style={styles.card}>
              <Text style={styles.cardTitle}>
                {isZooDomain ? "Private Photography Session" : appointment.name}
              </Text>
              <Text style={styles.cardDetail}>
                Visitor:{" "}
                {appointment.visitorName || appointment.visitorId || "Unknown"}
              </Text>
              <Text style={styles.cardDetail}>
                Staff: {appointment.staffName || appointment.staffId || "Unknown"}
              </Text>
              {isZooDomain && (
                <Text style={styles.cardDetail}>
                  Cage: {appointment.roomName || appointment.roomId || "Unknown"}
                </Text>
              )}
              <Text style={styles.cardDetail}>
                Duration: {appointment.duration} minutes
              </Text>
              {!isZooDomain && (
                <Text style={styles.cardDetail}>
                  Difficulty: {deriveDifficulty(appointment.name || "")}
                </Text>
              )}
              <Text style={styles.cardDetail}>
                Start Time:{" "}
                {formatDateTime(appointment.startTime || appointment.date)}
              </Text>
              <Pressable
                style={styles.removeButton}
                onPress={() =>
                  isZooDomain
                    ? handleRemoveSession(appointment.id)
                    : handleRemoveAppointment(appointment.id)
                }
              >
                <Text style={styles.removeButtonText}>
                  {isZooDomain ? "Remove Session" : "Remove Appointment"}
                </Text>
              </Pressable>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>
            {isZooDomain
              ? "No photography sessions yet."
              : "No expected appointments yet."}
          </Text>
        )}
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {isZooDomain ? "Add Session" : "Add Appointment"}
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Visitor ID / Name"
              value={visitorIdOrName}
              onChangeText={setVisitorIdOrName}
            />
            <TextInput
              style={styles.input}
              placeholder="Staff ID / Name"
              value={staffIdOrName}
              onChangeText={setStaffIdOrName}
            />
            {isZooDomain && (
              // Cage dropdown for zoo mode (in addition to staff)
              <Pressable
                style={styles.dropdownButton}
                onPress={() => setCageDropdownVisible(true)}
              >
                <Text
                  style={
                    selectedCageName
                      ? styles.dropdownText
                      : styles.dropdownPlaceholder
                  }
                >
                  {selectedCageName || "Select Cage"}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#666" />
              </Pressable>
            )}
            {!isZooDomain ? (
              <TextInput
                style={styles.input}
                placeholder="Appointment Title"
                value={title}
                onChangeText={setTitle}
              />
            ) : null}
            <TextInput
              style={styles.input}
              placeholder="Duration (minutes)"
              value={durationMinutes}
              onChangeText={setDurationMinutes}
              keyboardType="numeric"
            />
            {!isZooDomain ? (
              <View style={styles.readonlyField}>
                <Text style={styles.readonlyLabel}>Difficulty</Text>
                <Text style={styles.readonlyValue}>
                  {difficulty || "Enter a title to calculate"}
                </Text>
              </View>
            ) : null}
            <TextInput
              style={styles.input}
              placeholder="Expected Start Time (e.g., 10:30 AM)"
              value={startTime}
              onChangeText={setStartTime}
            />
            <TextInput
              style={styles.input}
              placeholder="Expected End Time (e.g., 11:00 AM)"
              value={endTime}
              onChangeText={setEndTime}
            />

<<<<<<< HEAD
            <Pressable style={[styles.saveButton, !isZooDomain && { backgroundColor: "#2926dc" }]} onPress={isZooDomain ? handleAddSession : handleAddAppointment}>
              <Text style={styles.saveButtonText}>{isZooDomain ? "Save Session" : "Save Appointment"}</Text>
=======
            <Pressable
              style={styles.saveButton}
              onPress={isZooDomain ? handleAddSession : handleAddAppointment}
            >
              <Text style={styles.saveButtonText}>
                {isZooDomain ? "Save Session" : "Save Appointment"}
              </Text>
>>>>>>> b27289c66473acd35b1af24849fa5837d429fcdf
            </Pressable>
            <Pressable
              style={styles.cancelButton}
              onPress={() => {
                resetForm();
                setModalVisible(false);
              }}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Cage Selection Dropdown Modal for Zoo */}
      <Modal
        visible={cageDropdownVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setCageDropdownVisible(false)}
      >
        <View style={styles.dropdownModalOverlay}>
          <View style={styles.dropdownModalContent}>
            <Text style={styles.dropdownModalTitle}>Select Cage</Text>
            {rooms.length === 0 ? (
              <Text style={styles.noRoomsText}>
                No cages available. Please add cages to the map first.
              </Text>
            ) : (
              <FlatList
                data={rooms}
                keyExtractor={(item) => item.id.toString()}
                renderItem={({ item }) => (
                  <Pressable
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSelectedCageName(item.name);
                      setCageDropdownVisible(false);
                    }}
                  >
                    <Text style={styles.dropdownItemText}>{item.name}</Text>
                  </Pressable>
                )}
                style={styles.dropdownList}
              />
            )}
            <Pressable
              style={styles.dropdownCloseButton}
              onPress={() => setCageDropdownVisible(false)}
            >
              <Text style={styles.dropdownCloseText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#333",
    marginBottom: 12,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#16a34a",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  addButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  scrollView: {
    flex: 1,
  },
  dateSection: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#dcfce7",
    marginBottom: 10,
  },
  dateText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#15803d",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    marginHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#222",
    marginBottom: 6,
  },
  cardDetail: {
    fontSize: 14,
    color: "#555",
    marginBottom: 2,
  },
  removeButton: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#d32f2f",
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  removeButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 12,
  },
  emptyText: {
    textAlign: "center",
    color: "#999",
    marginTop: 40,
    marginHorizontal: 16,
    fontStyle: "italic",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#222",
    marginBottom: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#f9f9f9",
    marginBottom: 12,
  },
  readonlyField: {
    borderWidth: 1,
    borderColor: "#e3e3e3",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#f4f6fb",
    marginBottom: 12,
  },
  readonlyLabel: {
    fontSize: 12,
    color: "#777",
    marginBottom: 4,
  },
  readonlyValue: {
    fontSize: 14,
    color: "#333",
    fontWeight: "600",
  },
  saveButton: {
    backgroundColor: "#4caf50",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 4,
  },
  saveButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
  cancelButton: {
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  cancelButtonText: {
    color: "#555",
    fontWeight: "600",
  },
  filters: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
    gap: 10,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    backgroundColor: "#f9f9f9",
  },
  filterInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    backgroundColor: "#f9f9f9",
  },
  // Zoo cage dropdown styles
  dropdownButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#f9f9f9",
    marginBottom: 12,
  },
  dropdownText: {
    fontSize: 14,
    color: "#333",
  },
  dropdownPlaceholder: {
    fontSize: 14,
    color: "#999",
  },
  dropdownModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  dropdownModalContent: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    width: "80%",
    maxHeight: "60%",
  },
  dropdownModalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
    color: "#333",
  },
  dropdownList: {
    maxHeight: 300,
  },
  dropdownItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  dropdownItemText: {
    fontSize: 14,
    color: "#333",
  },
  dropdownCloseButton: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: "#f0f0f0",
  },
  dropdownCloseText: {
    color: "#555",
    fontWeight: "600",
  },
  noRoomsText: {
    color: "#666",
    fontSize: 14,
    textAlign: "center",
    padding: 20,
  },
});
