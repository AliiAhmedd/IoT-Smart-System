import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/build/Ionicons";
import { CageOverviewCard } from "./CageOverviewCard";

type VisitorLite = {
  id: string | number;
  visitorName: string;
  roomId: string | number;
};

type RoomLite = {
  id: number;
  name: string;
  maxCapacity: number;
  currentOccupancy?: number;
  cells: number[];
  animalTypeId?: number | null;
};

type Props = {
  title?: string;
  rooms: RoomLite[];
  filteredRooms: RoomLite[];
  setFilteredRooms: (rooms: RoomLite[]) => void;

  roomTemperatures: Record<string | number, number | null | undefined>;
  activeVisitors: VisitorLite[];

  idLabelPrefix?: string; // "Cage ID"
};

export function CageOverviewGrid({
  title = "Cage Overview",
  rooms,
  filteredRooms,
  setFilteredRooms,
  roomTemperatures,
  activeVisitors,
  idLabelPrefix = "Cage ID",
}: Props) {
  // Pre-group visitors by roomId once (avoids filtering inside every card render)
  const visitorsByRoomId = useMemo(() => {
    const map = new Map<string, VisitorLite[]>();
    for (const v of activeVisitors) {
      const key = String(v.roomId);
      const arr = map.get(key);
      if (arr) arr.push(v);
      else map.set(key, [v]);
    }
    return map;
  }, [activeVisitors]);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{}</Text>

      <Pressable
        onPress={() => setFilteredRooms(rooms)}
        style={styles.resetRow}
      >
        <Ionicons name="refresh-circle-outline" style={styles.resetIcon} />
        <Text style={styles.resetText}>Reset Filter</Text>
      </Pressable>

      <View style={styles.roomGrid}>
        {filteredRooms.map((room) => (
          <CageOverviewCard
            key={room.id}
            room={room}
            currentTemp={roomTemperatures[room.id]}
            visitors={visitorsByRoomId.get(String(room.id)) ?? []}
            labelPrefix={idLabelPrefix}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  resetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  resetIcon: {
    fontSize: 20,
    color: "#333",
  },
  resetText: {
    fontSize: 14,
    color: "#333",
    fontWeight: "600",
  },
  roomGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
});

