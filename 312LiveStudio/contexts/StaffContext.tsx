import React, { createContext, useContext, useMemo, useState } from "react";
import axios from "axios";
import { SERVER_URL } from "@/data/config";

type Staff = {
  staffID: number;
  name: string;
  email: string | null;
  staffType: string;
  currentRoomID: number | null;
};
type StaffType = "monitor" | "admin" | "reception";
type CreateStaffInput = {
  name: string;
  email?: string;
  staffType: string;
};

type StaffContextValue = {
  staff: Staff[];
  loadStaff: () => Promise<void>;
  createStaff: (input: CreateStaffInput) => Promise<Staff>;
  removeStaff: (staffID: number) => Promise<void>;
  assignRole: (staffID: number, staffType: StaffType) => Promise<void>;
  assignBranch: (staffID: number, branchID: number) => Promise<void>;
  checkEmailExists: (email: string) => boolean;
};

const StaffContext = createContext<StaffContextValue | null>(null);

export function StaffProvider({ children }: { children: React.ReactNode }) {
  const [staff, setStaff] = useState<Staff[]>([]);

  const getStaffName = (staffID: number) => {
    const staffMember = staff.find((s) => s.staffID === staffID);
    return staffMember ? staffMember.name : "";
  };

  const loadStaff = async () => {
    const res = await axios.get(`${SERVER_URL}/api/loadStaff`);
    console.log("Staff loaded from server: ", res.data.staff);
    setStaff(res.data.staff ?? []);
    console.log("Loaded staff from server: ", res.data.staff);
  };
  const assignBranch = async (staffID: number, branchID: number) => {
    try {
      console.log("not implemented yet.");
      //await axios.patch(`${SERVER_URL}/api/staff/${staffID}/branch`, { branchID });
    } catch (e) {
      throw e;
    }
  };
  const createStaff = async (input: CreateStaffInput) => {
    try {
      const res = await axios.post(`${SERVER_URL}/api/addStaff`, {
        email: input.email?.trim() ?? null,
        name: input.name.trim(),
        staffType: input.staffType,
        currentRoomID: null,
      });
      console.log("Added staff on server. Received ID: ", res.data.staffID);
      const staffID = res.data.staffID; // gets ID from server.
      const newStaff: Staff = {
        // creates new object
        staffID: staffID, // Temporary ID until server returns real one
        name: input.name.trim(),
        email: input.email?.trim() ?? null,
        staffType: input.staffType,
        currentRoomID: null,
      };
      setStaff((prev) => [...prev, newStaff]); // updates staff
      console.log("Created staff (Context): ", newStaff);
      return newStaff.staffID;
    } catch (error) {
      console.error("Failed to add staff on server: ", error);
      throw error;
      //return staffID;
    }
  };

  const checkEmailExists = (email: string): boolean => {
    return staff.some((s) => s.email?.toLowerCase() === email.toLowerCase());
  };
  const assignRole = async (staffID: number, staffType: StaffType) => {
    const prev = staff;

    // optimistic update
    setStaff((cur) =>
      cur.map((m) => (m.staffID === staffID ? { ...m, staffType } : m)),
    );

    try {
      await axios.patch(`${SERVER_URL}/api/staff/${staffID}/type`, {
        staffType,
      });
    } catch (e) {
      setStaff(prev); // rollback
      console.log("Error on asign Role to Staff ID: ",staffID);
      //throw e;
    }
  };
  const removeStaff = async (staffID: number) => {
    setStaff((prev) => prev.filter((s) => s.staffID !== staffID));

    try {
      const res = await axios.post(`${SERVER_URL}/api/removeStaffById`, {
        staffID: staffID,
      });
      console.log("Removed staff on server: ", staffID);
    } catch (e) {
      // rollback if delete fails
      await loadStaff();
      throw e;
    }
  };

  const value = useMemo(
    () => ({
      staff,
      loadStaff,
      createStaff,
      removeStaff,
      assignRole,
      checkEmailExists,
      assignBranch,
      getStaffName,
    }),
    [staff],
  );

  return (
    <StaffContext.Provider value={value}>{children}</StaffContext.Provider>
  );
}

export function useStaff() {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error("useStaff must be used within StaffProvider");
  return ctx;
}
