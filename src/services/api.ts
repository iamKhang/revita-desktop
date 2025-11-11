// API service for Desktop Counter App

import {
  Counter,
  CountersResponse,
  CurrentPatientResponse,
  QueueResponse,
  NextPatientResponse,
  SkipPatientResponse,
  TakeNumberRequest,
  TakeNumberResponse,
  QueueSnapshot,
  PendingServicesResponse,
  StartServiceRequestItem,
  StartServicesResponse,
} from '../types';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';

class ApiService {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
        ...options,
      });

      if (!response.ok) {
        // Try to parse error message from response body
        let errorMessage = `HTTP error! status: ${response.status}`;
        try {
          const errorData = await response.json();
          if (errorData.message) {
            errorMessage = errorData.message;
          } else if (errorData.error) {
            errorMessage = errorData.error;
          } else if (typeof errorData === 'string') {
            errorMessage = errorData;
          } else if (errorData.statusCode && errorData.message) {
            errorMessage = `${errorData.statusCode}: ${errorData.message}`;
          }
        } catch {
          // If response is not JSON, try to get text
          try {
            const text = await response.text();
            if (text) {
              errorMessage = text;
            }
          } catch {
            // Keep default error message
          }
        }
        const error = new Error(errorMessage);
        (error as any).status = response.status;
        (error as any).statusText = response.statusText;
        throw error;
      }

      return await response.json();
    } catch (error) {
      console.error(`API request failed for ${endpoint}:`, error);
      throw error;
    }
  }

  // Lấy danh sách counters
  async getCounters(): Promise<Counter[]> {
    const response = await this.request<CountersResponse>(
      '/api/counter-assignment/counters'
    );

    if (Array.isArray(response)) {
      return response;
    }

    if (response?.counters && Array.isArray(response.counters)) {
      return response.counters;
    }

    console.warn('Unexpected counters response format', response);
    return [];
  }

  // Lấy bệnh nhân hiện tại
  async getCurrentPatient(counterId: string): Promise<CurrentPatientResponse> {
    return this.request<CurrentPatientResponse>(
      `/api/counter-assignment/counters/${counterId}/current-patient`
    );
  }

  // Lấy hàng đợi
  async getQueue(counterId: string): Promise<QueueResponse> {
    return this.request<QueueResponse>(
      `/api/counter-assignment/counters/${counterId}/queue`
    );
  }

  async getQueueSnapshot(counterId: string): Promise<QueueSnapshot> {
    return this.request<QueueSnapshot>(
      `/api/counter-assignment/queue/${counterId}`
    );
  }

  // Gọi bệnh nhân tiếp theo
  async callNextPatient(counterId: string): Promise<NextPatientResponse> {
    const res = await this.request<NextPatientResponse>(
      `/api/counter-assignment/next-patient/${counterId}`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
    try {
      if (res && (res as any).patient) {
        // The API returns the promoted ticket under `patient`
        console.log('[api] next-patient received ticket:', (res as any).patient);
      } else {
        console.log('[api] next-patient response:', res);
      }
    } catch {}
    return res;
  }

  // Bỏ qua bệnh nhân hiện tại
  async skipCurrentPatient(counterId: string): Promise<SkipPatientResponse> {
    return this.request<SkipPatientResponse>(
      `/api/counter-assignment/skip-current/${counterId}`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  }

  // Hoàn thành phục vụ
  async completePatient(patientProfileId: string, roomId: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(
      '/api/routing/status/completed',
      {
        method: 'POST',
        body: JSON.stringify({
          patientProfileId,
          roomId,
        }),
      }
    );
  }

  // Kiosk: Bốc số cho bệnh nhân
  async takeNumber(payload: TakeNumberRequest): Promise<TakeNumberResponse> {
    const res = await this.request<TakeNumberResponse>(
      '/api/take-number/take',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    try {
      if (res && (res as any).ticket) {
        console.log('[api] take-number received ticket:', (res as any).ticket);
      } else {
        console.log('[api] take-number response:', res);
      }
    } catch {}
    return res;
  }

  // Prescription: Get pending services by prescription code
  async getPendingServicesByCode(prescriptionCode: string): Promise<PendingServicesResponse> {
    return this.request<PendingServicesResponse>(
      `/api/prescriptions/pending-services/${encodeURIComponent(prescriptionCode)}`,
      {
        method: 'GET',
      }
    );
  }

  // Prescription: Start services
  async startServices(items: StartServiceRequestItem[]): Promise<StartServicesResponse> {
    return this.request<StartServicesResponse>(
      '/api/prescriptions/start-services',
      {
        method: 'POST',
        body: JSON.stringify({ services: items }),
      }
    );
  }
}

export const apiService = new ApiService();
