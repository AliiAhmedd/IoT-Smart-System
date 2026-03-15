import { CageOverviewCard } from "@/components/CageOverviewCard";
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
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDomain } from "@/contexts/DomainContext";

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
  const {
    activeVisitors,
    getVisitorsByRoom,
    loadData: loadVisitors,
  } = useVisitors();
  const { activeBranch } = useBranch();
  const { width } = useWindowDimensions();

  const isWide = width >= 1100;

  //const [filteredRooms, setFilteredRooms] = useState(rooms);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [roomTemperatures, setRoomTemperatures] = useState<
    Record<string, number | null>
  >({});
  const [mapContainerWidth, setMapContainerWidth] = useState<number | null>(
    null,
  );
  const { domain, theme, setDomain } = useDomain();
  const [showHelp, setShowHelp] = useState(false);
  const { staff, loadStaff } = useStaff();
  const [staffPresence, setStaffPresence] = useState<
    Record<number, Record<number, number>>
  >({});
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
    if (!mapContainerWidth || cols <= 0) return isWide ? 60 : 44;
    const size = Math.floor(mapContainerWidth / cols);
    return Math.max(20, Math.min(isWide ? 62 : 48, size));
  }, [isWide, mapContainerWidth, mapDetails.columns]);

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
      for (const roomIdStr in prev) {
        const roomId = Number(roomIdStr);

        for (const staffIdStr in prev[roomId]) {
          const staffId = Number(staffIdStr);

          const newValue = prev[roomId][staffId] - 0.5;

          if (newValue > 0) {
            if (!updated[roomId]) updated[roomId] = {};
            updated[roomId][staffId] = newValue;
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

  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);

  /*useEffect(() => {
    setFilteredRooms(rooms);
  }, [rooms]); */
  const filteredRooms = useMemo(() => {
    if (selectedRoomId === null) return rooms;
    return rooms.filter((r) => r.id === selectedRoomId);
  }, [rooms, selectedRoomId]);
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
          `${SERVER_URL}/api/temperature/history?branchName=${encodeURIComponent(activeBranch)}&limit=20`,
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
  }, [showHeatmap, rooms, , mapDetails.rows, mapDetails.columns]);
  // removed getVisitorsByRoom
  const heatmapLegendItems = [
    { label: "No cage", color: "#3b82f6" },
    { label: "Empty (0)", color: "#4caf50" },
    { label: "Less than half", color: "#facc15" },
    { label: "Half (50%)", color: "#fb923c" },
    { label: "More than half", color: "#ef4444" },
    { label: "Full", color: "#7f1d1d" },
  ];

  const occupiedCount = rooms.filter(
    (r) => (r.currentOccupancy ?? 0) > 0,
  ).length;
  const availableCount = rooms.filter(
    (r) => (r.currentOccupancy ?? 0) < r.maxCapacity,
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Instructions"
        lines={[
          `To filter: press the ${domain=="zoo" ?"cage" : domain=="hospital" ? "ward" : "room"} you want to view`,
          'To show all, select an empty cell or press "Reset Filter"',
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
            onPress={() => router.push("/(admin)/mapcreator")}
          >
            <Ionicons name="create-outline" size={12} color="#15803d" />
            <Text style={styles.topPillText}>Edit Map</Text>
          </Pressable>
          <Pressable
            style={[styles.topPill, showHeatmap ? styles.topPillActive : null]}
            onPress={() => setShowHeatmap((prev) => !prev)}
          >
            <Text style={styles.topPillText}>
              {showHeatmap ? "Standard Map" : "Heat Map"}
            </Text>
          </Pressable>
        </View>
        {/* <Text style={styles.topTitle}>Smart Zoo</Text> */}
        <View style={styles.branchChip}>
          <Text style={styles.branchChipText}>{activeBranch}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.screenContent}>
        <View style={[styles.workspace, !isWide && styles.workspaceStacked]}>
          <View style={[styles.leftPanel, !isWide && styles.fullWidthPanel]}>
            <View
              style={styles.panelCard}
              onLayout={(event: LayoutChangeEvent) => {
                setMapContainerWidth(event.nativeEvent.layout.width - 28);
              }}
            >
              <Text style={styles.sectionTitle}>
                {domain == "zoo"
                  ? "Zoo Map"
                  : domain == "hospital"
                    ? "Hospital Map"
                    : "Rooms"}
              </Text>

              {mapDetails.rows > 0 && mapDetails.columns > 0 ? (
                <View style={styles.mapContainer}>
                  <GridMap
                    rows={mapDetails.rows}
                    cols={mapDetails.columns}
                    cellSize={cellSize}
                    saved={
                      showHeatmap
                        ? new Set()
                        : new Set(rooms.flatMap((room) => room.cells))
                    }
                    selected={new Set()}
                    cellColors={heatmapCellColors}
                    onCellPress={(index: number) => {
                      if (showHeatmap) return;
                      if (rooms.some((room) => room.cells.includes(index))) {
                        const room = rooms.find((item) =>
                          item.cells.includes(index),
                        );
                        setSelectedRoomId(room ? room.id : null);
                        //setFilteredRooms(room ? [room] : []);
                      } else {
                        //setFilteredRooms(rooms);
                        setSelectedRoomId(null);
                      }
                    }}
                  />
                </View>
              ) : (
                <Text style={styles.emptyText}>
                  No map configured for this branch
                </Text>
              )}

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
                      <Text style={styles.heatmapLegendLabel}>
                        {item.label}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>

          <View style={[styles.rightPanel, !isWide && styles.fullWidthPanel]}>
            <View style={styles.overviewHeaderCard}>
              <View style={styles.overviewHeaderTop}>
                <Text style={styles.sectionTitle}>
                  {domain == "zoo"
                    ? "Cage Overview"
                    : domain == "hospital"
                      ? "Ward Overview"
                      : "Room Overview"}
                </Text>
                <Pressable
                  style={styles.inlineIconButton}
                  onPress={() => setFilteredRooms(rooms)}
                >
                  <Ionicons
                    name="refresh-circle-outline"
                    size={20}
                    color={theme.primary}
                  />
                  <Text
                    style={[styles.inlineIconText, { color: theme.primary }]}
                  >
                    Reset Filter
                  </Text>
                </Pressable>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: theme.primary }]}>
                    {rooms.length}
                  </Text>
                  <Text style={styles.statLabel}>
                    {domain == "zoo" ? "Total Cages" : "Total Rooms"}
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

            <View style={styles.roomsContent}>
              {filteredRooms.length > 0 ? (
                filteredRooms.map((room) => {
                  const roomVisitors = activeVisitors.filter(
                    (visitor) => Number(visitor.roomId) === Number(room.id),
                  );
                  return (
                    <CageOverviewCard
                      key={room.id}
                      room={room}
                      currentTemp={roomTemperatures[room.id]}
                      visitors={roomVisitors}
                      labelPrefix="Cage ID"
                      mode="grid"
                    />
                  );
                })
              ) : (
                <Text style={styles.emptyText}>
                  No {domain == "zoo" ? "cages" : "rooms"} match this filter
                </Text>
              )}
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
    backgroundColor: "#f2f3f5",
  },
  topBar: {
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
  },
  workspaceStacked: {
    flexDirection: "column",
  },
  leftPanel: {
    flex: 1,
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
  sectionTitle: {
    fontSize: 26,
    fontWeight: "700",
    color: "#1f2937",
  },
  mapContainer: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  heatmapLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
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
  overviewHeaderCard: {
    backgroundColor: "#f8faf8",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    padding: 16,
  },
  overviewHeaderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
    fontWeight: "800",
    color: "#2f9e44",
    lineHeight: 48,
  },
  statLabel: {
    marginTop: 2,
    fontSize: 20,
    textAlign: "center",
    color: "#4b5563",
  },
  roomsContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignContent: "center",
    padding: 12,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    color: "#6b7280",
    textAlign: "center",
    marginTop: 12,
  },
});
