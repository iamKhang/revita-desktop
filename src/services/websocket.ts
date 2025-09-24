// WebSocket service for Desktop Counter App

import io from 'socket.io-client';
import { Counter, Patient, Ticket } from '../types';

type Socket = ReturnType<typeof io>;

class WebSocketService {
  private socket: Socket | null = null;
  private counterId: string | null = null;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.socket = io('ws://localhost:3000/counters', {
          transports: ['websocket'],
          timeout: 5000,
        });

        this.socket.on('connect', () => {
          console.log('WebSocket connected:', this.socket?.id);
          resolve();
        });

        this.socket.on('connect_error', (error: any) => {
          console.error('WebSocket connection error:', error);
          reject(error);
        });

        this.socket.on('disconnect', (reason: any) => {
          console.log('WebSocket disconnected:', reason);
        });

        // Auto reconnect on disconnect
        this.socket.on('disconnect', () => {
          setTimeout(() => {
            if (!this.socket?.connected) {
              console.log('Attempting to reconnect...');
              this.connect();
            }
          }, 3000);
        });

      } catch (error) {
        reject(error);
      }
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinCounter(counterId: string): void {
    if (this.socket && this.socket.connected) {
      this.counterId = counterId;
      this.socket.emit('join_counter', { counterId });
      console.log('Joined counter:', counterId);
    } else {
      console.error('WebSocket not connected');
    }
  }

  leaveCounter(): void {
    if (this.socket && this.socket.connected) {
      this.socket.emit('leave_counter');
      this.counterId = null;
      console.log('Left counter');
    }
  }

  ping(): void {
    if (this.socket && this.socket.connected) {
      this.socket.emit('ping');
    }
  }

  // Event listeners
  onJoinedCounter(callback: (data: { counterId: string; message: string }) => void): void {
    if (this.socket) {
      this.socket.on('joined_counter', callback);
    }
  }

  onLeftCounter(callback: (data: { message: string }) => void): void {
    if (this.socket) {
      this.socket.on('left_counter', callback);
    }
  }

  onNewTicket(callback: (data: any) => void): void {
    if (this.socket) {
      this.socket.on('new_ticket', callback);
    }
  }

  onTicketProcessed(callback: (data: any) => void): void {
    if (this.socket) {
      this.socket.on('ticket_processed', callback);
    }
  }

  onTicketStatus(callback: (data: any) => void): void {
    if (this.socket) {
      this.socket.on('ticket_status', callback);
    }
  }

  onPong(callback: (data: { timestamp: string }) => void): void {
    if (this.socket) {
      this.socket.on('pong', callback);
    }
  }

  // Remove event listeners
  offJoinedCounter(): void {
    if (this.socket) {
      this.socket.off('joined_counter');
    }
  }

  offLeftCounter(): void {
    if (this.socket) {
      this.socket.off('left_counter');
    }
  }

  offNewTicket(): void {
    if (this.socket) {
      this.socket.off('new_ticket');
    }
  }

  offTicketProcessed(): void {
    if (this.socket) {
      this.socket.off('ticket_processed');
    }
  }

  offTicketStatus(): void {
    if (this.socket) {
      this.socket.off('ticket_status');
    }
  }

  offPong(): void {
    if (this.socket) {
      this.socket.off('pong');
    }
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }

  getCurrentCounterId(): string | null {
    return this.counterId;
  }
}

export const websocketService = new WebSocketService();
