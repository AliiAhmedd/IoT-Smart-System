import AlarmPopup from "@/components/AlarmPopup";
import BatteryPopup from "@/components/BatteryPopup";
import ConfirmModal from "@/components/ConfirmModal";
import { SERVER_URL, SERVER_IP } from "@/data/config";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import { useRooms } from "./RoomContext";

const SocketContext = createContext<SocketContextValue | null>(null);
type Alarm = {
  id: string; // unique id for rendering / queueing
  roomID: string;
  roomName: string;
  ts: number;
  closestStaff: ClosestStaff[];
};
type ClosestStaff = {
  staffID: number;
  name: string;
  currentRoomID: number;
  staffType: string;
  distance: number;
};
type LiveAlert = {
  id: string;
  code: string; // PATIENT ALARM
  meaning: string; // Patient alarm triggered
  description: string; // Alarm triggered in Room X
  roomId?: string;
  roomName?: string;
  timestamp: number;
  scope: "branch" | "global";
};
type SocketContextValue = {
  activeAlarm: Alarm | null;
  liveAlerts: LiveAlert[];
  lastAlarmRoomID: string | null;
  activeBatteryAlert: LiveAlert | null; //
  acknowledgeAlarm: () => void;
  acknowledgeBatteryAlert: () => void;
  send: (message: any) => void;
  staffLocations: Record<string, StaffLocation>; // new
};

type StaffLocation = {
  staffID: string | number;
  roomID: number;
  roomName: string;
};

const ACKNOWLEDGED_ALERTS_KEY = "@acknowledged_alerts_v2";

