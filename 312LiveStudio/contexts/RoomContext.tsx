import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import React, { createContext, ReactNode, useContext, useState } from 'react';

const SERVER_URL = "http://127.0.0.1:3000";
    
export interface Room {
  id: string;
  name: string;
  maxCapacity: number;
  cells:number[];
}
  type MapLayout ={
    rows:number;
    columns:number;
    rooms:Room[]; // arr of rooms
  }
interface RoomContextType {
  rooms: Room[];
  addRoom: (name: string, maxCapacity: number, cells: number[]) => Promise<void>;
  removeRoom: (roomId: string) => Promise<void>;
  updateRoomCapacity: (roomId: string, maxCapacity: number) => Promise<void>;
  getRooms: () => Room[];
  loadRooms: (mapID:number)=> Promise<void>;
  saveMap: (layout:MapLayout)=> Promise<void>;
  getRoomById: (roomId: string) => Room | undefined;
}

const RoomContext = createContext<RoomContextType | undefined>(undefined);

const ROOMS_KEY = '@rooms';

// Initialize with 6 default rooms
/* const DEFAULT_ROOMS: Room[] = Array.from({ length: 6 }, (_, i) => ({
  id: `room-${i + 1}`,
  name: `Room ${i + 1}`,
  maxCapacity: 2, // Default capacity
  cells: [],
})); */

export function RoomProvider({ children }: { children: ReactNode }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [mapDetails, setMapDetails] = useState<{rows:number, columns:number}>({rows:0, columns:0});
  const [isLoading, setIsLoading] = useState(true);

/*   useEffect(() => {
    loadRooms(0);
  }, []); */

  const loadRooms = async (mapID:number) => {
    try {
      axios.post(SERVER_URL+'/api/loadMapLayout',
        {mapID: mapID})
        .then((response)=>{
          setRooms(response.data.wards);
          setMapDetails({rows: response.data.rows, columns: response.data.columns});
        })
        .catch((error)=>{
          console.error("Error loading map layout:", error);
        });
/*       const savedRooms = await AsyncStorage.getItem(ROOMS_KEY);
      if (savedRooms) {
        setRooms(JSON.parse(savedRooms));
      } else {
        // First time - save default rooms
        await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(DEFAULT_ROOMS));
      } */
    } catch (error) {
      console.error('Error loading rooms:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveRooms = async (updatedRooms: Room[]) => {
    // add all rooms to DB
    try {
      await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(updatedRooms));
      setRooms(updatedRooms);

    } catch (error) {
      console.error('Error saving rooms:', error);
    }
  };
  const saveMap = async (layout : MapLayout) => {
    try{
        await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(layout.rooms));
      setRooms(layout.rooms);
        axios.post(SERVER_URL+'/api/saveMapLayout',{
        rows: layout.rows,
        columns: layout.columns,
        mapName: "Default Map",
        rooms: layout.rooms
      })
    }
    catch(error){
      console.error('Error saving map',error);
    }
  }
  const addRoom = async (name: string, maxCapacity: number, cells: number[]) => {
    const newRoom: Room = {
      id: `room-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name,
      maxCapacity,
      cells:cells,
    };
    const updated = [...rooms, newRoom];
    await saveRooms(updated);
  };

  const removeRoom = async (roomId: string) => {
    const updated = rooms.filter((r) => r.id !== roomId);
    await saveRooms(updated);
  };

  const updateRoomCapacity = async (roomId: string, maxCapacity: number) => {
    const updated = rooms.map((r) => (r.id === roomId ? { ...r, maxCapacity } : r));
    await saveRooms(updated);
  };

  const getRooms = () => {
    return rooms;
  };

  const getRoomById = (roomId: string) => {
    return rooms.find((r) => r.id === roomId || r.name === roomId);
  };

  return (
    <RoomContext.Provider
      value={{
        rooms,
        addRoom,
        removeRoom,
        updateRoomCapacity,
        getRooms,
        getRoomById,
        saveMap,
        loadRooms,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}

export function useRooms() {
  const context = useContext(RoomContext);
  if (context === undefined) {
    throw new Error('useRooms must be used within a RoomProvider');
  }
  return context;
}
