import axios from "axios";
import React, { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import { useBranch } from "@/contexts/BranchContext";

interface StaffWorkingHours {
  staffID: number;
  staffName: string;
  totalHours: number;
  lowCount: number;
  mediumCount: number;
  highCount: number;
  inProgress?: boolean;
}

interface WorkingHoursContextType {
  todayWorkingHours: StaffWorkingHours[];
  isLoading: boolean;
  error: string | null;
  refreshWorkingHours: () => Promise<void>;
}

const WorkingHoursContext = createContext<WorkingHoursContextType | undefined>(
  undefined
);

export function WorkingHoursProvider({ children }: { children: ReactNode }) {
  const [todayWorkingHours, setTodayWorkingHours] = useState<
    StaffWorkingHours[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { activeBranch } = useBranch();

  const SERVER_URL = "http://172.20.10.2:3000"
/*     Platform.OS === "android"
      ? "http://10.0.2.2:3000"
      : "http://localhost:3000"; */

  const refreshWorkingHours = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await axios.get(
        `${SERVER_URL}/api/working-hours/today`
      );

      setTodayWorkingHours(response.data || []);
    } catch (err: any) {
      console.error("Error fetching today's working hours:", err);
      setError(err.message || "Failed to fetch working hours");
      setTodayWorkingHours([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshWorkingHours();
  }, [activeBranch]);

  return (
    <WorkingHoursContext.Provider
      value={{
        todayWorkingHours,
        isLoading,
        error,
        refreshWorkingHours,
      }}
    >
      {children}
    </WorkingHoursContext.Provider>
  );
}

export function useWorkingHours() {
  const context = useContext(WorkingHoursContext);
  if (context === undefined) {
    throw new Error(
      "useWorkingHours must be used within a WorkingHoursProvider"
    );
  }
  return context;
}
