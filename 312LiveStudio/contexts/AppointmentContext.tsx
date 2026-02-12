import axios from "axios";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { useBranch } from "./BranchContext";
import { Platform } from "react-native";

/* const SERVER_URL =
  Platform.OS === "android"
    ? "http://10.0.2.2:3000"
    : Platform.OS === "ios" || Platform.OS === "web"
      ? "http://localhost:3000"
      : "http://172.20.10.2:3000";
 */
const SERVER_IP = "172.20.10.2:3000"; // work for DEMO
const SERVER_URL = `http://${SERVER_IP}`;
console.log(
  "[AppointmentContext] SERVER_URL:",
  SERVER_URL,
  "Platform.OS:",
  Platform.OS,
);

export interface Appointment {
  id: string;
  name: string;
  date: string;
  duration: string;
  staffId: string;
  staffName?: string;
  roomId: string;
  difficulty: number;
  visitorId?: string;
  visitorName?: string;
  startTime?: string;
  endTime?: string;
}

interface AppointmentContextType {
  appointments: Appointment[];
  addAppointment: (
    visitorIdOrName: string,
    staffIdOrName: string,
    title: string,
    durationMinutes: string,
    difficultyLabel: string,
    startTime: string,
    endTime: string,
  ) => Promise<void>;
  removeAppointment: (appointmentId: string) => Promise<void>;
  
  getAppointmentById: (appointmentId: string) => Appointment | undefined;
}

const AppointmentContext = createContext<AppointmentContextType | undefined>(undefined);

export function AppointmentProvider({ children }: { children: ReactNode }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const { activeBranch } = useBranch();
  useEffect(() => {
    loadAppointments();
  }, [activeBranch]);
  const getAppointmentById = (appointmentId: string) => {
    return appointments.find((appointment) => appointment.id === appointmentId);
  };

  const addAppointment = async (
    visitorIdOrName: string,
    staffIdOrName: string,
    title: string,
    durationMinutes: string,
    difficultyLabel: string,
    startTime: string,
    endTime: string,
  ) => {
    try {
      const payload = {
        visitorIdOrName,
        staffIdOrName,
        title,
        durationMinutes,
        difficulty: difficultyLabel,
        startTime,
        endTime,
      };
      console.log("[AppointmentContext] addAppointment payload:", payload);
      const response = await axios.post(
        `${SERVER_URL}/api/appointments`,
        payload,
      );
      console.log("[AppointmentContext] addAppointment response:", response.data);
      await loadAppointments();
    } catch (error: any) {
      console.error("[AppointmentContext] Failed to add appointment:", error?.message || error);
      if (error?.response) {
        console.error("[AppointmentContext] Response error:", error.response.data);
        console.error("[AppointmentContext] Response status:", error.response.status);
      }
      throw error;
    }
  };

  const removeAppointment = async (appointmentId: string) => {
    try {
      console.log("[AppointmentContext] removeAppointment:", appointmentId);
      const response = await axios.delete(
        `${SERVER_URL}/api/appointments/${appointmentId}`,
      );
      console.log("[AppointmentContext] removeAppointment response:", response.data);
      await loadAppointments();
    } catch (error: any) {
      console.error("[AppointmentContext] Failed to remove appointment:", error?.message || error);
      if (error?.response) {
        console.error("[AppointmentContext] Response error:", error.response.data);
        console.error("[AppointmentContext] Response status:", error.response.status);
      }
      throw error;
    }
  };

  const loadAppointments = async () => {
    try {
      console.log("[AppointmentContext] loadAppointments from:", `${SERVER_URL}/api/appointments`);
      const response = await axios.get(`${SERVER_URL}/api/appointments`);
      const list = Array.isArray(response.data) ? response.data : [];
      console.log("[AppointmentContext] Loaded appointments from server:", list);
      setAppointments(
        list.map((item) => ({
          id: String(item.appointmentID ?? item.id),
          name: item.appointmentType ?? item.title ?? "Untitled",
          date: item.appointmentDate ?? "",
          duration: String(item.duration ?? ""),
          staffId: String(item.staffID ?? item.staffId ?? ""),
          staffName: item.staffName ?? item.staff ?? undefined,
          roomId: String(item.roomID ?? item.roomId ?? ""),
          difficulty: item.appointmentType ?? item.difficulty ?? "Low",
          visitorId: item.visitorID ? String(item.visitorID) : undefined,
          visitorName: item.visitorName ?? item.visitor ?? undefined,
          startTime: item.startTime ?? undefined,
          endTime: item.endTime ?? undefined,
        })),
      );
      console.log("[AppointmentContext] Mapped appointments:", list.length, "items");
    } catch (error: any) {
      console.error("[AppointmentContext] Failed to load appointments:", error?.message || error);
      if (error?.response) {
        console.error("[AppointmentContext] Response error:", error.response.data);
        console.error("[AppointmentContext] Response status:", error.response.status);
      }
      setAppointments([]);
    }
  };

  return (
    <AppointmentContext.Provider
      value={{
        appointments,
        addAppointment,
        removeAppointment,
        getAppointmentById,
      }}
    >
      {children}
    </AppointmentContext.Provider>
  );
}

export function useAppointments() {
    const context = useContext(AppointmentContext);
    if (context === undefined) {
        throw new Error("useAppointments must be used within an AppointmentProvider");
    }
    return context;
}

export default AppointmentProvider;