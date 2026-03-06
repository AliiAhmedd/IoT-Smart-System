import React, { createContext, useContext, useState } from "react";

export type Domain = "hospital" | "zoo" | "university";

interface DomainContextType {
  domain: Domain;
  setDomain: (domain: Domain) => void;
  theme: {
    primary: string;
    light: string;
  };
}
export const DOMAIN_THEME = {
  hospital: {
    primary: "#2563eb", // blue
    light: "#dbeafe",
  },
  zoo: {
    primary: "#16a34a", // green
    light: "#dcfce7",
  },
  university: {
    primary: "#dc2626", // red
    light: "#fee2e2",
  },
};
const DomainContext = createContext<DomainContextType | undefined>(undefined);

export const DomainProvider = ({ children }: { children: React.ReactNode }) => {
  const [domain, setDomain] = useState<Domain>("hospital");

  const theme = DOMAIN_THEME[domain];

  return (
    <DomainContext.Provider value={{ domain, setDomain, theme }}>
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
