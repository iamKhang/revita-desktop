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
  const [currentPatient, setCurrentPatient] = useState<Patient | null>(null);
  const [queue, setQueue] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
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
      websocketService.leaveCounter();
    };
  }, [counter.counterId]); // Add counterId as dependency

  const initializeDashboard = async () => {
    try {
      setLoading(true);
      setError(null);

      // Connect WebSocket
      await websocketService.connect();
      setWsConnected(true);

      // Setup WebSocket event listeners
      setupWebSocketListeners();

      // Join counter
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
    // Cleanup existing listeners first
    websocketService.offNewTicket();
    websocketService.offTicketProcessed();
    websocketService.offJoinedCounter();

    // Handle joined counter
    websocketService.onJoinedCounter((data) => {
      console.log('Joined counter:', data);
      addNotification(`Đã kết nối đến quầy ${counter.counterName}`);
    });

    // Handle new ticket
    websocketService.onNewTicket((data: any) => {
      console.log('New ticket received:', data);
      
      // Handle wrapped data structure
      const ticketData = data.data || data;
      console.log('Extracted ticket data:', ticketData);
      console.log('Current counter ID:', counter.counterId);
      console.log('Ticket counter ID:', ticketData.counterId);
      
      // Since ticket data doesn't include counterId, assume it's for current counter
      // (WebSocket should only send tickets for the joined counter)
      console.log('Adding patient to queue (assuming current counter)');
      const newPatient: Patient = {
        ticketId: ticketData.ticketId,
        patientName: ticketData.patientName,
        patientPhone: ticketData.patientPhone || '',
        priorityLevel: ticketData.priorityLevel,
        queueNumber: ticketData.queueNumber,
        createdAt: ticketData.createdAt,
      };
      setQueue(prev => {
        const updatedQueue = [...prev, newPatient];
        
        // Sort by priority level (EMERGENCY > VIP > NORMAL > Thấp)
        const sortedQueue = updatedQueue.sort((a, b) => {
          const priorityOrder = {
            'EMERGENCY': 4,
            'VIP': 3,
            'Rất cao': 2,
            'NORMAL': 1,
            'Thấp': 0
          };
          return (priorityOrder[b.priorityLevel as keyof typeof priorityOrder] || 0) - 
                 (priorityOrder[a.priorityLevel as keyof typeof priorityOrder] || 0);
        });
        
        console.log('Updated queue after new ticket:', sortedQueue.length, 'patients');
        console.log('Previous queue length:', prev.length);
        console.log('New patient:', newPatient);
        console.log('Sorted queue:', sortedQueue);
        
        // Check if new patient has high priority and should bubble up
        const isHighPriority = ['EMERGENCY', 'VIP', 'Rất cao'].includes(newPatient.priorityLevel);
        if (isHighPriority) {
          addNotification(`🚨 Bệnh nhân ưu tiên cao: ${newPatient.patientName} đã được thêm vào queue!`);
        }
        
        return sortedQueue;
      });
      addNotification(`Ticket mới: ${ticketData.patientName} - ${ticketData.queueNumber}`);
    });

    // Handle ticket processed
    websocketService.onTicketProcessed((data: any) => {
      console.log('Ticket processed:', data);
      
      // Handle wrapped data structure
      const processedData = data.data || data;
      
      if (processedData.counterId === counter.counterId) {
        loadInitialData(); // Refresh data
        addNotification('Ticket đã được xử lý');
      }
    });
  };

  const loadInitialData = async () => {
    try {
      const [currentResponse, queueResponse] = await Promise.all([
        apiService.getCurrentPatient(counter.counterId),
        apiService.getQueue(counter.counterId)
      ]);

      setCurrentPatient(currentResponse.hasPatient ? currentResponse.patient || null : null);

      // Convert Ticket[] to Patient[] format for UI
      const patients: Patient[] = queueResponse.map((ticket: Ticket) => ({
        ticketId: ticket.ticketId,
        patientName: ticket.patientName,
        patientPhone: ticket.patientPhone || '',
        priorityLevel: ticket.priorityLevel,
        queueNumber: ticket.queueNumber,
        createdAt: ticket.createdAt,
      }));

      // Sort by priority level (EMERGENCY > VIP > NORMAL > Thấp)
      const sortedPatients = patients.sort((a, b) => {
        const priorityOrder = {
          'EMERGENCY': 4,
          'VIP': 3,
          'Rất cao': 2,
          'NORMAL': 1,
          'Thấp': 0
        };
        return (priorityOrder[b.priorityLevel as keyof typeof priorityOrder] || 0) - 
               (priorityOrder[a.priorityLevel as keyof typeof priorityOrder] || 0);
      });

      console.log('Loaded initial queue data:', sortedPatients.length, 'patients');
      console.log('Initial patients data (sorted):', sortedPatients);
      setQueue(sortedPatients);
    } catch (err) {
      console.error('Failed to load initial data:', err);
      setError('Không thể tải dữ liệu ban đầu');
    }
  };

  const handleCallNext = async () => {
    try {
      setActionLoading(true);
      const response = await apiService.callNextPatient(counter.counterId);
      setCurrentPatient(response.patient);
      setQueue(prev => prev.filter(p => p.ticketId !== response.patient.ticketId));
      addNotification(`Đã gọi bệnh nhân: ${response.patient.patientName}`);
    } catch (err) {
      console.error('Failed to call next patient:', err);
      setError('Không thể gọi bệnh nhân tiếp theo');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSkipCurrent = async () => {
    try {
      setActionLoading(true);
      const response = await apiService.skipCurrentPatient(counter.counterId);
      
      console.log('Skip response:', response);
      
      if (currentPatient) {
        // Move current patient back to queue (they were skipped)
        setQueue(prev => {
          const updatedQueue = [...prev];
          
          // Add skipped patient back to queue with lower priority (at the end)
          const skippedPatient = {
            ...currentPatient,
            // Mark as skipped for visual indication
            isSkipped: true
          };
          
          // Insert at the end of queue
          updatedQueue.push(skippedPatient);
          
          console.log('Added skipped patient back to queue:', skippedPatient.patientName);
          return updatedQueue;
        });
        
        // If API returns a new patient, set as current
        if (response.patient) {
          const newPatient = response.patient;
          setCurrentPatient(newPatient);
          
          // Remove the new patient from queue
          setQueue(prev => {
            const updatedQueue = prev.filter(p => p.ticketId !== newPatient.ticketId);
            console.log('Removed new patient from queue:', newPatient.patientName);
            return updatedQueue;
          });
          
          addNotification(`Đã bỏ qua: ${currentPatient.patientName}. Bệnh nhân mới: ${newPatient.patientName}`);
        } else {
          // No next patient available
          setCurrentPatient(null);
          addNotification(`Đã bỏ qua: ${currentPatient.patientName}. Không có bệnh nhân tiếp theo`);
        }
      }
      
    } catch (err) {
      console.error('Failed to skip current patient:', err);
      setError('Không thể bỏ qua bệnh nhân hiện tại');
    } finally {
      setActionLoading(false);
    }
  };

  const addNotification = (message: string) => {
    setNotifications(prev => [message, ...prev.slice(0, 4)]); // Keep last 5 notifications
    setTimeout(() => {
      setNotifications(prev => prev.slice(0, -1));
    }, 5000);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'EMERGENCY': return 'bg-red-100 text-red-800 border-red-200';
      case 'VIP': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Rất cao': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'NORMAL': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Thấp': return 'bg-gray-100 text-gray-800 border-gray-200';
      default: return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'EMERGENCY': return '🚨';
      case 'VIP': return '⭐';
      case 'Rất cao': return '🔥';
      case 'NORMAL': return '📋';
      case 'Thấp': return '📄';
      default: return '📋';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Đang khởi tạo dashboard...
          </h2>
          <p className="text-gray-600">
            Kết nối WebSocket và tải dữ liệu
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Lỗi hệ thống
          </h2>
          <p className="text-gray-600 mb-6">{error}</p>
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
    <div className="min-h-screen bg-white p-6">
      <div className="w-full">
        {/* Header */}
        <div className="border-b border-gray-200 pb-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 mb-2">
                {counter.counterName}
              </h1>
              <div className="flex items-center space-x-6 text-lg text-gray-600">
                <span>{counter.location}</span>
                <span>{counter.counterCode}</span>
                <div className="flex items-center space-x-2">
                  <div className={`w-3 h-3 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  <span>{wsConnected ? 'Đã kết nối' : 'Mất kết nối'}</span>
                </div>
              </div>
            </div>
            <button
              onClick={onBack}
              className="border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-50 transition-colors"
            >
              ← Quay lại
            </button>
          </div>
        </div>

        {/* Notifications */}
        {notifications.length > 0 && (
          <div className="fixed top-4 right-4 space-y-2 z-50">
            {notifications.map((notification, index) => (
              <div
                key={index}
                className="bg-gray-900 text-white px-4 py-2 shadow-lg"
              >
                {notification}
              </div>
            ))}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Current Patient */}
          <div className="lg:col-span-1">
            <div className="border border-gray-200 p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">
                Bệnh nhân hiện tại
              </h2>
              
              {currentPatient ? (
              <div className="border border-gray-300 p-6 transition-all duration-500 ease-in-out">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-3xl font-bold text-gray-900 transition-all duration-300">
                    {currentPatient.queueNumber}
                  </div>
                  <div className={`text-sm font-semibold px-3 py-1 border ${getPriorityColor(currentPatient.priorityLevel)} transition-all duration-300`}>
                    {getPriorityIcon(currentPatient.priorityLevel)} {currentPatient.priorityLevel}
                  </div>
                </div>
                  
                  <h3 className="text-xl font-semibold text-gray-900 mb-3 transition-all duration-300">
                    {currentPatient.patientName}
                  </h3>
                  
                  {currentPatient.patientPhone && (
                    <p className="text-gray-600 mb-4 transition-all duration-300">
                      📞 {currentPatient.patientPhone}
                    </p>
                  )}
                  
                  {currentPatient.startedAt && (
                    <p className="text-sm text-gray-500 mb-6">
                      Bắt đầu: {new Date(currentPatient.startedAt).toLocaleTimeString('vi-VN')}
                    </p>
                  )}
                  
                  <div className="space-y-3">
                    <button
                      onClick={handleCallNext}
                      disabled={actionLoading}
                      className="w-full bg-gray-900 text-white py-3 font-semibold hover:bg-gray-800 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {actionLoading ? 'Đang xử lý...' : 'Gọi bệnh nhân tiếp theo'}
                    </button>
                    
                    <button
                      onClick={handleSkipCurrent}
                      disabled={actionLoading}
                      className="w-full border border-gray-300 text-gray-700 py-3 font-semibold hover:bg-gray-50 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {actionLoading ? 'Đang xử lý...' : 'Bỏ qua bệnh nhân'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border border-gray-200 p-8 text-center">
                  <p className="text-gray-600 mb-4">
                    Hiện tại không có bệnh nhân nào
                  </p>
                  <button
                    onClick={handleCallNext}
                    disabled={actionLoading || queue.length === 0}
                    className="bg-gray-900 text-white px-6 py-3 font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading ? 'Đang xử lý...' : 'Gọi bệnh nhân đầu tiên'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Queue */}
          <div className="lg:col-span-2">
            <div className="border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900">
                  Hàng đợi ({queue.length})
                </h2>
                <div className="flex items-center space-x-4">
                  <span className="text-sm text-gray-500">
                    Last updated: {new Date().toLocaleTimeString()}
                  </span>
                  <button
                    onClick={loadInitialData}
                    className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Làm mới
                  </button>
                </div>
              </div>
              
              {queue.length > 0 ? (
                <div className="space-y-3 max-h-[500px] overflow-y-auto">
                  {queue.map((patient, index) => (
                    <div
                      key={patient.ticketId}
                      className={`border p-4 hover:border-gray-400 transition-all duration-500 ease-in-out transform hover:scale-[1.02] ${
                        patient.isSkipped 
                          ? 'border-orange-300 bg-orange-50 opacity-75' 
                          : 'border-gray-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-4">
                          <div className={`text-xl font-bold ${patient.isSkipped ? 'text-orange-700' : 'text-gray-900'}`}>
                            #{index + 1}
                          </div>
                          <div>
                            <h3 className={`text-lg font-semibold mb-1 ${patient.isSkipped ? 'text-orange-700' : 'text-gray-900'}`}>
                              {patient.patientName}
                              {patient.isSkipped && <span className="ml-2 text-xs bg-orange-200 text-orange-800 px-2 py-1 rounded">Đã bỏ qua</span>}
                            </h3>
                            <p className={`text-sm ${patient.isSkipped ? 'text-orange-600' : 'text-gray-600'}`}>
                              {patient.queueNumber}
                              {patient.patientPhone && ` • ${patient.patientPhone}`}
                            </p>
                          </div>
                        </div>
                        
                        <div className={`text-sm font-semibold px-3 py-1 border ${getPriorityColor(patient.priorityLevel)} transition-all duration-300`}>
                          {getPriorityIcon(patient.priorityLevel)} {patient.priorityLevel}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-600">
                    Hàng đợi trống. Không có bệnh nhân nào đang chờ.
                  </p>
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
