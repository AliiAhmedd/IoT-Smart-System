import { router } from "expo-router";
import ConfirmModal from "@/components/ConfirmModal";
import GridMap from "@/components/GridMap";
import HelpModal from "@/components/HelpModal";
import { useBranch } from "@/contexts/BranchContext";
import { useDomain } from "@/contexts/DomainContext";
import { useRooms } from "@/contexts/RoomContext";
import { SERVER_URL } from "@/data/config";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSocket } from "@/contexts/SocketContext"; // adjust path to your actual file

type AnimalType = {
  animalID: number;
  name: string;
  minSafeTemperature: number;
  maxSafeTemperature: number;
};

type Room = {
  id: number;
  name: string;
  maxCapacity: number;
  currentOccupancy?: number;
  cells: number[];
  animalTypeId?: number | null;
};

type MapLayout = {
  rows: number;
  columns: number;
  rooms: Room[];
};

export default function MapCreator() {
  const {
    rooms,
    mapDetails,
    addRoom,
    removeRoom,
    updateRoomCapacity,
    saveMap,
  } = useRooms();
  const { branches, activeBranch, addBranch, setActiveBranch } = useBranch();
  const { width } = useWindowDimensions();
  const isWide = width >= 1100;
  const { activeAlarm } = useSocket();

  const [draftRows, setDraftRows] = useState<string>("");
  const [draftCols, setDraftCols] = useState<string>("");
  const hasExistingMap = !!mapDetails;
  const rows = mapDetails?.rows ? String(mapDetails.rows) : draftRows;
  const cols = mapDetails?.columns ? String(mapDetails.columns) : draftCols;

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState<Set<number>>(
    rooms ? new Set(rooms.flatMap((room) => room.cells)) : new Set(),
  );
  const [showAddCageModal, setShowAddCageModal] = useState(false);

  const [roomName, setRoomName] = useState("");
  const [maxCapacity, setMaxCapacity] = useState("");
  const [animalType, setAnimalType] = useState<AnimalType | null>(null);
  const [animalCount, setAnimalCount] = useState("");
  const [showAnimalOptions, setShowAnimalOptions] = useState(false);
  const [animalTypes, setAnimalTypes] = useState<AnimalType[]>([]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [showHelp, setShowHelp] = useState(false);

  const [successPopup, setSuccessPopup] = useState(false);
  const [showError, setShowError] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [confirm, setConfirm] = useState<{
    roomId: number;
    roomName: string;
  } | null>(null);
  const [removing, setRemoving] = useState<boolean>(false);
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const { domain, theme, setDomain } = useDomain();
  const [editCapacity, setEditCapacity] = useState("");

  const [cageAnimalInfo, setCageAnimalInfo] = useState<
    Record<
      string,
      {
        animalType: string;
        count: number;
      }
    >
  >({});

  const popupError = (message: string) => {
    setErrorMsg(message);
    setShowError(true);
  };

  const loadAnimalTypes = useCallback(async () => {
    try {
      const response = await fetch(`${SERVER_URL}/api/animal-types`);
      const data = await response.json();
      setAnimalTypes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load animal types:", error);
      setAnimalTypes([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAnimalTypes();
    }, [loadAnimalTypes]),
  );

  useEffect(() => {
    setSaved(new Set(rooms.flatMap((room) => room.cells)));
  }, [rooms]);

  useEffect(() => {
    setSelected(new Set());
    setSaved(new Set());
  }, [activeBranch]);

  useEffect(() => {
    setSaved(new Set(rooms.flatMap((room) => room.cells)));
  }, [rooms, activeBranch]);

  const handleCellPress = useCallback(
    (index: number) => {
      setSelected((prev) => {
        const next = new Set(prev);
        if (saved.has(index)) return next;
        if (next.has(index)) next.delete(index);
        else next.add(index);
        return next;
      });
    },
    [saved],
  );

  const clearSelection = () => {
    setSelected(new Set());
  };

  const handleAddRoom = async () => {
    if (!roomName.trim()) {
      popupError("Please enter a cage name");
      return;
    }

/*     if (!animalType && domain === "zoo") {
      popupError("Please select an animal type");
      return;
    } */

    const parsedAnimalCount = parseInt(animalCount);
    if(domain=="zoo" && animalType !=null){ // only if animal type is defined
        if (isNaN(parsedAnimalCount) || parsedAnimalCount < 1) { 
          popupError("Please enter a valid animal quantity (minimum 1)");
          return;
        }
    }


    if (
      rooms.some((r) => r.name.toLowerCase() === roomName.trim().toLowerCase())
    ) {
      popupError("A cage with this name already exists");
      return;
    }
    const capacity = parseInt(maxCapacity);
    if (isNaN(capacity) || capacity < 1) {
      popupError("Please enter a valid capacity (minimum 1)");
      return;
    }

    try {
      await addRoom(
        roomName.trim(),
        capacity,
        Array.from(selected),
        domain === "zoo" ? animalType?.animalID ?? null : null,
      );

      if (domain === "zoo") {
        const cageKey = roomName.trim().toLowerCase();
        setCageAnimalInfo((prev) => ({
          ...prev,
          [cageKey]: {
            animalType: animalType?.name ?? "",
            count: parsedAnimalCount??0,
          },
        }));
        setAnimalType(null);
        setAnimalCount("");
        setShowAnimalOptions(false);
      }
      setSaved((prev) => new Set([...prev, ...selected]));
      setSelected(new Set());
      setSuccessPopup(true);
      setRoomName("");
      setMaxCapacity("");
      setShowAddForm(false);
    } catch (error) {
      popupError(`Failed to add cage Error: ${error}`);
    }
  };

  const handleRemoveRoom = (roomId: number, roomNameValue: string) => {
    setConfirm({ roomId, roomName: roomNameValue });
  };

  const doRemove = async () => {
    if (!confirm) return;
    setRemoving(true);
    try {
      await removeRoom(confirm.roomId);
      const cageKey = confirm.roomName.trim().toLowerCase();
      setCageAnimalInfo((prev) => {
        if (!prev[cageKey]) return prev;
        const next = { ...prev };
        delete next[cageKey];
        return next;
      });
    } finally {
      setRemoving(false);
      setConfirm(null);
    }
  };

  const handleUpdateCapacity = (roomId: number, currentCapacity: number) => {
    setEditingRoomId(roomId);
    setEditCapacity(currentCapacity ? currentCapacity.toString() : "");
  };

  const saveCapacityUpdate = async () => {
    if (!editingRoomId) return;

    const capacity = parseInt(editCapacity);
    if (isNaN(capacity) || capacity < 1) {
      popupError("Please enter a valid capacity (minimum 1)");
      return;
    }

    try {
      await updateRoomCapacity(editingRoomId, capacity);
      Alert.alert("Success", "Cage capacity updated");
      setEditingRoomId(null);
      setEditCapacity("");
    } catch (error) {
      Alert.alert("Error", "Failed to update capacity");
    }
  };

  const handleAddBranch = async () => {
    const result = await addBranch(newBranchName);
    if (!result.success) {
      popupError(result.error || "Failed to add branch");
      return;
    }
    await setActiveBranch(newBranchName.trim());
    setNewBranchName("");
    Alert.alert("Success", "Branch added");
  };

  const refreshRooms = async () => {
    try {
      setSaved(new Set(rooms.flatMap((room) => room.cells)));
    } catch (error) {
      popupError("Failed to refresh cages");
      console.error("Error refreshing rooms:", error);
    }
  };

  const handleSaveMap = async () => {
    try {
      const mapLayout: MapLayout = {
        rows: parseInt(rows),
        columns: parseInt(cols),
        rooms: rooms.map((room) => ({
          id: room.id,
          name: room.name,
          maxCapacity: room.maxCapacity,
          currentOccupancy: room.currentOccupancy,
          cells: room.cells,
          animalTypeId: room.animalTypeId ?? null,
        })),
      };
      await saveMap(mapLayout);
      //Alert.alert('Success', `Map saved for ${activeBranch}`);
      setSuccessPopup(true);
    } catch (error) {
      popupError("Failed to save map layout");
    }
  };

  const occupiedCount = rooms.filter(
    (room) => (room.currentOccupancy ?? 0) > 0,
  ).length;
  const availableCount = rooms.filter(
    (room) => (room.currentOccupancy ?? 0) < room.maxCapacity,
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Instructions"
        lines={[
          "Select the map size",
          'Select squares for the cage, then press "Add Cage"',
          'Fill in details and press "Save Cage"',
        ]}
      />

      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Pressable
            onPress={() => setShowHelp(true)}
            style={styles.helpButton}
          >
            <Ionicons name="help-circle-outline" size={20} color="#374151" />
          </Pressable>
          <Pressable
            style={styles.topPillActive}
            onPress={() => router.push("/(admin)/map")}
          >
            <Ionicons name="create-outline" size={12} color="#15803d" />
            <Text style={styles.topPillText}>Edit Map</Text>
          </Pressable>
        </View>
        {/*           <Pressable style={styles.topPillActive}>
            <Ionicons name="create-outline" size={12} color="#15803d" />
            <Text style={styles.topPillText}>Edit Map</Text>
          </Pressable>
          <Pressable style={styles.topPill}>
            <Text style={styles.topPillText}>Heat Map</Text>
          </Pressable>
        </View> */}
{/*         <Text style={styles.topTitle}>
          {domain == "zoo"
            ? "Smart Zoo"
            : domain == "hospital"
              ? "Smart Hospital"
              : "Smart University"}
        </Text> */}
        <Pressable
          style={styles.branchChip}
          onPress={() => setBranchModalVisible(true)}
        >
          <Text style={styles.branchChipText}>{activeBranch}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.screenContent}>
        <View style={[styles.workspace, !isWide && styles.workspaceStacked]}>
          <View style={[styles.leftPanel, !isWide && styles.fullWidthPanel]}>
            <View style={styles.panelCard}>
              <View style={styles.panelHeaderRow}>
                <Text style={styles.sectionTitle}>Visual Map Creator</Text>
                <Pressable
                  onPress={refreshRooms}
                  style={styles.inlineIconButton}
                >
                  <Ionicons
                    name="refresh-circle-outline"
                    size={20}
                    color="#16a34a"
                  />
                  <Text style={styles.inlineIconText}>Refresh</Text>
                </Pressable>
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  style={styles.gridInput}
                  placeholder="Enter Rows"
                  keyboardType="numeric"
                  value={draftRows} // setting draft rows for visual changes was rows
                  onChangeText={setDraftRows}
                  //editable={!hasExistingMap}
                  defaultValue={rows} // was rows
                  // editable={!hasExistingMap}
                />
                <TextInput
                  style={styles.gridInput}
                  placeholder="Enter Columns"
                  keyboardType="numeric"
                  value={draftCols}
                  onChangeText={setDraftCols}
                  //editable={!hasExistingMap}
                  defaultValue={cols}
                  // editable={!hasExistingMap}
                />
              </View>

              {parseInt(rows) > 0 && parseInt(cols) > 0 ? (
                <View style={styles.mapContainer}>
                  <GridMap
                    rows={parseInt(draftRows) || 0} // was rows - swapped to draft rows so can edit
                    cols={parseInt(draftCols) || 0} // was rows now draft rows so editable
                    cellSize={isWide ? 62 : 48}
                    saved={saved}
                    selected={selected}
                    onCellPress={handleCellPress}
                  />
                  <View style={styles.buttonRow}>
                    <Pressable
                      style={[styles.actionButton, styles.primaryButton]}
                      onPress={() => {
                        setShowAddCageModal(
                          !showAddCageModal,
                        ); /* setShowAddForm(!showAddForm) */
                      }}
                    >
                      <Text style={styles.actionButtonText}>
                        {domain == "zoo"
                          ? "Add Cage"
                          : domain == "hospital"
                            ? "Add Ward"
                            : "Add Room"}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionButton, styles.secondaryButton]}
                      onPress={clearSelection}
                    >
                      <Text style={styles.actionButtonText}>
                        Clear Selection
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionButton, styles.saveMapButton]}
                      onPress={handleSaveMap}
                    >
                      <Text style={styles.actionButtonText}>Save Map</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Text style={styles.helperText}>
                  Set rows and columns to start placing cages.
                </Text>
              )}

              <View style={styles.keyContainer}>
                <View style={styles.keyItem}>
                  <View style={[styles.keyBox, styles.selected]} />
                  <Ionicons name="triangle" />
                  <Text style={styles.keyLabel}>Selected</Text>
                </View>
                <View style={styles.keyItem}>
                  <View style={[styles.keyBox, styles.saved]} />
                  <Ionicons name="square" />
                  <Text style={styles.keyLabel}>Saved</Text>
                </View>
              </View>
            </View>

            {/*             {showAddForm ? (
              <View style={styles.formCard}>
                <Text style={styles.sectionTitle}>Add New Cage</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Cage Name (e.g., Tiger Cage)"
                  value={roomName}
                  onChangeText={setRoomName}
                />

                <Text style={styles.inputLabel}>Animal Type</Text>
                <Pressable style={styles.dropdown} onPress={() => setShowAnimalOptions((prev) => !prev)}>
                  <Text style={styles.dropdownText}>{animalType?.name || 'Select an animal'}</Text>
                  <Text style={styles.dropdownArrow}>?</Text>
                </Pressable>
                {showAnimalOptions ? (
                  <View style={styles.dropdownList}>
                    {animalTypes.map((option) => (
                      <Pressable
                        key={option.id}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setAnimalType(option);
                          setShowAnimalOptions(false);
                        }}
                      >
                        <Text style={styles.dropdownItemText}>{option.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <TextInput
                  style={styles.input}
                  placeholder="Animal Quantity"
                  value={animalCount}
                  onChangeText={setAnimalCount}
                  keyboardType="numeric"
                />
                <TextInput
                  style={styles.input}
                  placeholder="Max Capacity"
                  value={maxCapacity}
                  onChangeText={setMaxCapacity}
                  keyboardType="numeric"
                />

                <Pressable style={[styles.actionButton, styles.primaryButton]} onPress={handleAddRoom}>
                  <Text style={styles.actionButtonText}>Save Cage</Text>
                </Pressable>
              </View>
            ) : null} */}
            <Modal
              visible={showAddCageModal}
              transparent
              animationType="fade"
              onRequestClose={() => setShowAddCageModal(false)}
            >
              <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                  <Text style={styles.sectionTitle}>
                    {domain == "zoo"
                      ? "Add Cage"
                      : domain == "hospital"
                        ? "Add Ward"
                        : "Add Room"}
                  </Text>

                  <TextInput
                    style={styles.input}
                    placeholder={
                      domain == "zoo" ? "Cage Name (e.g., Tiger Cage)" : "Name"
                    }
                    value={roomName}
                    onChangeText={setRoomName}
                  />

                  {domain == "zoo" && (
                    <>
                      <Text style={styles.inputLabel}>Animal Type</Text>
                      <Pressable
                        style={styles.dropdown}
                        onPress={() => setShowAnimalOptions((prev) => !prev)}
                      >
                        <Text style={styles.dropdownText}>
                          {animalType?.name || "Select an animal"}
                        </Text>
                        <Text style={styles.dropdownArrow}>?</Text>
                      </Pressable>
                    </>
                  )}

                  {showAnimalOptions ? (
                    <View style={styles.dropdownList}>
                      {animalTypes.map((option) => (
                        <Pressable
                          key={option.animalID}
                          style={styles.dropdownItem}
                          onPress={() => {
                            setAnimalType(option);
                            setShowAnimalOptions(false);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>
                            {option.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  <TextInput
                    style={styles.input}
                    placeholder={
                      domain == "zoo" ? "Animal Quantity" : "Current Capacity"
                    }
                    value={animalCount}
                    onChangeText={setAnimalCount}
                    keyboardType="numeric"
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Max Capacity"
                    value={maxCapacity}
                    onChangeText={setMaxCapacity}
                    keyboardType="numeric"
                  />

                  <View style={styles.modalButtonRow}>
                    <Pressable
                      style={[styles.actionButton, styles.secondaryButton]}
                      onPress={() => setShowAddCageModal(false)}
                    >
                      <Text style={styles.actionButtonText}>Cancel</Text>
                    </Pressable>

                    <Pressable
                      style={[styles.actionButton, styles.primaryButton]}
                      onPress={() => {
                        handleAddRoom();
                        setShowAddCageModal(false);
                      }}
                    >
                      <Text style={styles.actionButtonText}>Save Cage</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </Modal>
          </View>

          <View style={[styles.rightPanel, !isWide && styles.fullWidthPanel]}>
            <View style={styles.overviewHeaderCard}>
              <Text style={styles.sectionTitle}>
                {domain == "zoo"
                  ? "Cage Overview"
                  : domain == "hospital"
                    ? "Ward Overview"
                    : "Room Overview"}
              </Text>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: theme.primary }]}>
                    {rooms.length}
                  </Text>
                  <Text style={styles.statLabel}>
                    {domain == "zoo"
                      ? "Total Cages"
                      : domain == "hospital"
                        ? "Total Wards"
                        : "Total Rooms"}
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: theme.primary }]}>
                    {occupiedCount}
                  </Text>
                  <Text style={styles.statLabel}>Occupied</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: theme.primary }]}>
                    {availableCount}
                  </Text>
                  <Text style={styles.statLabel}>Available</Text>
                </View>
              </View>
            </View>

            <ScrollView
              style={styles.roomsScroll}
              contentContainerStyle={styles.roomsScrollContent}
            >
              {rooms.length > 0 ? (
                rooms.map((room) => {
                  const currentOccupancy = room.currentOccupancy ?? 0;
                  const cageInfo =
                    cageAnimalInfo[room.name.trim().toLowerCase()];
                  const isAvailable = currentOccupancy < room.maxCapacity;
                  const isAlarmActive = activeAlarm?.roomID === String(room.id);
                  return (
                    <View key={room.id} style={styles.roomCard}>
                      <Text style={styles.roomName}>
                        {room.name || `Cage ID: ${room.id}`}
                      </Text>
                      <Text style={styles.roomCapacity}>
                        {currentOccupancy}/{room.maxCapacity}
                      </Text>
                      <Text
                        style={[
                          styles.roomStatus,
                          isAvailable
                            ? styles.statusAvailable
                            : styles.statusFull,
                        ]}
                      >
                        {isAvailable ? "Available" : "Full"}
                      </Text>
                      <Text style={styles.roomMeta}>Temp: --</Text>
                      <Text style={styles.roomMeta}>Cage ID: {room.id}</Text>
{/*                       {cageInfo ? (
                        <Text style={styles.roomMeta}>
                          Animal: {cageInfo.animalType} ({cageInfo.count})
                        </Text>
                      ) : null} */}
                      <Text style={styles.AlarmText}>
                        {isAlarmActive ? "ALARM TRIGGERED" : ""}
                      </Text>
                      {editingRoomId === room.id ? (
                        <View style={styles.editForm}>
                          <TextInput
                            style={styles.capacityInput}
                            placeholder="New Capacity"
                            value={editCapacity}
                            onChangeText={setEditCapacity}
                            keyboardType="numeric"
                          />
                          <Pressable
                            style={styles.smallButtonPrimary}
                            onPress={saveCapacityUpdate}
                          >
                            <Text style={styles.smallButtonText}>Save</Text>
                          </Pressable>
                          <Pressable
                            style={styles.smallButtonMuted}
                            onPress={() => {
                              setEditingRoomId(null);
                              setEditCapacity("");
                            }}
                          >
                            <Text style={styles.smallButtonText}>Cancel</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={styles.roomActions}>
                          <Pressable
                            style={styles.smallButtonPrimary}
                            onPress={() =>
                              handleUpdateCapacity(room.id, room.maxCapacity)
                            }
                          >
                            <Text style={styles.smallButtonText}>Edit</Text>
                          </Pressable>
                          <Pressable
                            style={styles.smallButtonDanger}
                            onPress={() => handleRemoveRoom(room.id, room.name)}
                          >
                            <Text style={styles.smallButtonText}>Remove</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.emptyText}>No cages created yet</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={!!confirm}
        title="Remove Cage"
        message={
          confirm ? `Are you sure you want to remove ${confirm.roomName}?` : ""
        }
        confirmText={removing ? "Removing..." : "Remove"}
        cancelText="Cancel"
        destructive={true}
        onConfirm={doRemove}
        onCancel={() => setConfirm(null)}
      />

      {successPopup ? (
        <ConfirmModal
          visible={true}
          title="Success"
          message="Saved successfully!"
          confirmText="OK"
          onConfirm={() => setSuccessPopup(false)}
          onCancel={() => setSuccessPopup(false)}
        />
      ) : null}

      {showError ? (
        <ConfirmModal
          visible={true}
          title="Error"
          message={errorMsg}
          confirmText="OK"
          onConfirm={() => {
            setShowError(false);
            setErrorMsg("");
          }}
          onCancel={() => {
            setShowError(false);
            setErrorMsg("");
          }}
        />
      ) : null}

      <Modal
        visible={branchModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setBranchModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Branch</Text>
            <ScrollView style={styles.branchList}>
              {branches.map((branch) => (
                <Pressable
                  key={branch}
                  style={styles.branchOption}
                  onPress={async () => {
                    await setActiveBranch(branch);
                    setBranchModalVisible(false);
                  }}
                >
                  <Text style={styles.branchOptionText}>{branch}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.addBranchSection}>
              <TextInput
                style={styles.input}
                placeholder="New Branch Name"
                value={newBranchName}
                onChangeText={setNewBranchName}
              />
              <Pressable
                style={styles.primaryButtonFull}
                onPress={handleAddBranch}
              >
                <Text style={styles.actionButtonText}>Add Branch</Text>
              </Pressable>
            </View>
            <Pressable
              style={styles.smallButtonMuted}
              onPress={() => setBranchModalVisible(false)}
            >
              <Text style={styles.smallButtonText}>Close</Text>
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
    backgroundColor: "#f2f3f5",
  },
  topBar: {
    //flex:1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  topBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  AlarmText: {
    color: "red",
    fontWeight: "bold",
    fontSize: 25,
  },
  helpButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  topPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#dcfce7",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  topPillActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#bbf7d0",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#86efac",
  },
  topPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#15803d",
  },
  topTitle: {
    fontSize: 34,
    fontWeight: "800",
    color: "#1f2937",
    flexShrink: 0,
  },
  branchChip: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  branchChipText: {
    color: "#4b5563",
    fontSize: 12,
    fontWeight: "600",
  },
  screenContent: {
    padding: 12,
    paddingBottom: 20,
  },
  workspace: {
    flexDirection: "row",
    gap: 12,
    minHeight: 740,
  },
  workspaceStacked: {
    flexDirection: "column",
    minHeight: 0,
  },
  leftPanel: {
    flex: 1,
    gap: 12,
  },
  rightPanel: {
    width: 540,
    backgroundColor: "#f6f7f8",
    borderWidth: 1,
    borderColor: "#dfe3e8",
    borderRadius: 12,
    overflow: "hidden",
  },
  fullWidthPanel: {
    width: "100%",
  },
  panelCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 14,
  },
  panelHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 26,
    fontWeight: "700",
    color: "#1f2937",
  },
  inlineIconButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  inlineIconText: {
    fontSize: 12,
    color: "#15803d",
    fontWeight: "600",
  },
  inputRow: {
    flexDirection: "row",
    gap: 10,
  },
  gridInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff",
    fontSize: 14,
  },
  mapContainer: {
    marginTop: 12,
    alignItems: "center",
    gap: 14,
    paddingVertical: 6,
  },
  buttonRow: {
    flexDirection: "row",
    width: "100%",
    gap: 8,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButton: {
    backgroundColor: "#16a34a",
  },
  secondaryButton: {
    backgroundColor: "#f59e0b",
  },
  saveMapButton: {
    backgroundColor: "#15803d",
  },
  actionButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  helperText: {
    color: "#6b7280",
    fontSize: 13,
    marginTop: 8,
  },
  keyContainer: {
    flexDirection: "row",
    gap: 16,
    marginTop: 10,
    alignItems: "center",
  },
  keyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  keyBox: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  selected: {
    backgroundColor: "#0000ff",
  },
  saved: {
    backgroundColor: "#4ade80",
  },
  keyLabel: {
    fontSize: 12,
    color: "#4b5563",
  },
  formCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },

  modalCard: {
    width: "90%",
    maxWidth: 500,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
  },

  modalButtonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: "#fff",
    marginBottom: 10,
    fontSize: 14,
  },
  inputLabel: {
    fontSize: 12,
    color: "#4b5563",
    fontWeight: "600",
    marginBottom: 6,
  },
  dropdown: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: "#fff",
    marginBottom: 10,
  },
  dropdownText: {
    fontSize: 14,
    color: "#111827",
  },
  dropdownArrow: {
    fontSize: 12,
    color: "#6b7280",
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    backgroundColor: "#fff",
    marginBottom: 10,
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  dropdownItemText: {
    fontSize: 14,
    color: "#111827",
  },
  overviewHeaderCard: {
    backgroundColor: "#f8faf8",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    padding: 16,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
  },
  statItem: {
    alignItems: "center",
    flex: 1,
  },
  statValue: {
    fontSize: 46,
    //fontWeight: '800',
    fontWeight: "bold",
    color: "#2f9e44",
    lineHeight: 48,
  },
  statLabel: {
    marginTop: 2,
    fontSize: 20,
    textAlign: "center",
    color: "#4b5563",
  },
  roomsScroll: {
    flex: 1,
  },
  roomsScrollContent: {
    padding: 12,
    gap: 12,
  },
  roomCard: {
    /*     ,
    borderRadius: 12,
    borderWidth: 1,
    ,
    padding: 14,
    alignItems: 'center', */
    backgroundColor: "#eef8ee",
    borderColor: "#7abd80",
    minWidth: 120,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
  },
  roomName: {
    /*     fontSize: 26,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 4, */
    fontSize: 26,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
    textAlign: "center",
  },
  roomCapacity: {
    /*     fontSize: 42,
    fontWeight: '800',
    color: '#2f9e44',
    lineHeight: 44, */
    fontSize: 30,
    fontWeight: "bold",
    color: "#16a34a",
    marginBottom: 4,
  },
  roomStatus: {
    fontSize: 24,
    fontWeight: "600",
    marginBottom: 6,
  },
  statusAvailable: {
    color: "#2f9e44",
  },
  statusFull: {
    color: "#dc2626",
  },
  roomMeta: {
    fontSize: 20,
    color: "#1f2937",
    marginTop: 2,
  },
  roomActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  editForm: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 10,
    width: "100%",
  },
  capacityInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff",
    fontSize: 13,
  },
  smallButtonPrimary: {
    backgroundColor: "#16a34a",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  smallButtonMuted: {
    backgroundColor: "#6b7280",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  smallButtonDanger: {
    backgroundColor: "#dc2626",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  smallButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 14,
    color: "#6b7280",
    textAlign: "center",
    marginTop: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  modalContent: {
    width: "100%",
    maxWidth: 430,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    maxHeight: "80%",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 10,
  },
  branchList: {
    maxHeight: 220,
  },
  branchOption: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  branchOptionText: {
    color: "#1f2937",
    fontSize: 14,
  },
  addBranchSection: {
    marginTop: 12,
  },
  primaryButtonFull: {
    backgroundColor: "#16a34a",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
