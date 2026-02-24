import GridMap from "@/components/GridMap";
import HelpModal from "@/components/HelpModal";
import { SERVER_URL } from "@/data/config";
import { useBranch } from "@/contexts/BranchContext";
import { useRooms } from "@/contexts/RoomContext";
import { useStaff } from "@/contexts/StaffContext";
import { useVisitors } from "@/contexts/VisitorContext";
import Ionicons from "@expo/vector-icons/build/Ionicons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type StaffType = "monitor" | "admin" | "reception";
type Staff = {
  staffID: number;
  name: string;
  email: string | null;
  staffType: StaffType;
  currentRoomID: number | null;
};
export default function Map() {
  const { rooms, mapDetails, loadRooms } = useRooms();
  const { staff, loadStaff } = useStaff();
  const {
    activeVisitors,
    getVisitorsByRoom,
    loadData: loadVisitors,
  } = useVisitors();
  const [filteredRooms, setFilteredRooms] = useState(rooms);
  const { activeBranch } = useBranch();
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [roomTemperatures, setRoomTemperatures] = useState<
    Record<string, number | null>
  >({});
  const [staffPresence, setStaffPresence] = useState<
    Record<number, Record<number, number>>
  >({});
  const [mapContainerWidth, setMapContainerWidth] = useState<number | null>(
    null,
  );

  const [temperatureHistory, setTemperatureHistory] = useState<
    Array<{
      roomID: number;
      roomName: string;
      readings: Array<{
        temperature: number;
        createdAt: string | null;
        logID: number;
      }>;
    }>
  >([]);
  const [averageBranchTemp, setAverageBranchTemp] = useState<number | null>(
    null,
  );
  const [temperatureLoading, setTemperatureLoading] = useState(false);
  const [temperatureError, setTemperatureError] = useState<string | null>(null);

  const cellSize = useMemo(() => {
    const cols = mapDetails.columns || 0;
    if (!mapContainerWidth || cols <= 0) return 48;
    const size = Math.floor(mapContainerWidth / cols);
    return Math.max(24, Math.min(64, size));
  }, [mapContainerWidth, mapDetails.columns]);

  // Reload rooms and visitors on focus and periodically
  useFocusEffect(
    useCallback(() => {
      loadRooms();
      loadStaff();
      loadVisitors();
      const interval = setInterval(() => {
        loadRooms();
        loadVisitors();
        loadStaff();
      }, 5000);
      return () => clearInterval(interval);
    }, [activeBranch]),
  );

  useEffect(() => {
    setStaffPresence((prev) => {
      const updated: Record<number, Record<number, number>> = {};

      // Decay existing values first
      for (const roomId in prev) {
        for (const staffId in prev[Number(roomId)]) {
          const newValue = prev[Number(roomId)][Number(staffId)] - 0.5;
          if (newValue > 0) {
            if (!updated[Number(roomId)]) updated[Number(roomId)] = {};
            updated[Number(roomId)][Number(staffId)] = newValue;
          }
        }
      }

      // Now process current detections
      staff.forEach((member) => {
        if (member.currentRoomID == null) return;

        for (const roomId in updated) {
          delete updated[Number(roomId)][member.staffID];
        }

        // Add to correct room
        if (!updated[member.currentRoomID]) {
          updated[member.currentRoomID] = {};
        }

        updated[member.currentRoomID][member.staffID] =
          (updated[member.currentRoomID][member.staffID] || 0) + 3;
      });

      return updated;
    });
  }, [staff]);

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
            console.log(room.id);
            try {
              const response = await fetch(
                `${SERVER_URL}/api/roomTemperature/${room.id}`,
              );
              const data = await response.json();
              console.log(data);
              console.log(data.temperature);
              return [room.id, data.temperature];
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

  useEffect(() => {
    let isCancelled = false;
    const loadTemperatureHistory = async () => {
      setTemperatureLoading(true);
      setTemperatureError(null);
      try {
        const response = await fetch(
          `${SERVER_URL}/api/temperature/history?branchName=${encodeURIComponent(
            activeBranch,
          )}&limit=20`,
        );
        const data = await response.json();
        if (!isCancelled) {
          setTemperatureHistory(data.rooms || []);
          setAverageBranchTemp(
            data.averageTemperature !== null &&
              data.averageTemperature !== undefined
              ? Number(data.averageTemperature)
              : null,
          );
        }
      } catch (error) {
        if (!isCancelled) {
          setTemperatureError("Failed to load temperature history.");
        }
      } finally {
        if (!isCancelled) {
          setTemperatureLoading(false);
        }
      }
    };

    loadTemperatureHistory();
    const intervalId = setInterval(loadTemperatureHistory, 10000);
    return () => {
      isCancelled = true;
      clearInterval(intervalId);
    };
  }, [activeBranch]);

  const formatTemperature = (value: number | null) => {
    if (value === null || Number.isNaN(value)) return "—";
    return `${value.toFixed(1)}°C`;
  };

  const computePoints = (values: number[], width: number, height: number) => {
    const padding = 6;
    if (values.length === 0) return [];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    return values.map((value, index) => {
      const x =
        values.length === 1
          ? width / 2
          : padding + (index / (values.length - 1)) * (width - padding * 2);
      const y =
        height - padding - ((value - min) / range) * (height - padding * 2);
      return { x, y };
    });
  };

  const LineChart = ({
    data,
    width = 260,
    height = 90,
    color = "#16a34a",
  }: {
    data: number[];
    width?: number;
    height?: number;
    color?: string;
  }) => {
    const points = computePoints(data, width, height);
    return (
      <View style={[styles.lineChart, { width, height }]}>
        {points.map((point, index) => {
          if (index === 0) return null;
          const prev = points[index - 1];
          const dx = point.x - prev.x;
          const dy = point.y - prev.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx) + "rad";
          return (
            <View
              key={`line-${index}`}
              style={[
                styles.lineSegment,
                {
                  width: length,
                  transform: [
                    { translateX: prev.x },
                    { translateY: prev.y },
                    { rotateZ: angle },
                  ],
                  backgroundColor: color,
                },
              ]}
            />
          );
        })}
        {points.map((point, index) => (
          <View
            key={`point-${index}`}
            style={[
              styles.linePoint,
              {
                backgroundColor: color,
                left: point.x - 3,
                top: point.y - 3,
              },
            ]}
          />
        ))}
      </View>
    );
  };

  useEffect(() => {
    if (!showHeatmap) return;
    if (mapDetails.rows <= 0 || mapDetails.columns <= 0) return;
    const heatmapRows = mapDetails.rows;
    const heatmapCols = mapDetails.columns;
    const totalCells = heatmapRows * heatmapCols;
    const heatmapSummary = {
      nonRoom: 0,
      empty: 0,
      lessHalf: 0,
      half: 0,
      moreHalf: 0,
      full: 0,
    };

    for (let index = 0; index < totalCells; index += 1) {
      const room = rooms.find((r) => r.cells.includes(index));
      if (!room) {
        heatmapSummary.nonRoom += 1;
        continue;
      }
      const currentOccupancy = room.currentOccupancy ?? 0;
      const ratio = room.maxCapacity ? currentOccupancy / room.maxCapacity : 0;
      if (currentOccupancy === 0) heatmapSummary.empty += 1;
      else if (ratio < 0.5) heatmapSummary.lessHalf += 1;
      else if (ratio === 0.5) heatmapSummary.half += 1;
      else if (ratio < 1) heatmapSummary.moreHalf += 1;
      else heatmapSummary.full += 1;
    }
  }, [showHeatmap, rooms, getVisitorsByRoom]);

  const getHeatmapColor = (roomId?: number) => {
    if (!roomId) return "#3b82f6";
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return "#3b82f6";
    const currentOccupancy = room.currentOccupancy ?? 0;
    if (currentOccupancy === 0) return "#4caf50";
    const ratio = room.maxCapacity ? currentOccupancy / room.maxCapacity : 0;
    if (ratio < 0.5) return "#facc15";
    if (ratio === 0.5) return "#fb923c";
    if (ratio < 1) return "#ef4444";
    return "#7f1d1d";
  };

  const heatmapCellColors = useMemo(() => {
    if (!showHeatmap) return undefined;
    if (mapDetails.rows <= 0 || mapDetails.columns <= 0) return undefined;
    const colors: Record<number, string> = {};
    const totalCells = mapDetails.rows * mapDetails.columns;
    for (let index = 0; index < totalCells; index += 1) {
      const room = rooms.find((r) => r.cells.includes(index));
      colors[index] = getHeatmapColor(room?.id);
    }
    return colors;
  }, [showHeatmap, rooms, getVisitorsByRoom]);

  const heatmapLegendItems = [
    { label: "No cage", color: "#3b82f6" },
    { label: "Empty (0)", color: "#4caf50" },
    { label: "Less than half", color: "#facc15" },
    { label: "Half (50%)", color: "#fb923c" },
    { label: "More than half", color: "#ef4444" },
    { label: "Full", color: "#7f1d1d" },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Instructions"
        lines={[
          "To Filter: Press the cage you want to view",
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
          <View style={styles.headerActions}>
            <Pressable onPress={() => setShowHelp(true)}>
              <Ionicons name="help" style={{ fontSize: 24 }} />
            </Pressable>
            <Pressable
              style={styles.mapCreatorLink}
              onPress={() => router.push("/(admin)/mapcreator")}
            >
              <Ionicons name="create-outline" style={styles.mapCreatorIcon} />
              <Text style={styles.mapCreatorText}>Map Creator</Text>
            </Pressable>
            <Pressable
              style={[
                styles.heatmapToggle,
                showHeatmap ? styles.heatmapToggleActive : null,
              ]}
              onPress={() => {
                setShowHeatmap((prev) => !prev);
              }}
            >
              <Text style={styles.heatmapToggleText}>
                {showHeatmap ? "Standard Map" : "Heat Map"}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.title}>Smart Zoo</Text>
          <Text style={styles.subtitle}>{activeBranch}</Text>
        </View>

        <View
          style={styles.mapContainer}
          onLayout={(event: LayoutChangeEvent) => {
            setMapContainerWidth(event.nativeEvent.layout.width);
          }}
        >
          <GridMap
            rows={mapDetails.rows}
            cols={mapDetails.columns}
            cellSize={cellSize}
            saved={
              showHeatmap
                ? new Set()
                : new Set(rooms.flatMap((room) => room.cells))
            }
            //saved={new Set([0,1, 2,5, 6,7])}
            selected={new Set()}
            cellColors={heatmapCellColors}
            onCellPress={(index: number) => {
              if (showHeatmap) return;
              if (rooms.some((room) => room.cells.includes(index))) {
                const room = rooms.find((room) => room.cells.includes(index));
                setFilteredRooms(room ? [room] : []);
              } else {
                setFilteredRooms(rooms);
              }
            }}
          />
        </View>
        {showHeatmap ? (
          <View style={styles.heatmapLegend}>
            {heatmapLegendItems.map((item) => (
              <View key={item.label} style={styles.heatmapLegendItem}>
                <View
                  style={[
                    styles.heatmapLegendSwatch,
                    { backgroundColor: item.color },
                  ]}
                />
                <Text style={styles.heatmapLegendLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cage Overview</Text>
          <Pressable onPress={() => setFilteredRooms(rooms)}>
            <Text>
              <Ionicons name="refresh-circle-outline" style={styles.title} />{" "}
              Reset Filter
            </Text>
          </Pressable>
          <View style={styles.roomGrid}>
            {console.log(
              `[Map] Rendering filtered rooms with ${filteredRooms.length} rooms:`,
              filteredRooms.map((r) => ({
                id: r.id,
                name: r.name,
                occupancy: r.currentOccupancy,
                max: r.maxCapacity,
              })),
            )}
            {filteredRooms.map((room) => {
              const currentOccupancy = room.currentOccupancy ?? 0;
              console.log(
                `[Map] Room ${room.id} (${room.name}): rendering with occupancy ${currentOccupancy}/${room.maxCapacity}`,
              );
              const isOccupied = currentOccupancy > 0;
              const isFull = currentOccupancy >= room.maxCapacity;
              const currentTemp = roomTemperatures[room.id];
              const roomVisitors = activeVisitors.filter(
                (visitor) => Number(visitor.roomId) === Number(room.id),
              );
              const stableStaff = Object.entries(staffPresence[room.id] || {})
                .filter(([_, count]) => count >= 2) // threshold
                .map(([staffId]) =>
                  staff.find((s) => s.staffID === Number(staffId)),
                )
                .filter(Boolean);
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
                    {currentOccupancy}/{room.maxCapacity}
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
                  {stableStaff.length > 0 && (
                    <View style={styles.visitorsList}>
                      {stableStaff.map((s) => (
                        <Text key={s!.staffID} style={styles.staffName}>
                          {s!.name}
                        </Text>
                      ))}
                    </View>
                  )}
                  {roomVisitors.length > 0 && (
                    <View style={styles.visitorsList}>
                      {roomVisitors.map((visitor) => (
                        <Text key={visitor.id} style={styles.visitorName}>
                          {visitor.visitorName}
                        </Text>
                      ))}
                    </View>
                  )}
                  <Text>Cage ID: {room.id}</Text>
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
              <Text style={styles.statLabel}>Total Cages</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>
                {
                  rooms.filter((r) => {
                    const currentOccupancy = r.currentOccupancy ?? 0;
                    return currentOccupancy > 0;
                  }).length
                }
              </Text>
              <Text style={styles.statLabel}>Occupied</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>
                {
                  rooms.filter((r) => {
                    const currentOccupancy = r.currentOccupancy ?? 0;
                    return currentOccupancy < r.maxCapacity;
                  }).length
                }
              </Text>
              <Text style={styles.statLabel}>Available</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Temperature Trends</Text>
          <Text style={styles.subtitle}>
            Average Branch Temperature: {formatTemperature(averageBranchTemp)}
          </Text>
          <Text style={styles.helperText}>
            Requires Pico temperature sensors to populate live readings.
          </Text>
          {temperatureLoading ? (
            <Text style={styles.emptyText}>Loading temperature history...</Text>
          ) : temperatureError ? (
            <Text style={styles.errorText}>{temperatureError}</Text>
          ) : temperatureHistory.length > 0 ? (
            temperatureHistory.map((room) => {
              const values = room.readings.map(
                (reading) => reading.temperature,
              );
              return (
                <View key={room.roomID} style={styles.tempCard}>
                  <Text style={styles.tempRoomName}>{room.roomName}</Text>
                  <LineChart data={values} />
                  <View style={styles.tempMetaRow}>
                    <Text style={styles.tempMeta}>
                      Latest:{" "}
                      {formatTemperature(values[values.length - 1] ?? null)}
                    </Text>
                    <Text style={styles.tempMeta}>Points: {values.length}</Text>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyText}>No temperature history yet.</Text>
          )}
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
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  mapCreatorLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#dcfce7",
  },
  mapCreatorIcon: {
    fontSize: 14,
    color: "#15803d",
  },
  mapCreatorText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#15803d",
  },
  heatmapToggle: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#dcfce7",
  },
  heatmapToggleActive: {
    backgroundColor: "#bbf7d0",
  },
  heatmapToggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#15803d",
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
  heatmapLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginTop: 12,
    marginHorizontal: 16,
  },
  heatmapLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  heatmapLegendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  heatmapLegendLabel: {
    fontSize: 12,
    color: "#374151",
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
    color: "#16a34a",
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
  staffName: {
    fontSize: 11,
    color: "#8b0000",
    marginBottom: 4,
    textAlign: "center",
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
  lineChart: {
    position: "relative",
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: "#f9fafb",
    borderRadius: 8,
  },
  lineSegment: {
    position: "absolute",
    height: 2,
    left: 0,
    top: 0,
  },
  linePoint: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tempCard: {
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  tempRoomName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  tempMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  tempMeta: {
    fontSize: 12,
    color: "#666",
  },
  errorText: {
    fontSize: 12,
    color: "#d32f2f",
    marginTop: 8,
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#16a34a",
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 14,
    color: "#666",
  },
});
