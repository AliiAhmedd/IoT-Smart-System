export type UserRole = 'admin' | 'reception' | 'staff_reception' | 'monitor';

export interface User {
  id: number;
  email: string;
  password: string;
  role: UserRole;
  name?: string;
}

export interface Visitor {
  id: string;
  name: string;
  phoneNumber: string;
  roomId: string;
  appointmentId?: string;
  checkInTime: Date;
  checkOutTime?: Date;
}

export interface VisitorLog {
  id: string;
  visitorName: string;
  phoneNumber: string;
  roomId: string;
  appointmentId?: string;
  checkInTime: Date;
  checkOutTime: Date | null;
  duration?: number; // in minutes
}
