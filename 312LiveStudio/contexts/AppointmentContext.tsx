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

const SERVER_URL = "http://172.20.10.2:3000"
/* const SERVER_URL =
  Platform.OS === "android"
    ? "http://10.0.2.2:3000"
    : Platform.OS === "ios" || Platform.OS === "web"
      ? "http://localhost:3000"
      : "http://172.20.10.2:3000"; */

console.log("AppointmentContext SERVER_URL:", SERVER_URL, "Platform.OS:", Platform.OS);

export interface Appointment {
  id: string;
  name: string;
  date: string;
  duration: string;
  staffId: string;
  roomId: string;
  difficulty: number;
  visitorId?: string;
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
      await axios.post(`${SERVER_URL}/api/appointments`, {
        visitorIdOrName,
        staffIdOrName,
        title,
        durationMinutes,
        difficulty: difficultyLabel,
        startTime,
        endTime,
      });
      await loadAppointments();
    } catch (error) {
      console.error("Failed to add appointment:", error);
      throw error;
    }
  };

  const removeAppointment = async (appointmentId: string) => {
    try {
      await axios.delete(`${SERVER_URL}/api/appointments/${appointmentId}`);
      await loadAppointments();
    } catch (error) {
      console.error("Failed to remove appointment:", error);
      throw error;
    }
  };

  const loadAppointments = async () => {
    try {
      const response = await axios.get(`${SERVER_URL}/api/appointments`);
      const list = Array.isArray(response.data) ? response.data : [];
      console.log("Loaded appointments from server:", list);
      setAppointments(
        list.map((item) => ({
          id: String(item.appointmentID ?? item.id),
          name: item.appointmentType ?? item.title ?? "Untitled",
          date: item.appointmentDate ?? "",
          duration: String(item.duration ?? ""),
          staffId: String(item.staffID ?? item.staffId ?? ""),
          roomId: String(item.roomID ?? item.roomId ?? ""),
          difficulty: item.appointmentType ?? item.difficulty ?? "Low",
          visitorId: item.visitorID ? String(item.visitorID) : undefined,
          startTime: item.startTime ?? undefined,
          endTime: item.endTime ?? undefined,
        })),
      );
      console.log("Mapped appointments:", list.length, "items");
    } catch (error) {
      console.error("Failed to load appointments:", error);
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