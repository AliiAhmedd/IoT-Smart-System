import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

interface BranchContextType {
  branches: string[];
  activeBranch: string;
  isLoading: boolean;
  addBranch: (name: string) => Promise<{ success: boolean; error?: string }>;
  setActiveBranch: (name: string) => Promise<void>;
}

// const SERVER_URL =
//   Platform.OS === "android"
//     ? "http://10.0.2.2:3000"
//     : Platform.OS === "ios" || Platform.OS === "web"
//       ? "http://localhost:3000"
//       : "http://172.20.10.2:3000";
const SERVER_URL = "http://192.168.42.18:3000"; // machine IP
const BranchContext = createContext<BranchContextType | undefined>(undefined);

const ACTIVE_BRANCH_KEY = '@active_branch';
const DEFAULT_BRANCH = 'Main';

export function BranchProvider({ children }: { children: ReactNode }) {
  const [branches, setBranches] = useState<string[]>([]);
  const [activeBranch, setActiveBranchState] = useState(DEFAULT_BRANCH);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadBranches();
  }, []);

  const loadBranches = async () => {
    try {
      console.log("Loading branches from server");
      const response = await axios.get(`${SERVER_URL}/api/branches`);
      const serverBranches: string[] = Array.isArray(response.data?.branches)
        ? response.data.branches
        : [];

      const savedActive = await AsyncStorage.getItem(ACTIVE_BRANCH_KEY);
      const uniqueBranches = Array.from(
        new Set(serverBranches.map((b) => String(b).trim()).filter(Boolean)),
      );

      if (uniqueBranches.length === 0) {
        uniqueBranches.push(DEFAULT_BRANCH);
      }

      const nextActiveBranch =
        savedActive && uniqueBranches.includes(savedActive) ? savedActive : uniqueBranches[0];
      setBranches(uniqueBranches);
      setActiveBranchState(nextActiveBranch);
    } catch (error) {
      console.error('Error loading branches:', error);
      setBranches([DEFAULT_BRANCH]);
      setActiveBranchState(DEFAULT_BRANCH);
    } finally {
      setIsLoading(false);
    }
  };

  const addBranch = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      return { success: false, error: 'Branch name is required' };
    }
    if (branches.some((b) => b.toLowerCase() === trimmed.toLowerCase())) {
      return { success: false, error: 'Branch already exists' };
    }

    try {
      await axios.post(`${SERVER_URL}/api/branches`, { name: trimmed });
      const nextBranches = [...branches, trimmed];
      setBranches(nextBranches);
      return { success: true };
    } catch (error: any) {
      if (error?.response?.status === 409) {
        return { success: false, error: 'Branch already exists' };
      }
      console.error('Error creating branch:', error);
      return { success: false, error: 'Failed to create branch' };
    }
  };

  const setActiveBranch = async (name: string) => {
    if (!branches.includes(name)) {
      return;
    }
    setActiveBranchState(name);
    await AsyncStorage.setItem(ACTIVE_BRANCH_KEY, name);
  };

  return (
    <BranchContext.Provider
      value={{
        branches,
        activeBranch,
        isLoading,
        addBranch,
        setActiveBranch,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
}

export function useBranch() {
  const context = useContext(BranchContext);
  if (context === undefined) {
    throw new Error('useBranch must be used within a BranchProvider');
  }
  return context;
}

export default BranchProvider;
