// Counter Dashboard Component

import React, { useState, useEffect } from 'react';
import { Counter, Patient, Ticket } from '../types';
import { apiService } from '../services/api';
import { websocketService } from '../services/websocket';

interface CounterDashboardProps {
  counter: Counter;
  onBack: () => void;
}

const CounterDashboard: React.FC<CounterDashboardProps> = ({ counter, onBack }) => {
  const [queue, setQueue] = useState<Patient[]>([]);
  const [priorityQueue, setPriorityQueue] = useState<Patient[]>([]);
  const [skippedQueue, setSkippedQueue] = useState<Patient[]>([]);
  const [currentPatient, setCurrentPatient] = useState<Patient | null>(null);
  const [preparingPatientId, setPreparingPatientId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [notifications, setNotifications] = useState<string[]>([]);

  useEffect(() => {
    initializeDashboard();
    return () => {
      // Cleanup WebSocket listeners
      websocketService.offNewTicket();
      websocketService.offTicketProcessed();
      websocketService.offJoinedCounter();
      websocketService.offLeftCounter();
      websocketService.offTicketStatus();
      websocketService.offPatientCalled();
      websocketService.offNextPatientCalled();
      websocketService.offPatientSkipped();
      websocketService.offPatientPreparing();
      websocketService.offPatientServed();
      websocketService.offTicketCompleted();
      websocketService.offError();
      websocketService.leaveCounter();
    };
  }, [counter.counterId]);

  const initializeDashboard = async () => {
    try {
      setLoading(true);
      setError(null);

      // Connect WebSocket
      console.log('Connecting to WebSocket...');
      await websocketService.connect();
      console.log('WebSocket connected successfully');
      websocketService.enableDebug();
      setWsConnected(true);

      // Setup WebSocket event listeners
      setupWebSocketListeners();

      // Join counter
      console.log('Joining counter:', counter.counterId);
      websocketService.joinCounter(counter.counterId);

      // Load initial data
      await loadInitialData();

    } catch (err) {
      console.error('Failed to initialize dashboard:', err);
      setError('Không thể khởi tạo dashboard. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const setupWebSocketListeners = () => {
    console.log('Setting up WebSocket listeners for counter:', counter.counterId);
    
    // Cleanup existing listeners first
    websocketService.offNewTicket();
    websocketService.offTicketProcessed();
    websocketService.offJoinedCounter();
    websocketService.offPatientCalled();
    websocketService.offNextPatientCalled();
    websocketService.offPatientSkipped();
    websocketService.offPatientPreparing();
    websocketService.offPatientServed();
    websocketService.offTicketCompleted();

    // Handle joined counter
    websocketService.onJoinedCounter((data) => {
      console.log('Joined counter:', data);
      addNotification(`Đã kết nối đến quầy ${counter.counterName}`);
    });

    // Listen for the actual server events
    const socket = (websocketService as any).socket;
    if (socket) {
      // Listen to new_ticket event
      socket.on('new_ticket', (data: any) => {
        console.log('Received new_ticket:', data);
        if (data.type === 'NEW_TICKET' && data.data) {
          const ticketData = data.data;
          const newPatient: Patient = {
            ticketId: ticketData.ticketId,
            patientName: ticketData.patientName,
            patientPhone: ticketData.patientPhone || '',
            patientGender: ticketData.patientGender,
            patientAge: ticketData.patientAge,
            priorityLevel: ticketData.priorityLevel || 'Thấp',
            queueNumber: ticketData.queueNumber,
            createdAt: new Date().toISOString(),
            isPregnant: ticketData.metadata?.isPregnant || false,
            isDisabled: ticketData.metadata?.isDisabled || false,
            isElderly: ticketData.metadata?.isElderly || false,
            isVIP: ticketData.metadata?.isVIP || false
          };
          
          // Add to appropriate queue based on priority
          if (newPatient.priorityLevel === 'Thấp') {
            setQueue(prev => [...prev, newPatient]);
            addNotification(`Bệnh nhân: ${newPatient.patientName} đã được thêm vào hàng đợi!`);
          } else {
            setPriorityQueue(prev => [...prev, newPatient]);
            addNotification(`🚨 Bệnh nhân ưu tiên: ${newPatient.patientName} đã được thêm vào danh sách ưu tiên!`);
          }
        }
      });

      // Listen to patient_preparing event
      socket.on('patient_preparing', (data: any) => {
        console.log('Received patient_preparing:', data);
        if (data.type === 'PATIENT_PREPARING' && data.data?.patient) {
          const ticketData = data.data.patient;
          const id = ticketData?.ticketId;
          if (!id) return;
          setPreparingPatientId(id);
          addNotification(`Chuẩn bị: ${ticketData.patientName || 'Unknown'} (${ticketData.queueNumber || ''})`);
        }
      });

      // Listen to ticket_called event
      socket.on('ticket_called', (data: any) => {
        console.log('Received ticket_called:', data);
        if (data.type === 'TICKET_CALLED' && data.data) {
          const ticketData = data.data;
          const calledPatient: Patient = {
            ticketId: ticketData.ticketId,
            patientName: ticketData.patientName,
            patientPhone: ticketData.patientPhone || '',
            patientGender: ticketData.patientGender,
            patientAge: ticketData.patientAge,
            priorityLevel: ticketData.priorityLevel || 'Thấp',
            queueNumber: ticketData.queueNumber,
            createdAt: new Date().toISOString(),
            isPregnant: ticketData.metadata?.isPregnant || false,
            isDisabled: ticketData.metadata?.isDisabled || false,
            isElderly: ticketData.metadata?.isElderly || false,
            isVIP: ticketData.metadata?.isVIP || false,
          };

          // Update current patient and remove from other queues
          setCurrentPatient(calledPatient);
          setQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
          setPriorityQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
          setSkippedQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
          addNotification(`Đang phục vụ: ${calledPatient.patientName} (${calledPatient.queueNumber})`);
        }
      });

      // Listen to patient_skipped_and_next_called event
      socket.on('patient_skipped_and_next_called', (data: any) => {
        console.log('Received patient_skipped_and_next_called:', data);
        if (data.type === 'PATIENT_SKIPPED_AND_NEXT_CALLED' && data.data) {
          const { skippedPatient, nextPatient } = data.data;
          
          // Handle skipped patient
          if (skippedPatient?.ticketId) {
            let movedPatient: Patient | undefined;
            setQueue(prev => {
              const found = prev.find(p => p.ticketId === skippedPatient.ticketId);
              if (found) movedPatient = found;
              return prev.filter(p => p.ticketId !== skippedPatient.ticketId);
            });
            setPriorityQueue(prev => {
              const found = prev.find(p => p.ticketId === skippedPatient.ticketId);
              if (found) movedPatient = found;
              return prev.filter(p => p.ticketId !== skippedPatient.ticketId);
            });
            setCurrentPatient(prev => {
              if (prev?.ticketId === skippedPatient.ticketId) {
                movedPatient = prev;
                return null;
              }
              return prev;
            });

            if (movedPatient) {
              const skippedPatientData: Patient = { ...movedPatient, isSkipped: true };
              setSkippedQueue(prev => [skippedPatientData, ...prev.filter(p => p.ticketId !== skippedPatient.ticketId)]);
              addNotification(`Đã bỏ qua: ${movedPatient.patientName} (${movedPatient.queueNumber})`);
            }
          }

          // Handle next patient
          if (nextPatient?.ticketId) {
            const nextPatientData: Patient = {
              ticketId: nextPatient.ticketId,
              patientName: nextPatient.patientName || 'Unknown',
              patientPhone: nextPatient.patientPhone || '',
              patientGender: nextPatient.patientGender,
              patientAge: nextPatient.patientAge,
              priorityLevel: nextPatient.priorityLevel || 'Thấp',
              queueNumber: nextPatient.queueNumber || 'Unknown',
              createdAt: new Date().toISOString(),
              isPregnant: nextPatient.metadata?.isPregnant || false,
              isDisabled: nextPatient.metadata?.isDisabled || false,
              isElderly: nextPatient.metadata?.isElderly || false,
              isVIP: nextPatient.metadata?.isVIP || false,
            };
            setCurrentPatient(nextPatientData);
            setPreparingPatientId(null);
            setQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
            setPriorityQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
            setSkippedQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
            addNotification(`Đang phục vụ: ${nextPatientData.patientName} (${nextPatientData.queueNumber})`);
          }
        }
      });

      // Listen to ticket_completed event
      socket.on('ticket_completed', (data: any) => {
        console.log('Received ticket_completed:', data);
        if (data.type === 'TICKET_COMPLETED' && data.data?.ticketId) {
          const ticketId = data.data.ticketId;
          setQueue(prev => prev.filter(p => p.ticketId !== ticketId));
          setPriorityQueue(prev => prev.filter(p => p.ticketId !== ticketId));
          setSkippedQueue(prev => prev.filter(p => p.ticketId !== ticketId));
          setCurrentPatient(prev => (prev?.ticketId === ticketId ? null : prev));
          if (preparingPatientId === ticketId) setPreparingPatientId(null);
          addNotification('Đã hoàn thành phục vụ một bệnh nhân');
        }
      });

      // Listen to joined_counter event
      socket.on('joined_counter', (data: any) => {
        console.log('Received joined_counter:', data);
        if (data.type === 'JOINED_COUNTER' && data.data) {
          addNotification(`Đã kết nối đến quầy ${data.data.counterCode || counter.counterName}`);
        }
      });

      // Listen to ticket_status event
      socket.on('ticket_status', (data: any) => {
        console.log('Received ticket_status:', data);
        if (data.type === 'COUNTER_STATUS' && data.data) {
          // Handle counter status updates
          console.log('Counter status update:', data.data);
        }
      });
    }

    // Handle new ticket
    websocketService.onNewTicket((data: any) => {
      console.log('New ticket received:', data);
      
      const ticketData = data.data || data;
      const newPatient: Patient = {
        ticketId: ticketData.ticketId,
        patientName: ticketData.patientName,
        patientPhone: ticketData.patientPhone || '',
        patientGender: ticketData.patientGender,
        patientAge: ticketData.patientAge,
        priorityLevel: ticketData.priorityLevel,
        queueNumber: ticketData.queueNumber,
        createdAt: ticketData.createdAt,
        // Extract status fields from metadata object
        isPregnant: ticketData.metadata?.isPregnant || false,
        isDisabled: ticketData.metadata?.isDisabled || false,
        isElderly: ticketData.metadata?.isElderly || false,
        isVIP: ticketData.metadata?.isVIP || false
      };
      
      // Add to appropriate queue based on priority
      // Only lowest priority (Thấp) goes to main queue
      if (newPatient.priorityLevel === 'Thấp') {
        setQueue(prev => [...prev, newPatient]);
        addNotification(`Bệnh nhân: ${newPatient.patientName} đã được thêm vào hàng đợi!`);
      } else {
        // All other priority patients go to priority queue
        setPriorityQueue(prev => [...prev, newPatient]);
        addNotification(`🚨 Bệnh nhân ưu tiên: ${newPatient.patientName} đã được thêm vào danh sách ưu tiên!`);
      }
    });

    // Handle ticket processed
    websocketService.onTicketProcessed((data: any) => {
      console.log('Ticket processed:', data);
      const ticketId = data.ticketId || data;
      setQueue(prev => prev.filter(p => p.ticketId !== ticketId));
      setPriorityQueue(prev => prev.filter(p => p.ticketId !== ticketId));
      setSkippedQueue(prev => prev.filter(p => p.ticketId !== ticketId));
      setCurrentPatient(prev => (prev?.ticketId === ticketId ? null : prev));
      addNotification('Ticket đã được xử lý');
    });

    // Handle patient called (now serving)
    websocketService.onPatientCalled((data: any) => {
      console.log('Patient called:', data);
      const ticketData = data.patient || data.data || data;
      if (!ticketData) return;

      const calledPatient: Patient = {
        ticketId: ticketData.ticketId,
        patientName: ticketData.patientName,
        patientPhone: ticketData.patientPhone || '',
        patientGender: ticketData.patientGender,
        patientAge: ticketData.patientAge,
        priorityLevel: ticketData.priorityLevel,
        queueNumber: ticketData.queueNumber,
        createdAt: ticketData.assignedAt || ticketData.createdAt,
        isPregnant: ticketData.metadata?.isPregnant || ticketData.isPregnant || false,
        isDisabled: ticketData.metadata?.isDisabled || ticketData.isDisabled || false,
        isElderly: ticketData.metadata?.isElderly || ticketData.isElderly || false,
        isVIP: ticketData.metadata?.isVIP || ticketData.isVIP || false,
      };

      // Update current patient and remove from other queues
      setCurrentPatient(calledPatient);
      setQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      setPriorityQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      setSkippedQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      addNotification(`Đang phục vụ: ${calledPatient.patientName} (${calledPatient.queueNumber})`);
    });

    // Handle next patient called (explicit event)
    websocketService.onNextPatientCalled((data: any) => {
      console.log('Next patient called:', data);
      const ticketData = data.data?.patient || data.patient || data.data || data;
      if (!ticketData) return;

      const calledPatient: Patient = {
        ticketId: ticketData.ticketId,
        patientName: ticketData.patientName,
        patientPhone: ticketData.patientPhone || '',
        patientGender: ticketData.patientGender,
        patientAge: ticketData.patientAge,
        priorityLevel: ticketData.priorityLevel,
        queueNumber: ticketData.queueNumber,
        createdAt: ticketData.assignedAt || ticketData.createdAt,
        isPregnant: ticketData.metadata?.isPregnant || ticketData.isPregnant || false,
        isDisabled: ticketData.metadata?.isDisabled || ticketData.isDisabled || false,
        isElderly: ticketData.metadata?.isElderly || ticketData.isElderly || false,
        isVIP: ticketData.metadata?.isVIP || ticketData.isVIP || false,
      };

      setCurrentPatient(calledPatient);
      setPreparingPatientId(null);
      setQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      setPriorityQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      setSkippedQueue(prev => prev.filter(p => p.ticketId !== calledPatient.ticketId));
      addNotification(`Đang phục vụ: ${calledPatient.patientName} (${calledPatient.queueNumber})`);
    });

    // Handle patient skipped
    websocketService.onPatientSkipped((data: any) => {
      console.log('Patient skipped:', data);
      const skipped = data.data?.skippedPatient || data.skippedPatient || data.patient || data.data || data;
      const current = data.data?.currentPatient || data.currentPatient;
      const skippedId = skipped?.ticketId;

      if (skippedId) {
        let movedPatient: Patient | undefined;
        setQueue(prev => {
          const found = prev.find(p => p.ticketId === skippedId);
          if (found) movedPatient = found;
          return prev.filter(p => p.ticketId !== skippedId);
        });
        setPriorityQueue(prev => {
          const found = prev.find(p => p.ticketId === skippedId);
          if (found) movedPatient = found;
          return prev.filter(p => p.ticketId !== skippedId);
        });
        setCurrentPatient(prev => {
          if (prev?.ticketId === skippedId) {
            movedPatient = prev;
            return null;
          }
          return prev;
        });

        const ensurePatient: Patient = movedPatient ? movedPatient : {
          ticketId: skipped.ticketId,
          patientName: skipped.patientName,
          patientPhone: skipped.patientPhone || '',
          patientGender: skipped.patientGender,
          patientAge: skipped.patientAge,
          priorityLevel: skipped.priorityLevel,
          queueNumber: skipped.queueNumber,
          createdAt: skipped.assignedAt || skipped.createdAt,
          isPregnant: skipped.metadata?.isPregnant || skipped.isPregnant || false,
          isDisabled: skipped.metadata?.isDisabled || skipped.isDisabled || false,
          isElderly: skipped.metadata?.isElderly || skipped.isElderly || false,
          isVIP: skipped.metadata?.isVIP || skipped.isVIP || false,
        };

        const skippedPatient: Patient = { ...ensurePatient, isSkipped: true };
        setSkippedQueue(prev => [skippedPatient, ...prev.filter(p => p.ticketId !== skippedId)]);
        addNotification(`Đã bỏ qua: ${ensurePatient.patientName} (${ensurePatient.queueNumber})`);
      }

      if (current?.ticketId) {
        const nextPatient: Patient = {
          ticketId: current.ticketId,
          patientName: current.patientName,
          patientPhone: current.patientPhone || '',
          patientGender: current.patientGender,
          patientAge: current.patientAge,
          priorityLevel: current.priorityLevel,
          queueNumber: current.queueNumber,
          createdAt: current.assignedAt || current.createdAt,
          isPregnant: current.metadata?.isPregnant || current.isPregnant || false,
          isDisabled: current.metadata?.isDisabled || current.isDisabled || false,
          isElderly: current.metadata?.isElderly || current.isElderly || false,
          isVIP: current.metadata?.isVIP || current.isVIP || false,
        };
        setCurrentPatient(nextPatient);
        setPreparingPatientId(null);
        setQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
        setPriorityQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
        setSkippedQueue(prev => prev.filter(p => p.ticketId !== nextPatient.ticketId));
        addNotification(`Đang phục vụ: ${nextPatient.patientName} (${nextPatient.queueNumber})`);
      }
    });

    // Handle patient preparing (visual pointer)
    websocketService.onPatientPreparing((data: any) => {
      console.log('Patient preparing:', data);
      const ticketData = data.data?.patient || data.patient || data.data || data;
      const id = ticketData?.ticketId;
      if (!id) return;
      setPreparingPatientId(id);
      addNotification(`Chuẩn bị: ${ticketData.patientName} (${ticketData.queueNumber || ''})`);
    });

    // Handle patient served (remove from all lists)
    websocketService.onPatientServed((data: any) => {
      console.log('Patient served:', data);
      const ticketData = data.data?.patient || data.patient || data.data || data;
      const id = ticketData?.ticketId;
      if (!id) return;
      setQueue(prev => prev.filter(p => p.ticketId !== id));
      setPriorityQueue(prev => prev.filter(p => p.ticketId !== id));
      setSkippedQueue(prev => prev.filter(p => p.ticketId !== id));
      setCurrentPatient(prev => (prev?.ticketId === id ? null : prev));
      if (preparingPatientId === id) setPreparingPatientId(null);
      addNotification('Đã hoàn thành phục vụ một bệnh nhân');
    });

    // Handle ticket completed (alias of served per spec)
    websocketService.onTicketCompleted((data: any) => {
      console.log('Bệnh nhân đã phục vụ:', data.data);
      const ticketData = data.data?.patient || data.patient || data.data || data;
      const id = ticketData?.ticketId;
      if (!id) return;
      setQueue(prev => prev.filter(p => p.ticketId !== id));
      setPriorityQueue(prev => prev.filter(p => p.ticketId !== id));
      setSkippedQueue(prev => prev.filter(p => p.ticketId !== id));
      setCurrentPatient(prev => (prev?.ticketId === id ? null : prev));
      if (preparingPatientId === id) setPreparingPatientId(null);
    });

    // Handle socket error
    websocketService.onError((error: any) => {
      console.error('Lỗi WebSocket:', error?.message || error);
      setError('Mất kết nối WebSocket. Đang thử kết nối lại...');
    });
  };

  const loadInitialData = async () => {
    try {
      const [currentResponse, queueResponse] = await Promise.all([
        apiService.getCurrentPatient(counter.counterId),
        apiService.getQueue(counter.counterId),
      ]);

      // Current patient
      if (currentResponse.success && currentResponse.hasPatient && currentResponse.patient) {
        setCurrentPatient(currentResponse.patient);
      } else {
        setCurrentPatient(null);
      }

      // Convert Ticket[] to Patient[] format for UI
      const patients: Patient[] = queueResponse.map((ticket: any) => ({
        ticketId: ticket.ticketId,
        patientName: ticket.patientName,
        patientPhone: ticket.patientPhone || '',
        patientGender: ticket.patientGender,
        patientAge: ticket.patientAge,
        priorityLevel: ticket.priorityLevel,
        queueNumber: ticket.queueNumber,
        createdAt: ticket.createdAt,
        isSkipped: ticket.status === 'MISSED',
        // Extract status fields from metadata object
        isPregnant: ticket.metadata?.isPregnant || false,
        isDisabled: ticket.metadata?.isDisabled || false,
        isElderly: ticket.metadata?.isElderly || false,
        isVIP: ticket.metadata?.isVIP || false
      }));

      // Separate patients by priority and status without duplications
      const skipped = patients.filter(p => p.isSkipped);
      const skippedIds = new Set(skipped.map(p => p.ticketId));
      const priority = patients.filter(p => 
        p.priorityLevel !== 'Thấp' && !skippedIds.has(p.ticketId)
      );
      // Only lowest priority patients (Thấp) go to main queue
      const regular = patients.filter(p => 
        p.priorityLevel === 'Thấp' && !skippedIds.has(p.ticketId)
      );
      
      setPriorityQueue(priority);
      setSkippedQueue(skipped);
      setQueue(regular);
    } catch (err) {
      console.error('Failed to load initial data:', err);
      setError('Không thể tải dữ liệu ban đầu');
    }
  };

  const addNotification = (message: string) => {
    setNotifications(prev => [...prev, message]);
    setTimeout(() => {
      setNotifications(prev => prev.slice(1));
    }, 5000);
  };

  const getStatusIcons = (patient: Patient) => {
    const icons = [];
    
    // Gender-based icons with emoji fallback
    if (patient.isElderly) {
      if (patient.patientGender === 'FEMALE') {
        icons.push(
          <div key="elderly-female" className="w-6 h-6 bg-pink-500 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Bà cụ">
            👵
          </div>
        );
      } else {
        icons.push(
          <div key="elderly-male" className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Ông cụ">
            👴
          </div>
        );
      }
    } else if (patient.patientAge && patient.patientAge <= 6) {
      if (patient.patientGender === 'FEMALE') {
        icons.push(
          <div key="child-female" className="w-6 h-6 bg-pink-300 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Bé gái">
            👧
          </div>
        );
      } else {
        icons.push(
          <div key="child-male" className="w-6 h-6 bg-blue-300 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Bé trai">
            👦
          </div>
        );
      }
    }
    
    // Status-based icons with emoji fallback
    if (patient.isPregnant) {
      icons.push(
        <div key="pregnant" className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Mang thai">
          🤰
        </div>
      );
    }
    if (patient.isDisabled) {
      icons.push(
        <div key="disabled" className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center text-white text-xs font-bold" title="Khuyết tật">
          ♿
        </div>
      );
    }
    if (patient.isVIP) {
      icons.push(
        <div key="vip" className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center text-white text-xs font-bold" title="VIP">
          ⭐
        </div>
      );
    }
    
    return icons;
  };

  if (loading) {
    return (
      <div className="h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Đang tải dashboard...
          </h2>
          <p className="text-gray-600">
            Vui lòng chờ trong giây lát
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Lỗi kết nối
          </h2>
          <p className="text-gray-600 mb-6">
            {error}
          </p>
          <div className="space-y-3">
            <button
              onClick={initializeDashboard}
              className="w-full bg-gray-900 text-white px-6 py-3 font-semibold hover:bg-gray-800 transition-colors"
            >
              Thử lại
            </button>
            <button
              onClick={onBack}
              className="w-full border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Quay lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-white overflow-hidden p-4">
      <div className="h-full w-full flex flex-col">
        {/* Header */}
        <div className="border-b border-gray-200 pb-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 mb-2">
                {counter.counterName}
              </h1>
              <p className="text-xl text-gray-600">
                {counter.counterCode} - {counter.location}
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className={`w-3 h-3 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-sm text-gray-600">
                {wsConnected ? 'Đã kết nối' : 'Mất kết nối'}
              </span>
              <button
                onClick={onBack}
                className="border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-50 transition-colors"
              >
                ← Quay lại
              </button>
            </div>
          </div>
        </div>

        {/* Current Patient */}
        <div className="mb-4">
          {currentPatient ? (
            <div className="border border-green-200 bg-green-50 p-4 rounded">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="text-2xl font-bold text-green-900">
                    {currentPatient.queueNumber}
                  </div>
                  <div>
                    <div className="font-semibold text-green-900 text-lg">
                      {currentPatient.patientName}
                    </div>
                    <div className="text-sm text-green-700">
                      Đang phục vụ
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="flex space-x-1">
                    {getStatusIcons(currentPatient)}
                  </div>
                  <div className="text-xs text-green-700">
                    {currentPatient.createdAt ? new Date(currentPatient.createdAt).toLocaleTimeString() : ''}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-gray-200 bg-gray-50 p-3 rounded text-gray-600">
              Chưa có bệnh nhân đang phục vụ
            </div>
          )}
        </div>

        {/* Notifications */}
        {notifications.length > 0 && (
          <div className="mb-4 space-y-2">
            {notifications.map((notification, index) => (
              <div
                key={index}
                className="bg-blue-50 border border-blue-200 text-blue-700 px-4 py-2 rounded"
              >
                {notification}
              </div>
            ))}
          </div>
        )}

        {/* Main Content - 2 Columns with Fixed Heights */}
        <div className="flex-1 flex gap-4 h-[calc(100vh-200px)]">
          {/* Left Column: Main Queue (Lowest Priority) */}
          <div className="flex-1 border border-gray-200 p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">
                Hàng đợi ({queue.length})
              </h2>
              <button
                onClick={loadInitialData}
                className="border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Làm mới
              </button>
            </div>
            
            {queue.length > 0 ? (
              <div className="space-y-2 flex-1 overflow-y-auto">
                {queue.map((patient, index) => (
                  <div
                    key={patient.ticketId}
                    className="border p-3 hover:border-gray-400 transition-all duration-300 bg-white rounded"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="text-xl font-bold text-gray-900">
                          {patient.queueNumber}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-900">
                            {patient.patientName}
                          </div>
                          <div className="text-sm text-gray-600">
                            {patient.patientPhone}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className="flex space-x-1">
                          {getStatusIcons(patient)}
                        </div>
                        <div className="text-xs text-gray-500">
                          {patient.createdAt ? new Date(patient.createdAt).toLocaleTimeString() : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <h3 className="text-lg font-semibold text-gray-700 mb-2">
                  Không có bệnh nhân nào trong hàng đợi
                </h3>
                <p className="text-gray-500">
                  Hàng đợi sẽ cập nhật khi có bệnh nhân mới
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Priority (3/4) and Missed (1/4) */}
          <div className="flex-1 flex flex-col gap-4">
            {/* Priority Queue - 3/4 height */}
            <div className="flex-[3] border border-gray-200 p-4 flex flex-col">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Ưu tiên ({priorityQueue.length})
              </h2>
              {priorityQueue.length > 0 ? (
                <div className="space-y-2 flex-1 overflow-y-auto">
                  {priorityQueue.map((patient) => (
                    <div
                      key={patient.ticketId}
                      className="border border-red-200 bg-red-50 p-3 rounded"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="text-xl font-bold text-red-900">
                            {patient.queueNumber}
                          </div>
                          <div>
                            <div className="font-semibold text-red-900">
                              {patient.patientName}
                            </div>
                            <div className="text-sm text-red-700">
                              {patient.patientPhone}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <div className="flex space-x-1">
                            {getStatusIcons(patient)}
                          </div>
                          <div className="text-xs text-red-600">
                            {patient.createdAt ? new Date(patient.createdAt).toLocaleTimeString() : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  Không có bệnh nhân ưu tiên
                </div>
              )}
            </div>

            {/* Missed Queue - 1/4 height */}
            <div className="flex-[1] border border-gray-200 p-4 flex flex-col">
              <h2 className="text-lg font-bold text-gray-900 mb-3">
                Đã bỏ qua ({skippedQueue.length})
              </h2>
              {skippedQueue.length > 0 ? (
                <div className="space-y-1 flex-1 overflow-y-auto">
                  {skippedQueue.map((patient) => (
                    <div
                      key={patient.ticketId}
                      className="border border-orange-200 bg-orange-50 p-2 rounded opacity-75"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <div className="text-lg font-bold text-orange-900">
                            {patient.queueNumber}
                          </div>
                          <div>
                            <div className="font-semibold text-orange-900 text-sm">
                              {patient.patientName}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-1">
                          <div className="flex space-x-1">
                            {getStatusIcons(patient)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 text-gray-500 text-sm">
                  Không có bệnh nhân bị bỏ qua
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CounterDashboard;