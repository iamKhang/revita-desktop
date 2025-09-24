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
  priorityLevel: 'NORMAL' | 'EMERGENCY' | 'VIP' | 'Rất cao' | 'Thấp';
  queueNumber: string;
  startedAt?: string;
  createdAt?: string;
  isSkipped?: boolean;
}

export interface Ticket {
  ticketId: string;
  patientName: string;
  patientPhone: string;
  priorityLevel: 'NORMAL' | 'EMERGENCY' | 'VIP';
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

export type AppMode = 'counter' | 'clinic';
export type AppStep = 'select-mode' | 'select-counter' | 'counter-dashboard';
