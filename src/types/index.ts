// Types for the Desktop Counter App

export interface Counter {
  counterId: string;
  counterCode: string;
  counterName: string;
  location: string;
}

export interface Patient {
  ticketId: string;
  patientName: string;
  patientPhone: string;
  patientGender?: 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
  patientAge?: number;
  priorityLevel: 'NORMAL' | 'VIP' | 'Rất cao' | 'Thấp';
  queueNumber: string;
  startedAt?: string;
  createdAt?: string;
  isSkipped?: boolean;
  isPregnant?: boolean;
  isDisabled?: boolean;
  isElderly?: boolean;
  isVIP?: boolean;
}

export interface Ticket {
  ticketId: string;
  patientName: string;
  patientPhone: string;
  priorityLevel: 'NORMAL' | 'VIP';
  queueNumber: string;
  counterId: string;
  status: 'READY' | 'SERVING' | 'MISSED' | 'CANCELLED' | 'COMPLETED';
  callCount: number;
  createdAt: string;
  startedAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface CountersResponse {
  counters: Counter[];
}

export interface CurrentPatientResponse {
  success: boolean;
  patient?: Patient;
  hasPatient: boolean;
}

export interface QueueResponse extends Array<Ticket> {}

export interface NextPatientResponse {
  patient: Patient;
  message: string;
}

export interface SkipPatientResponse {
  ok: boolean;
  patient: Patient;
  message: string;
  status: string;
}

// Kiosk types
export type AppMode = 'counter' | 'clinic' | 'kiosk';
export type AppStep = 'select-mode' | 'select-counter' | 'counter-dashboard' | 'kiosk';

export interface TakeNumberRequest {
  patientName?: string;
  patientAge?: number;
  patientGender?: 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
  patientPhone?: string;
  isPregnant?: boolean;
  isDisabled?: boolean;
  isElderly?: boolean;
  isVIP?: boolean;
  notes?: string;
  patientProfileCode?: string;
  appointmentCode?: string;
}

export interface TakeNumberTicket {
  ticketId: string;
  queueNumber: string;
  counterId: string;
  counterCode: string;
  counterName: string;
  patientName: string;
  patientAge: number;
  priorityScore: number;
  priorityLevel: string;
  estimatedWaitTime: number;
  assignedAt: string;
}

export interface TakeNumberResponse {
  success: boolean;
  ticket: TakeNumberTicket;
  patientInfo: {
    name: string;
    age: number;
    gender: 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
    hasAppointment: boolean;
    appointmentDetails?: any;
  };
}

// Global window interface for kiosk bridge
declare global {
  interface Window {
    kiosk?: {
      printOrSaveTicket: (html: string) => Promise<void>;
    };
  }
}
