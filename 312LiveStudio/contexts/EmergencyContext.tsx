import React, { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import {SERVER_URL} from '@/data/config';
export type EmergencyCategory = 'core' | 'medical' | 'security';
export type EmergencyScope = 'branch' | 'global';


export interface EmergencyEvent {
  id: string;
  code: string;
  meaning: string;
  description: string;
  action?: string;
  category: EmergencyCategory;
  scope: EmergencyScope;
  branchName?: string;
  roomId?: string;
  timestamp: number;
}

interface EmergencyContextType {
  events: EmergencyEvent[];
  addEvent: (event: Omit<EmergencyEvent, 'id' | 'timestamp'>) => void;
  getBranchEvents: (branchName: string) => EmergencyEvent[];
  getGlobalEvents: () => EmergencyEvent[];
}

const EmergencyContext = createContext<EmergencyContextType | undefined>(undefined);

export const CORE_CODES = [
  {
    code: 'Code Blue',
    meaning: 'Medical Emergency',
    description: 'Cardiac or respiratory arrest',
    action: 'Call the emergency response team immediately. Start CPR and use AED if available.',
  },
  {
    code: 'Code Red',
    meaning: 'Fire',
    description: 'Fire or smoke detected',
    action: 'Evacuate to the nearest exit. Activate fire alarms and call fire services.',
  },
  {
    code: 'Code Green',
    meaning: 'Evacuation',
    description: 'Partial or full evacuation',
    action: 'Begin a controlled evacuation to the nearest safe exit. Assist patients and visitors.',
  },
  {
    code: 'Code Black',
    meaning: 'Bomb Threat',
    description: 'Bomb threat or suspicious package',
    action: 'Evacuate to a safe area away from the threat and call the bomb squad.',
  },
  {
    code: 'Code Yellow',
    meaning: 'Disaster / Mass Casualty',
    description: 'External or internal disaster',
    action: 'Activate the disaster plan. Triage patients and call for additional support.',
  },
  {
    code: 'Code Orange',
    meaning: 'Hazardous Materials',
    description: 'Chemical spill or exposure',
    action: 'Isolate the area, use PPE, and contact the hazardous materials team.',
  },
  {
    code: 'Code Pink',
    meaning: 'Infant Abduction',
    description: 'Missing or abducted infant',
    action: 'Secure exits, alert security, and initiate a facility-wide search.',
  },
  {
    code: 'Code Purple',
    meaning: 'Child Abduction',
    description: 'Missing or abducted child',
    action: 'Secure exits, alert security, and initiate a facility-wide search.',
  },
  {
    code: 'Code Gray / Grey',
    meaning: 'Combative Person',
    description: 'Aggressive or violent individual',
    action: 'Call security, keep a safe distance, and de-escalate if possible.',
  },
  {
    code: 'Code White',
    meaning: 'Violence / Threat',
    description: 'Physical threat against staff',
    action: 'Call security or law enforcement and move staff to safety.',
  },
];

export const MEDICAL_CODES = [
  {
    code: 'Code Stroke',
    meaning: 'Stroke Alert',
    description: 'Patient showing stroke symptoms',
    action: 'Activate stroke protocol, notify the stroke team, and prepare imaging.',
  },
  {
    code: 'Code STEMI',
    meaning: 'Heart Attack',
    description: 'Acute myocardial infarction',
    action: 'Activate STEMI protocol, notify cardiology, and prepare for cath lab.',
  },
  {
    code: 'Code Sepsis',
    meaning: 'Sepsis Alert',
    description: 'Suspected sepsis case',
    action: 'Activate sepsis protocol, draw labs, and begin antibiotics per policy.',
  },
  {
    code: 'Code Rapid Response',
    meaning: 'Patient Deterioration',
    description: 'Patient at risk but not in arrest',
    action: 'Call rapid response team and begin immediate assessment.',
  },
  {
    code: 'Code Brown',
    meaning: 'Severe Weather / Utility Failure',
    description: 'Weather emergency or sewage issue',
    action: 'Initiate severe weather or utility failure procedures and secure critical areas.',
  },
];

export const SECURITY_CODES = [
  {
    code: 'Code Silver',
    meaning: 'Weapon / Active Threat',
    description: 'Person with a weapon',
    action: 'Call law enforcement, secure the area, and follow active threat procedures.',
  },
  {
    code: 'Code Gold',
    meaning: 'Hostage Situation',
    description: 'Hostage or terrorism-related event',
    action: 'Call law enforcement, secure the area, and follow hostage response protocol.',
  },
  {
    code: 'Code Amber',
    meaning: 'Missing Patient',
    description: 'Missing adult patient',
    action: 'Activate missing patient protocol and notify security immediately.',
  },
  {
    code: 'Code Clear / Code All Clear',
    meaning: 'Situation Resolved',
    description: 'Emergency is over',
    action: 'Stand down and resume normal operations when cleared.',
  },
  {
    code: 'Code Lockdown',
    meaning: 'Facility Lockdown',
    description: 'Controlled access due to threat',
    action: 'Secure entrances, control access points, and follow lockdown procedures.',
  },
];

export function EmergencyProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<EmergencyEvent[]>([]);

  const addEvent = (event: Omit<EmergencyEvent, 'id' | 'timestamp'>) => {
    const newEvent: EmergencyEvent = {
      ...event,
      id: `emergency-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      timestamp: Date.now(),
    };
    setEvents((prev) => [newEvent, ...prev]);
    fetch(`${SERVER_URL}/api/emergency/alert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: newEvent.code,
        meaning: newEvent.meaning,
        description: newEvent.description,
        action: newEvent.action,
        scope: newEvent.scope,
        branchName: newEvent.branchName,
        roomId: newEvent.roomId,
      }),
    }).catch(() => {});
  };

  const getBranchEvents = (branchName: string) =>
    events.filter((event) => event.scope === 'branch' && event.branchName === branchName);

  const getGlobalEvents = () => events.filter((event) => event.scope === 'global');

  const value = useMemo(
    () => ({
      events,
      addEvent,
      getBranchEvents,
      getGlobalEvents,
    }),
    [events]
  );

  return <EmergencyContext.Provider value={value}>{children}</EmergencyContext.Provider>;
}

export function useEmergency() {
  const context = useContext(EmergencyContext);
  if (context === undefined) {
    throw new Error('useEmergency must be used within an EmergencyProvider');
  }
  return context;
}
