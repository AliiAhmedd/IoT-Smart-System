import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { SERVER_URL } from "@/data/config";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { Platform } from "react-native";
import { useBranch } from "./BranchContext";

export interface Room {
  id: number;
  name: string;
  maxCapacity: number;
  currentOccupancy?: number;
  cells: number[];
  animalTypeId?: number | null;
}

type MapLayout = {
  rows: number;
  columns: number;
  rooms: Room[]; // arr of rooms
};

interface RoomContextType {
  rooms: Room[];
  mapDetails: { rows: number; columns: number };
  addRoom: (
    name: string,
    maxCapacity: number,
    cells: number[],
    animalTypeId?: number | null,
  ) => Promise<void>;
  removeRoom: (roomId: number) => Promise<void>;
  updateRoomCapacity: (roomId: number, maxCapacity: number) => Promise<void>;
  updateRoomOccupancy: (roomId: number, currentOccupancy: number) => void;
  getRooms: () => Room[];
  loadRooms: (mapID?: number) => Promise<void>;
  saveMap: (layout: MapLayout) => Promise<void>;
  getRoomById: (roomId: number) => Room | undefined;
}

const RoomContext = createContext<RoomContextType | undefined>(undefined);

const ROOMS_KEY_PREFIX = "@rooms";

