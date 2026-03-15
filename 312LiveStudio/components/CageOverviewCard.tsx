import React, { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSocket } from "@/contexts/SocketContext"; // adjust path to your actual file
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
  room: RoomLite;
  currentTemp?: number | null;
  visitors?: VisitorLite[];
  labelPrefix?: string;
  mode?: "grid" | "list";
};

function formatTemp(temp?: number | null) {
  if (temp === null || temp === undefined || Number.isNaN(temp)) return "--";
  return `${temp.toFixed(1)}C`;
}

function CageOverviewCardBase({
  room,
  currentTemp,
  visitors = [],
  labelPrefix = "Cage ID",
  mode = "grid",
}: Props) {
  const { activeAlarm } = useSocket();
  const currentOccupancy = room.currentOccupancy ?? 0;

  const { isOccupied, isFull } = useMemo(() => {
    const occupied = currentOccupancy > 0;
    const full = currentOccupancy >= room.maxCapacity;
    return { isOccupied: occupied, isFull: full };
  }, [currentOccupancy, room.maxCapacity]);

  const containerStyle = useMemo(() => {
    const modeStyle = mode === "list" ? styles.roomCardList : styles.roomCardGrid;
    if (isFull) return [styles.roomCardBase, modeStyle, styles.roomFull];
    if (isOccupied) return [styles.roomCardBase, modeStyle, styles.roomOccupied];
    return [styles.roomCardBase, modeStyle, styles.roomAvailable];
  }, [isFull, isOccupied, mode]);

  const statusStyle = useMemo(() => {
    if (isFull) return [styles.roomStatus, styles.statusFull];
    if (isOccupied) return [styles.roomStatus, styles.statusOccupied];
    return [styles.roomStatus, styles.statusAvailable];
  }, [isFull, isOccupied]);

  const statusText = isFull ? "Full" : isOccupied ? "Occupied" : "Available";
  const isAlarmActive = activeAlarm?.roomID === String(room.id);

  return (    
    <View style={containerStyle}>
      <Text style={[styles.roomName, mode === "list" ? styles.roomNameList : null]}>{room.name}</Text>

    <View style={{ flexDirection:"row", alignItems:"center" }}>
      <Text style={[styles.roomCapacity, mode === "list" ? styles.roomCapacityList : null]}>
        {currentOccupancy}/{room.maxCapacity}   
      </Text>
      
    </View>
    <Text style={styles.visitorStylingType }>Visitors & Staff</Text>

      <Text style={[statusStyle, mode === "list" ? styles.roomStatusList : null]}>{statusText}</Text>

      <Text style={[styles.roomTemperature, mode === "list" ? styles.roomMetaList : null]}>
        Temp: {formatTemp(currentTemp)}
      </Text>
      <Text></Text>
      {visitors.length > 0 ? (
        <View style={styles.visitorsList}>
          {visitors.map((v) => (
            <Text key={String(v.id)} style={styles.visitorName}>
              {v.visitorName} {/* doesnt work with visitorName but works with name even tho syntax */}
            </Text>
          ))}
        </View>
      ) : null}

      <Text style={[styles.idText, mode === "list" ? styles.roomMetaList : null]}>
        {labelPrefix}: {room.id}
      </Text>
      <Text style={styles.AlarmText}>{isAlarmActive ? "ALARM TRIGGERED" : ""}</Text>
      
    </View>
  );
}

export const CageOverviewCard = memo(CageOverviewCardBase);

const styles = StyleSheet.create({
  roomCardBase: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
    AlarmText:{
    color:'red',
    fontWeight:'bold',
    fontSize:20,
  },
  roomCardGrid: {
    //width: "30%",
    width: 240,          // ✅ makes them look like proper cards
    minWidth: 120,
    padding: 16,
    alignSelf:'center',
  },
  roomCardList: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    padding: 14,
    borderColor: "#7abd80",
    backgroundColor: "#eef8ee",
  },
  roomAvailable: {
    backgroundColor: "#eef8ee",
    borderColor: "#7abd80",
  },
  roomOccupied: {
    backgroundColor: "#eef8ee",
    borderColor: "#7abd80",
  },
  visitorStylingType:{
    fontSize: 12,
    color: "#1f2937",
    marginLeft: 6,
  },
  roomFull: {
    backgroundColor: "#eef8ee",
    borderColor: "#7abd80",
  },
  roomName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 8,
    textAlign: "center",
  },
  roomNameList: {
    fontSize: 26,
    marginBottom: 4,
  },
  roomCapacity: {
    fontSize: 20,
    fontWeight: "700",
    color: "#2f9e44",
    marginBottom: 4,
  },
  roomCapacityList: {
    fontSize: 42,
    lineHeight: 44,
    fontWeight: "800",
  },
  roomStatus: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },
  roomStatusList: {
    fontSize: 24,
    marginBottom: 6,
  },
  roomTemperature: {
    fontSize: 12,
    color: "#1f2937",
    marginBottom: 4,
  },
  roomMetaList: {
    fontSize: 20,
  },
  statusAvailable: { color: "#2f9e44" },
  statusOccupied: { color: "#f59e0b" },
  statusFull: { color: "#dc2626" },
  visitorsList: {
    width: "100%",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#d1d5db",
  },
  visitorName: {
    fontSize: 12,
    color: "#4b5563",
    marginBottom: 4,
    textAlign: "center",
  },
  idText: {
    marginTop: 6,
    fontSize: 12,
    color: "#1f2937",
  },
});
