import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Domain = "hospital" | "zoo" | "university";

interface DomainContextType {
  domain: Domain;
  setDomain: (domain: Domain) => void;
  theme: {
    primary: string;
    light: string;
  };
  isLoaded: boolean;
}

export const DOMAIN_THEME = {
  hospital: {
    primary: "#2563eb",
    light: "#dbeafe",
  },
  zoo: {
    primary: "#16a34a",
    light: "#dcfce7",
  },
  university: {
    primary: "#dc2626",
    light: "#fee2e2",
  },
};

const DomainContext = createContext<DomainContextType | undefined>(undefined);

export const DomainProvider = ({ children }: { children: React.ReactNode }) => {
  const [domain, setDomainState] = useState<Domain>("hospital");
  const [isLoaded, setIsLoaded] = useState(false);

  // Load saved domain on mount
  useEffect(() => {
    const loadDomain = async () => {
      try {
        const saved = await AsyncStorage.getItem("lastDomain");
        if (saved) {
          setDomainState(saved as Domain);
        }
      } catch (err) {
        console.error("Failed to load domain", err);
      } finally {
        setIsLoaded(true);
      }
    };

    loadDomain();
  }, []);

  // Wrap setter to persist automatically
  const setDomain = async (newDomain: Domain) => {
    setDomainState(newDomain);
    await AsyncStorage.setItem("lastDomain", newDomain);
  };

  const theme = DOMAIN_THEME[domain];

  if (!isLoaded) return null; // prevent flashing wrong theme

  return (
    <DomainContext.Provider value={{ domain, setDomain, theme, isLoaded }}>
      {children}
    </DomainContext.Provider>
  );
};

export const useDomain = () => {
  const context = useContext(DomainContext);
  if (!context) {
    throw new Error("useDomain must be used inside DomainProvider");
  }
  return context;
};