export function RoomProvider({ children }: { children: ReactNode }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [mapDetails, setMapDetails] = useState<{
    rows: number;
    columns: number;
  }>({ rows: 0, columns: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const { activeBranch } = useBranch();
  const normalizedBranch = activeBranch?.trim() || "Main"; //ensure branch name is never empty

  useEffect(() => {
    loadRooms();
  }, [activeBranch]);

  const getRoomsKey = () => `${ROOMS_KEY_PREFIX}_${activeBranch}`;

  const loadRooms = async (mapID?: number) => {
    try {
      const payload = {
        mapID: mapID || 0,
        branchName: normalizedBranch,
      };
      console.log("[RoomContext] loadRooms request:", payload);

      const response = await axios.post(
        SERVER_URL + "/api/loadMapLayout",
        payload,
      );

      //console.log("[RoomContext] loadRooms response:", response.data);
      const wards = response.data.wards || [];
      const mappedRooms = wards.map((ward: any) => {
        return {
          id: Number(ward.id),
          name: ward.name,
          maxCapacity: ward.capacity.max,
          currentOccupancy: ward.capacity.current || 0,
          cells: ward.position ?? 0,
          animalTypeId:
            ward.animalTypeId !== undefined && ward.animalTypeId !== null
              ? Number(ward.animalTypeId)
              : null,
        };
      });
      console.log("[RoomContext] Mapped Rooms on Load:", mappedRooms);
      setRooms(mappedRooms || []);
      setMapDetails({
        rows: response.data.rows || 0,
        columns: response.data.columns || 0,
      });
      /*       const savedRooms = await AsyncStorage.getItem(getRoomsKey());
      if (savedRooms) {
        setRooms(JSON.parse(savedRooms));
      } else {
        // First time - save default rooms
        await AsyncStorage.setItem(getRoomsKey(), JSON.stringify(DEFAULT_ROOMS));
      } */
    } catch (error) {
      console.error("[RoomContext] Error loading rooms:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveRooms = async (updatedRooms: Room[]) => {
    // add all rooms to DB
    try {
      console.log("[RoomContext] Saving rooms:", updatedRooms);
      await AsyncStorage.setItem(getRoomsKey(), JSON.stringify(updatedRooms));

      setRooms(updatedRooms);
    } catch (error) {
      console.error("Error saving rooms:", error);
    }
  };

  const saveMap = async (layout: MapLayout) => {
    try {
      console.log("=== RoomContext.saveMap CALLED ===");
      console.log("[RoomContext] SERVER_URL:", SERVER_URL);
      console.log("[RoomContext] activeBranch:", activeBranch);
      console.log("[RoomContext] Saving map layout to server:", layout);

      await AsyncStorage.setItem(getRoomsKey(), JSON.stringify(layout.rooms));
      setRooms(layout.rooms);
      setMapDetails({ rows: layout.rows, columns: layout.columns });

      const payload = {
        rows: layout.rows,
        columns: layout.columns,
        mapName: "Default Map",
        branchName: activeBranch,
        rooms: layout.rooms,
      };

      console.log(
        "[RoomContext] saveMap request payload:",
        JSON.stringify(payload, null, 2),
      );
      console.log(
        "[RoomContext] Making POST request to:",
        SERVER_URL + "/api/saveMapLayout",
      );

      const response = await axios.post(
        SERVER_URL + "/api/saveMapLayout",
        payload,
      );

      console.log("[RoomContext] Map saved successfully:", response.data);

      // Reload rooms from server after save (same as appointments do)
      await loadRooms();
      console.log("[RoomContext] Rooms reloaded after save");
    } catch (error: any) {
      console.error("=== RoomContext.saveMap ERROR ===");
      console.error("[RoomContext] Server URL = ", SERVER_URL);
      console.error("[RoomContext] Error saving map:", error?.message || error);
      if (error.response) {
        console.error("[RoomContext] Response error:", error.response.data);
        console.error("[RoomContext] Response status:", error.response.status);
      }
      if (error.request) {
        console.error(
          "[RoomContext] Request was made but no response:",
          error.request,
        );
      }
      // Re-throw the error so the button handler can catch it
      throw error;
    }
  };

  const addRoom = async (
    name: string,
    maxCapacity: number,
    cells: number[],
    animalTypeId: number | null = null,
  ) => {
    const newRoom: Room = {
      id: 0,
      name,
      maxCapacity,
      cells: cells,
      animalTypeId: animalTypeId ? animalTypeId : null,
    };
    const updated = [...rooms, newRoom];
    await saveRooms(updated);
  };

  const removeRoom = async (roomId: number) => {
    const updated = rooms.filter((r) => r.id !== roomId);
    console.log(
      "[RoomContext] Removing room:",
      roomId,
      "Updated rooms:",
      updated,
    );
    //remove from DB
    try {
      const response = await axios.post(SERVER_URL + "/api/removeRoom", {
        roomId,
      });
      console.log("[RoomContext] Removed from DB:", response.data);
    } catch (error: any) {
      console.error(
        "[RoomContext] Error removing room:",
        error?.message || error,
      );
      if (error.response) {
        console.error(
          "[RoomContext] Remove room response:",
          error.response.data,
        );
        console.error(
          "[RoomContext] Remove room status:",
          error.response.status,
        );
      }
    }
    await saveRooms(updated);
  };

  const updateRoomCapacity = async (roomId: number, maxCapacity: number) => {
    const updated = rooms.map((r) =>
      r.id === roomId ? { ...r, maxCapacity } : r,
    );
    await saveRooms(updated);
  };

  const getRooms = () => {
    return rooms;
  };

  const getRoomById = (roomId: number) => {
    return rooms.find((room) => room.id === roomId);
  };

  const updateRoomOccupancy = (roomId: number, currentOccupancy: number) => {
    console.log(
      `[RoomContext] Updating room ${roomId} occupancy to ${currentOccupancy}`,
    );
    console.log(
      `[RoomContext] Current rooms before update:`,
      rooms.map((r) => ({
        id: r.id,
        name: r.name,
        occupancy: r.currentOccupancy,
      })),
    );
    const updated = rooms.map((r) =>
      r.id === roomId ? { ...r, currentOccupancy } : r,
    );
    console.log(
      `[RoomContext] Updated rooms:`,
      updated.map((r) => ({
        id: r.id,
        name: r.name,
        occupancy: r.currentOccupancy,
      })),
    );
    setRooms(updated);
    console.log(`[RoomContext] Room state updated`);
  };

  return (
    <RoomContext.Provider
      value={{
        rooms,
        mapDetails,
        addRoom,
        removeRoom,
        updateRoomCapacity,
        getRooms,
        getRoomById,
        saveMap,
        loadRooms,
        updateRoomOccupancy,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}

export function useRooms() {
  const context = useContext(RoomContext);
  if (context === undefined) {
    throw new Error("useRooms must be used within a RoomProvider");
  }
  return context;
}

export default RoomProvider;
