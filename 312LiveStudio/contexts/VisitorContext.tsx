import { useBranch } from '@/contexts/BranchContext';
import { Visitor, VisitorLog } from '@/types/user';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface VisitorContextType {
  activeVisitors: Visitor[];
  visitorLogs: VisitorLog[];
  checkIn: (name: string, phoneNumber: string, roomId: string) => Promise<void>;
  checkOut: (visitorId: string) => Promise<void>;
  getActiveVisitors: () => Visitor[];
  getVisitorLogs: () => VisitorLog[];
  getVisitorsByRoom: (roomId: string) => Visitor[];
}

const VisitorContext = createContext<VisitorContextType | undefined>(undefined);

const ACTIVE_VISITORS_KEY_PREFIX = '@active_visitors';
const VISITOR_LOGS_KEY_PREFIX = '@visitor_logs';

export function VisitorProvider({ children }: { children: ReactNode }) {
  const [activeVisitors, setActiveVisitors] = useState<Visitor[]>([]);
  const [visitorLogs, setVisitorLogs] = useState<VisitorLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { activeBranch } = useBranch();

  useEffect(() => {
    loadData();
  }, [activeBranch]);

  const getActiveVisitorsKey = () => `${ACTIVE_VISITORS_KEY_PREFIX}_${activeBranch}`;
  const getVisitorLogsKey = () => `${VISITOR_LOGS_KEY_PREFIX}_${activeBranch}`;

  const loadData = async () => {
    try {
      const savedActive = await AsyncStorage.getItem(getActiveVisitorsKey());
      const savedLogs = await AsyncStorage.getItem(getVisitorLogsKey());

      if (savedActive) {
        const parsed = JSON.parse(savedActive);
        // Convert date strings back to Date objects
        setActiveVisitors(
          parsed.map((v: any) => ({
            ...v,
            checkInTime: new Date(v.checkInTime),
            checkOutTime: v.checkOutTime ? new Date(v.checkOutTime) : undefined,
          }))
        );
      } else {
        setActiveVisitors([]);
      }

      if (savedLogs) {
        const parsed = JSON.parse(savedLogs);
        setVisitorLogs(
          parsed.map((log: any) => ({
            ...log,
            checkInTime: new Date(log.checkInTime),
            checkOutTime: log.checkOutTime ? new Date(log.checkOutTime) : null,
          }))
        );
      } else {
        setVisitorLogs([]);
      }
    } catch (error) {
      console.error('Error loading visitor data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveActiveVisitors = async (visitors: Visitor[]) => {
    try {
      await AsyncStorage.setItem(getActiveVisitorsKey(), JSON.stringify(visitors));
    } catch (error) {
      console.error('Error saving active visitors:', error);
    }
  };

  const saveVisitorLogs = async (logs: VisitorLog[]) => {
    try {
      await AsyncStorage.setItem(getVisitorLogsKey(), JSON.stringify(logs));
    } catch (error) {
      console.error('Error saving visitor logs:', error);
    }
  };

  const checkIn = async (name: string, phoneNumber: string, roomId: string) => {
    const newVisitor: Visitor = {
      id: `visitor-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name,
      phoneNumber,
      roomId,
      checkInTime: new Date(),
    };

    const updated = [...activeVisitors, newVisitor];
    setActiveVisitors(updated);
    await saveActiveVisitors(updated);
  };

  const checkOut = async (visitorId: string) => {
    const visitor = activeVisitors.find((v) => v.id === visitorId);
    if (!visitor) return;

    const checkOutTime = new Date();
    const checkInTime = visitor.checkInTime;
    const duration = Math.floor((checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60));

    // Move to logs
    const log: VisitorLog = {
      id: visitor.id,
      visitorName: visitor.name,
      phoneNumber: visitor.phoneNumber,
      roomId: visitor.roomId,
      checkInTime,
      checkOutTime,
      duration,
    };

    const updatedLogs = [...visitorLogs, log];
    setVisitorLogs(updatedLogs);
    await saveVisitorLogs(updatedLogs);

    // Remove from active
    const updatedActive = activeVisitors.filter((v) => v.id !== visitorId);
    setActiveVisitors(updatedActive);
    await saveActiveVisitors(updatedActive);
  };

  const getActiveVisitors = () => {
    return activeVisitors;
  };

  const getVisitorLogs = () => {
    return [...visitorLogs].sort((a, b) => b.checkInTime.getTime() - a.checkInTime.getTime());
  };

  const getVisitorsByRoom = (roomId: string) => {
    return activeVisitors.filter((v) => v.roomId === roomId);
  };

  return (
    <VisitorContext.Provider
      value={{
        activeVisitors,
        visitorLogs,
        checkIn,
        checkOut,
        getActiveVisitors,
        getVisitorLogs,
        getVisitorsByRoom,
      }}
    >
      {children}
    </VisitorContext.Provider>
  );
}

export function useVisitors() {
  const context = useContext(VisitorContext);
  if (context === undefined) {
    throw new Error('useVisitors must be used within a VisitorProvider');
  }
  return context;
}