async function readAcknowledgedAlarms() {
  const raw = await AsyncStorage.getItem(ACKNOWLEDGED_ALERTS_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function writeAcknowledgedAlarms(keys: string[]) {
  const serialized = JSON.stringify(keys.slice(-300));

  await AsyncStorage.setItem(ACKNOWLEDGED_ALERTS_KEY, serialized);
}

export default function SocketProvider({ children }: { children: ReactNode }) {
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<Alarm | null>(null);
  const [lastAlarmRoomID, setLastAlarmRoomID] = useState<string | null>(null);
  const [showPopup, setShowPopup] = useState(false);
  const [pendingAckKey, setPendingAckKey] = useState<string | null>(null);
  const [staffLocations, setStaffLocations] = useState<
    Record<string, StaffLocation>
  >({});
  const { updateRoomOccupancy } = useRooms();
  const acknowledgedAlarmKeysRef = useRef<Set<string>>(new Set());
  const [activeBatteryAlert, setActiveBatteryAlert] =
    useState<LiveAlert | null>(null);

  useEffect(() => {
    let isMounted = true;
    const loadAcknowledged = async () => {
      try {
        const keys = await readAcknowledgedAlarms();
        if (!isMounted) return;
        acknowledgedAlarmKeysRef.current = new Set(keys);
      } catch (error) {
        console.error("Failed to load acknowledged alarms:", error);
      }
    };

    loadAcknowledged();
    return () => {
      isMounted = false;
    };
  }, []);

  const acknowledgeBatteryAlert = () => {
    setActiveBatteryAlert(null);
  };

  const acknowledgeAlarm = () => {
    setActiveAlarm(null);
    if (!pendingAckKey) return;

    const next = new Set(acknowledgedAlarmKeysRef.current);
    next.add(pendingAckKey);
    acknowledgedAlarmKeysRef.current = next;
    writeAcknowledgedAlarms(Array.from(next)).catch((error) => {
      console.error("Failed to save acknowledged alarms:", error);
    });
    setPendingAckKey(null);
  };
  useEffect(() => {
    console.log("MONITOR liveAlerts:", liveAlerts.length, liveAlerts);
  }, [liveAlerts]);

  const socketRef = useRef<any>(null);
  useEffect(() => {
    console.log(`[SOCKET] Connecting to ws://${SERVER_IP}`);
    const ws = new WebSocket(`ws://${SERVER_IP}`);
    socketRef.current = ws;

    ws.onopen = () => {
      console.log("[SOCKET] Connected to WS server");
    };
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log("[SOCKET] Received message:", data);
      switch (data.type) {
        case "ALARM":
          console.log(`Alarm received: ${data.roomID}`);
          console.log("Closest Staff: ", data.closestStaff);
          const AlarmroomID = String(data.roomID ?? data.payload?.roomID ?? "");
          //const ackKey = `ALARM:${AlarmroomID}`;
          const ackKey = `ALARM:${AlarmroomID}:${data.ts ?? Date.now()}`;
          const alarm: Alarm = {
            id: `${data.roomID}_${Date.now()}`,
            roomID: AlarmroomID,
            roomName: data.roomName,
            ts: Date.now(),
            closestStaff: data.closestStaff ?? [],
          };
          setLastAlarmRoomID(AlarmroomID);
          if (!acknowledgedAlarmKeysRef.current.has(ackKey)) {
            setPendingAckKey(ackKey);
            setActiveAlarm(alarm);
          }
          const alertItem: LiveAlert = {
            id: alarm.id,
            code: "ALARM",
            meaning: "Alarm triggered",
            description: `Alarm triggered in ${alarm.roomName || "room"} (${alarm.roomID})`,
            roomId: alarm.roomID,
            roomName: alarm.roomName,
            timestamp: alarm.ts,
            scope: "global", // change if you want to differentiate
          };
          setLiveAlerts((prevAlerts) => [alertItem, ...prevAlerts]);
          break;
        case "STAFF_IN_OUT":
          const { staffID, roomID, roomName, action } = data;
          setStaffLocations((prev) => {
            const updated = { ...prev };
            if (action === "IN") {
              updated[staffID] = { staffID, roomID, roomName };
            } else if (action === "OUT") {
              delete updated[staffID];
            }
            return updated;
          });
          break;
        case "ANIMAL_ESCAPED":
          console.log("Animal Escaped event received:", data);
          const {
            currRoomID,
            assignedRoomID,
            animalType,
            roomName: currRoomName,
            closestStaff,
          } = data;
          const escapeAlert: LiveAlert = {
            id: `escape_${currRoomID}_${Date.now()}`,
            code: "ANIMAL ESCAPED",
            meaning: "An animal has escaped its enclosure",
            description: `${animalType} escaped from its Enclosure ${assignedRoomID} and is now in ${currRoomName ? currRoomName : currRoomID}`,
            roomId: String(currRoomID),
            roomName: currRoomName,
            timestamp: Date.now(),
            scope: "global",
          };
          const animalAlarm: Alarm = {
            id: `alarm_${currRoomID}_${Date.now()}`,
            roomID: String(currRoomID), // current room ID where the animal is now
            roomName: currRoomName, // new Current Room
            ts: Date.now(),
            closestStaff: closestStaff ?? [], // normal - use []
          };
          //setActiveAlarm(escapeAlert);
          setActiveAlarm(animalAlarm);

          setLiveAlerts((prev) => [escapeAlert, ...prev]);
          break;
        case "ROOM_OCCUPANCY_UPDATE":
          console.log("[SOCKET] Room occupancy update received:", data);
          console.log(
            `[SOCKET] Room ${data.roomID} (${data.roomName}): ${data.currentOccupancy}/${data.maxOccupancy}`,
          );
          // Update occupancy in RoomContext
          console.log(
            `[SOCKET] Calling updateRoomOccupancy(${data.roomID}, ${data.currentOccupancy})`,
          );
          updateRoomOccupancy(data.roomID, data.currentOccupancy);
          console.log(`[SOCKET] updateRoomOccupancy called successfully`);
          break;
        case "TEMPERATURE_ALERT": {
          const isBreach = data.status === "breach";
          const alertTs = Date.now();
          const alertItem: LiveAlert = {
            id: `temp_${data.roomID}_${alertTs}`,
            code: isBreach ? "Temperature Alert" : "Temperature Recovered",
            meaning: isBreach
              ? "Room temperature outside safe animal range"
              : "Room temperature back in safe animal range",
            description: `${data.roomName || "Room"} (${data.roomID}) - ${data.animalName || "Animal"}: ${data.temperature}C (safe ${data.minSafeTemperature}C to ${data.maxSafeTemperature}C)`,
            roomId: String(data.roomID ?? ""),
            timestamp: alertTs,
            scope: "global",
          };
          setLiveAlerts((prevAlerts) => [alertItem, ...prevAlerts]);
          break;
        }
        case "BATTERY_ALERT": {
          const alertTs = Date.now();

          const alertItem: LiveAlert = {
            id: `battery_${data.roomID}_${alertTs}`,
            code: "Battery Alert",
            meaning: "Sensor battery depleted",
            description: `${data.roomName || "Room"} (${data.roomID}) - ${
              data.sensorName || "Sensor"
            } battery has died${data.batteryLevel !== undefined ? ` (${data.batteryLevel}%)` : ""}`,
            roomId: String(data.roomID ?? ""),
            timestamp: alertTs,
            scope: "global",
          };

          const bateryAlarm: Alarm = {
            id: `alarm_${data.roomID}_${alertTs}`,
            roomID: String(data.roomID ?? ""),
            roomName: data.roomName,
            ts: alertTs,
            closestStaff: [],
          };

          setActiveAlarm(bateryAlarm);
          setLiveAlerts((prevAlerts) => [alertItem, ...prevAlerts]);
          break;
        }
        default:
          console.warn("Unknown msg type received ", data);
          break;
      }
    };
    ws.onclose = () => {
      console.log("Socket closed");
      setShowPopup(true);
    };
    ws.onerror = (error) => {
      console.error("Socket error:", error);
    };
    return () => {
      ws.close();
    };
  }, []); // on init open socket

  const send = (message: any) => {
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn("WS not connected yet - cannot send");
      return;
    }
    ws.send(JSON.stringify(message)); // useRef means it stays persistent and doesnt need to rerender at all.
  };

  return (
    <SocketContext.Provider
      value={{
        send,
        activeAlarm,
        lastAlarmRoomID,
        liveAlerts,
        activeBatteryAlert,
        acknowledgeAlarm,
        acknowledgeBatteryAlert,
        staffLocations,
      }}
    >
      {children}
      <AlarmPopup />
      <BatteryPopup />
      <ConfirmModal
        visible={showPopup}
        title="Connection Lost"
        message="The connection to the server has been lost. Please check your network or restart the application."
        onConfirm={() => {
          setShowPopup(false);
        }}
        confirmText="OK"
        onCancel={() => setShowPopup(false)}
      ></ConfirmModal>
    </SocketContext.Provider>
  );
}
export function useSocket(): SocketContextValue {
  const context = useContext(SocketContext);
  if (context === null) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
}
