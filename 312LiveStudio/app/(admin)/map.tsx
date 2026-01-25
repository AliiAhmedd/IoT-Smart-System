import GridMap from "@/components/GridMap";
import HelpModal from "@/components/HelpModal";
import { useBranch } from "@/contexts/BranchContext";
import { useRooms } from "@/contexts/RoomContext";
import { useVisitors } from "@/contexts/VisitorContext";
import Ionicons from "@expo/vector-icons/build/Ionicons";
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Map() {
  const { rooms, mapDetails } = useRooms();
  const { activeVisitors, getVisitorsByRoom } = useVisitors();
  const [filteredRooms, setFilteredRooms] = useState(rooms);
  const { activeBranch } = useBranch();
  const [roomTemperatures, setRoomTemperatures] = useState<
    Record<string, number | null>
  >({});

  const SERVER_URL = "http://192.168.42.16:3000";

  useEffect(() => {
    setFilteredRooms(rooms);
  }, [rooms]);
  const [modalVisible, setModalVisible] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    const pollTemperatures = async () => {
      try {
        const entries = await Promise.all(
          rooms.map(async (room) => {
            try {
              const response = await fetch(
                `${SERVER_URL}/api/roomTemperature/${room.id}`,
              );
              const data = await response.json();
              console.log(data);
              console.log(data.temperature);
              return [
                room.id,
                typeof data.temperature === "number" ? data.temperature : null,
              ];
            } catch (error) {
              return [room.id, null];
            }
          }),
        );
        if (!isCancelled) {
          setRoomTemperatures(Object.fromEntries(entries));
        }
      } catch (error) {
        // swallow fetch errors to avoid breaking the UI
      }
    };

    if (rooms.length > 0) {
      pollTemperatures();
      const intervalId = setInterval(pollTemperatures, 5000);
      return () => {
        isCancelled = true;
        clearInterval(intervalId);
      };
    }
  }, [rooms]);

  return (
    <SafeAreaView style={styles.container}>
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Instructions"
        lines={[
          "To Filter: Press the room you want to view",
          'To show all select empty cell or press the "Reset Filter" button',
        ]}
      ></HelpModal>
      {/* <Modal visible={showHelp}
        onRequestClose={()=> setShowHelp(false)}
        animationType="slide"
        transparent={true}
        >
          <View>
            <Text>Instructions</Text>
            <Text>1. To Filter: Press the room you want to view</Text>
            <Text>2. To show all select empty cell or press the "Reset Filter" button</Text>
            <Pressable onPress={() => setShowHelp(false)}>
              <Text>Close</Text>
            </Pressable>
          </View>
        </Modal> */}
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Pressable onPress={() => setShowHelp(true)}>
            <Ionicons name="help" style={{ fontSize: 24 }} />
          </Pressable>
          <Text style={styles.title}>Room Map</Text>
          <Text style={styles.subtitle}>{activeBranch}</Text>
        </View>

        <View style={styles.mapContainer}>
          <GridMap
            rows={mapDetails.rows || 5}
            cols={mapDetails.columns || 5}
            cellSize={48}
            saved={new Set(rooms.flatMap((room) => room.cells))}
            //saved={new Set([0,1, 2,5, 6,7])}
            selected={new Set()}
            onCellPress={(index: number) => {
              if (rooms.some((room) => room.cells.includes(index))) {
                const room = rooms.find((room) => room.cells.includes(index));
                setFilteredRooms(room ? [room] : []);
              } else {
                setFilteredRooms(rooms);
              }
            }}
          />
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Room Overview</Text>
          <Pressable onPress={() => setFilteredRooms(rooms)}>
            <Text>
              <Ionicons name="refresh-circle-outline" style={styles.title} />{" "}
              Reset Filter
            </Text>
          </Pressable>
          <View style={styles.roomGrid}>
            {filteredRooms.map((room) => {
              const roomVisitors = getVisitorsByRoom(room.id);
              const isOccupied = roomVisitors.length > 0;
              const isFull = roomVisitors.length >= room.maxCapacity;
              const currentTemp = roomTemperatures[room.id];

              return (
                <View
                  key={room.id}
                  style={[
                    styles.roomCard,
                    isFull
                      ? styles.roomFull
                      : isOccupied
                        ? styles.roomOccupied
                        : styles.roomAvailable,
                  ]}
                >
                  <Text style={styles.roomName}>{room.name}</Text>
                  <Text style={styles.roomCapacity}>
                    {roomVisitors.length}/{room.maxCapacity}
                  </Text>
                  <Text
                    style={[
                      styles.roomStatus,
                      isFull
                        ? styles.statusFull
                        : isOccupied
                          ? styles.statusOccupied
                          : styles.statusAvailable,
                    ]}
                  >
                    {isFull ? "Full" : isOccupied ? "Occupied" : "Available"}
                  </Text>
                  <Text style={styles.roomTemperature}>
                    Temp:{" "}
                    {currentTemp !== undefined && currentTemp !== null
                      ? `${currentTemp.toFixed(1)}°C`
                      : "—"}
                  </Text>
                  {roomVisitors.length > 0 && (
                    <View style={styles.visitorsList}>
                      {roomVisitors.map((visitor) => (
                        <Text key={visitor.id} style={styles.visitorName}>
                          {visitor.name}
                        </Text>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Statistics</Text>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{rooms.length}</Text>
              <Text style={styles.statLabel}>Total Rooms</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>
                {
                  rooms.filter((r) => {
                    const visitors = getVisitorsByRoom(r.id);
                    return visitors.length > 0;
                  }).length
                }
              </Text>
              <Text style={styles.statLabel}>Occupied</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>
                {
                  rooms.filter((r) => {
                    const visitors = getVisitorsByRoom(r.id);
                    return visitors.length < r.maxCapacity;
                  }).length
                }
              </Text>
              <Text style={styles.statLabel}>Available</Text>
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
  roomGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  mapContainer: {
    alignItems: "center",
    marginTop: 16,
  },
  roomCard: {
    width: "30%",
    minWidth: 120,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
  },
  roomAvailable: {
    backgroundColor: "#e8f5e9",
    borderColor: "#4caf50",
  },
  roomOccupied: {
    backgroundColor: "#fff3e0",
    borderColor: "#ff9800",
  },
  roomFull: {
    backgroundColor: "#ffebee",
    borderColor: "#f44336",
  },
  roomName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  roomCapacity: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2069f1",
    marginBottom: 4,
  },
  roomStatus: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },
  roomTemperature: {
    fontSize: 12,
    color: "#333",
    marginBottom: 4,
  },
  statusAvailable: {
    color: "#4caf50",
  },
  statusOccupied: {
    color: "#ff9800",
  },
  statusFull: {
    color: "#f44336",
  },
  visitorsList: {
    width: "100%",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
  },
  visitorName: {
    fontSize: 11,
    color: "#666",
    marginBottom: 4,
    textAlign: "center",
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#2069f1",
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 14,
    color: "#666",
  },
});
