export type UserRole = 'admin' | 'reception' | 'staff_reception' | 'monitor';

export interface User {
  id: number;
  email: string;
  password: string;
  role: UserRole;
  name?: string;
}

export interface Visitor {
  id: number;
  visitorName: string;
  phoneNumber: string;
  roomId: number;
  appointmentId?: string;
  checkInTime: Date;
  checkOutTime?: Date;
  visitorId?: number;
}

export interface VisitorLog {
  id: number;
  visitorId?: number;
  visitorName: string;
  phoneNumber: string;
  roomId: string;
  appointmentId?: string;
  checkInTime: Date;
  checkOutTime: Date | null;
  duration?: number; // in minutes
}
