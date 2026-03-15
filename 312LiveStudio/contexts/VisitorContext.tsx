import { useBranch } from "@/contexts/BranchContext";
import { Visitor, VisitorLog } from "@/types/user";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import {SERVER_URL} from '@/data/config';
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { Platform } from "react-native";

interface VisitorContextType {
  activeVisitors: Visitor[];
  visitorLogs: VisitorLog[];
  checkIn: (
    name: string,
    phoneNumber: string,
    roomId: number,
    appointmentId?: string,
    zooKeeperStaffId?: number,
  ) => Promise<void>;
  //checkIn: (name: string, phoneNumber: string, roomId: string) => Promise<void>;
  checkOut: (visitorId: number) => Promise<void>;
  getActiveVisitors: () => Visitor[];
  getVisitorLogs: () => VisitorLog[];
  getVisitorsByRoom: (roomId: number) => Visitor[];
  loadData: () => Promise<void>;
  clearLogs: ()=> Promise<void>;
}

const VisitorContext = createContext<VisitorContextType | undefined>(undefined);

const ACTIVE_VISITORS_KEY_PREFIX = "@active_visitors";
const VISITOR_LOGS_KEY_PREFIX = "@visitor_logs";

export function VisitorProvider({ children }: { children: ReactNode }) {
  const [activeVisitors, setActiveVisitors] = useState<Visitor[]>([]);
  const [visitorLogs, setVisitorLogs] = useState<VisitorLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { activeBranch } = useBranch();


  useEffect(() => {
    loadData();
  }, [activeBranch]);

  const getActiveVisitorsKey = () =>
    `${ACTIVE_VISITORS_KEY_PREFIX}_${activeBranch}`;
  const getVisitorLogsKey = () => `${VISITOR_LOGS_KEY_PREFIX}_${activeBranch}`;
  



  const loadData = async () => {
    try {
      // Fetch from backend database
      const [activeResponse, logsResponse] = await Promise.all([
        axios
          .get(`${SERVER_URL}/api/visitors/active`)
          .catch(() => ({ data: [] })),
        axios
          .get(`${SERVER_URL}/api/visitors/logs`)
          .catch(() => ({ data: [] })),
      ]);

/*       const activeData = activeResponse.data.map((v: any) => ({
        id: v.visitorID || v.id,
        name: v.name ,
        phoneNumber: v.phoneNumber || "No Number Provided",
        roomId: Number(v.currentRoomID) || Number(v.roomId) || 0,
        appointmentId: v.appointmentId || v.appointmentID || undefined,
        checkInTime: v.checkInTime ? new Date(v.checkInTime) : "N/A",
      })); */
      // TESTING
        const activeData = activeResponse.data.map((v: any) => ({
        id: v.visitorID || v.id,
        visitorName: v.visitorName || v.name || "N/A" ,
        phoneNumber: v.phoneNumber || "No Number Provided",
        roomId: Number(v.currentRoomID) || Number(v.roomId) || 0,
        appointmentId: v.appointmentId || v.appointmentID || undefined,
        checkInTime: v.checkInTime ? new Date(v.checkInTime) : "N/A",
      }));

      const logsData = logsResponse.data.map((log: any) => ({
        id: log.logID || log.id, // remove toString
        visitorId: log.visitorID ?? log.visitorId ?? undefined,
        visitorName: log.visitorName,
        phoneNumber: log.phoneNumber || "No Number Provided",
        roomId: Number(log.roomID) || Number(log.roomId) || 0,
        appointmentId: log.appointmentId || log.appointmentID || undefined,
        checkInTime: new Date(log.checkInTime),
        checkOutTime: log.checkOutTime ? new Date(log.checkOutTime) : null,
        duration: log.duration || 0,
      }));
      
      // Filter logs to only show visitors who haven't checked out yet
      const activeLogsData = logsData.filter((log: any) => log.checkOutTime === null);
      
      setVisitorLogs(logsData);
      setActiveVisitors(activeData);  // Use visitor data from /api/visitors/active
    } catch (error) {
      console.error("Error loading visitor data:", error);
      //setActiveVisitors([]); Dont need to clear on error.
      //setVisitorLogs([]);
    } finally {
      setIsLoading(false);
    }
  };

  const saveActiveVisitors = async (visitors: Visitor[]) => {
    try {
      await AsyncStorage.setItem(
        getActiveVisitorsKey(),
        JSON.stringify(visitors),
      );
    } catch (error) {
      console.error("Error saving active visitors:", error);
    }
  };

  const saveVisitorLogs = async (logs: VisitorLog[]) => {
    try {
      await AsyncStorage.setItem(getVisitorLogsKey(), JSON.stringify(logs));
    } catch (error) {
      console.error("Error saving visitor logs:", error);
    }
  };

  const checkIn = async (
    name: string,
    phoneNumber: string,
    roomId: number,
    appointmentId?: string,
    zooKeeperStaffId?: number,
  ) => {
    console.log("[CHECKIN] CALLED on visitor context with vals: ",name,"Number:",phoneNumber,"roomID:",roomId,"zooKeeperStaffId:",zooKeeperStaffId);
    const externalId = `visitor-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    console.log('Checking in visitor:', {
      externalId,
      name,
      phoneNumber,
      roomId,
      appointmentId,
      zooKeeperStaffId,
    });
    try {
      console.log("Sending check-in to server - num = ",phoneNumber);
      await axios.post(`${SERVER_URL}/api/visitors/check-in`, {
        id: externalId,
        name,
        phoneNumber,
        roomId,
        appointmentId,
        zooKeeperStaffId,
      });
      // Refresh data from backend
      await loadData();
    } catch (err) {
      console.error("Backend check-in failed:", err);
      throw err;
    }
  };
const clearLogs = async () => {
  try {
    console.log("Clearing logs from server");
    await axios.post(`${SERVER_URL}/api/visitors/clear-logs`);
    saveActiveVisitors([]);
    saveVisitorLogs([]);
  } catch (error) {
    console.error("Error clearing logs: ",error);
  }
}
  const checkOut = async (visitorId: number) => {
    const visitor = activeVisitors.find((v) => v.id === visitorId);
    console.log("Active Visitors: ",activeVisitors);
    console.log("Visitor:",visitor);
    if (!visitor) return;
    const payload = {
      logId: visitor.id,
      visitorId: visitorId,
      name: visitor.visitorName,
    };
    const activeLog = visitorLogs.find(
      (log) => log.visitorId === visitor.id && log.checkOutTime === null
    );

    if (!activeLog) {
      console.error("No active log found for visitor");
      return;
    }
    console.log("Checkout payload:", payload);
    try {
      await axios.post(`${SERVER_URL}/api/visitors/check-out`, {
        //logId: visitor.id,
        logId:activeLog.id,
        visitorId: visitor.id,
        name: visitor.visitorName,
      });
      console.log("[VIS Context] Checked Out - Post Completed");
      // Refresh data from backend
      await loadData();
    } catch (err) {
      console.error("Backend check-out failed:", err);
      throw err;
    }
  };

  const getActiveVisitors = () => {
    return visitorLogs.filter(
      (log) => log.checkOutTime === null
    );
  };

  const getVisitorLogs = () => {
    return [...visitorLogs].sort(
      (a, b) => b.checkInTime.getTime() - a.checkInTime.getTime(),
    );
  };

  const getVisitorsByRoom = (roomId: number) => {
    // switch from activeVisitors to visitor logs
    const active = getActiveVisitors();
    return active.filter((v) => v.roomId === roomId);
  };

  return (
    <VisitorContext.Provider
      value={{
        activeVisitors,
        visitorLogs,
        clearLogs,
        checkIn,
        checkOut,
        getActiveVisitors,
        getVisitorLogs,
        getVisitorsByRoom,
        loadData,
      }}
    >
      {children}
    </VisitorContext.Provider>
  );
}

export function useVisitors() {
  const context = useContext(VisitorContext);
  if (context === undefined) {
    throw new Error("useVisitors must be used within a VisitorProvider");
  }
  return context;
}