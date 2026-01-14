import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Room {
  id: string;
  name: string;
  maxCapacity: number;
}

interface RoomContextType {
  rooms: Room[];
  addRoom: (name: string, maxCapacity: number) => Promise<void>;
  removeRoom: (roomId: string) => Promise<void>;
  updateRoomCapacity: (roomId: string, maxCapacity: number) => Promise<void>;
  getRooms: () => Room[];
  getRoomById: (roomId: string) => Room | undefined;
}

const RoomContext = createContext<RoomContextType | undefined>(undefined);

const ROOMS_KEY = '@rooms';

// Initialize with 6 default rooms
const DEFAULT_ROOMS: Room[] = Array.from({ length: 6 }, (_, i) => ({
  id: `room-${i + 1}`,
  name: `Room ${i + 1}`,
  maxCapacity: 2, // Default capacity
}));

export function RoomProvider({ children }: { children: ReactNode }) {
  const [rooms, setRooms] = useState<Room[]>(DEFAULT_ROOMS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadRooms();
  }, []);

  const loadRooms = async () => {
    try {
      const savedRooms = await AsyncStorage.getItem(ROOMS_KEY);
      if (savedRooms) {
        setRooms(JSON.parse(savedRooms));
      } else {
        // First time - save default rooms
        await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(DEFAULT_ROOMS));
      }
    } catch (error) {
      console.error('Error loading rooms:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveRooms = async (updatedRooms: Room[]) => {
    try {
      await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(updatedRooms));
      setRooms(updatedRooms);
    } catch (error) {
      console.error('Error saving rooms:', error);
    }
  };

  const addRoom = async (name: string, maxCapacity: number) => {
    const newRoom: Room = {
      id: `room-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name,
      maxCapacity,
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
