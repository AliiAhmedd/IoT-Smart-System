import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface BranchContextType {
  branches: string[];
  activeBranch: string;
  isLoading: boolean;
  addBranch: (name: string) => Promise<{ success: boolean; error?: string }>;
  setActiveBranch: (name: string) => Promise<void>;
}
const SERVER_IP = "172.20.10.2:3000"; // work for DEMO
const SERVER_URL = `http://${SERVER_IP}`;
const BranchContext = createContext<BranchContextType | undefined>(undefined);

const BRANCHES_KEY = '@branches';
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
      console.log("Loading branches from storage");
      const savedBranches = await AsyncStorage.getItem(BRANCHES_KEY);
      const savedActive = await AsyncStorage.getItem(ACTIVE_BRANCH_KEY);

      const parsedBranches: string[] = savedBranches ? JSON.parse(savedBranches) : [DEFAULT_BRANCH];
      const uniqueBranches = Array.from(new Set(parsedBranches.map((b) => b.trim()).filter(Boolean)));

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

  const persistBranches = async (nextBranches: string[], nextActive?: string) => {
    await AsyncStorage.setItem(BRANCHES_KEY, JSON.stringify(nextBranches));
    if (nextActive) {
      await AsyncStorage.setItem(ACTIVE_BRANCH_KEY, nextActive);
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

    const nextBranches = [...branches, trimmed];
    setBranches(nextBranches);
    await persistBranches(nextBranches);
    return { success: true };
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
