import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Counter,
  QueueSnapshot,
  QueueTicketSnapshot,
  TicketStatus,
} from '../types';
import { apiService } from '../services/api';
import { websocketService } from '../services/websocket';

type Badge = {
  label: string;
  className: string;
};

const pickString = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
};

const toRecord = (value: unknown): Record<string, unknown> | undefined => {
  if (value && typeof value === 'object') {
    return value as Record<string, unknown>;
  }
  return undefined;
};

interface QueueTableSectionProps {
  title: string;
  tickets: QueueTicketSnapshot[];
  orderMap: Map<string, number>;
  emptyMessage: string;
  showOrder?: boolean;
}

interface CounterDashboardProps {
  counter: Counter;
  onBack: () => void;
}

const statusLabels: Record<TicketStatus, string> = {
  WAITING: 'Đang chờ',
  NEXT: 'Sắp gọi',
  SERVING: 'Đang phục vụ',
  SKIPPED: 'Đã bỏ qua',
  COMPLETED: 'Hoàn tất',
};

const rowHighlightClass = (status: TicketStatus) => {
  switch (status) {
    case 'SERVING':
      return 'bg-green-50';
    case 'NEXT':
      return 'bg-blue-50';
    case 'SKIPPED':
      return 'bg-amber-50';
    default:
      return '';
  }
};

const extractAppointmentCode = (ticket: QueueTicketSnapshot): string | undefined => {
  const direct = pickString(ticket.appointmentCode);
  if (direct) {
    return direct;
  }

  const metadata = (ticket.metadata ?? {}) as Record<string, unknown>;
  const metadataCandidates = [
    pickString(metadata['appointmentCode']),
    pickString(metadata['appointment_code']),
    pickString(metadata['scheduleCode']),
    pickString(metadata['schedule_code']),
    pickString(metadata['appointmentRef']),
    pickString(metadata['appointmentId']),
  ];

  for (const candidate of metadataCandidates) {
    if (candidate) {
      return candidate;
    }
  }

  const appointment = toRecord(metadata['appointment']);
  if (appointment) {
    const nested = pickString(appointment['code']);
    if (nested) {
      return nested;
    }
  }

  const appointmentDetails = toRecord(metadata['appointmentDetails']);
  if (appointmentDetails) {
    const viaDetails = pickString(appointmentDetails['code']) ?? pickString(appointmentDetails['reference']);
    if (viaDetails) {
      return viaDetails;
    }
  }

  return undefined;
};

const hasAppointmentReference = (ticket: QueueTicketSnapshot): boolean => {
  const metadata = (ticket.metadata ?? {}) as Record<string, unknown>;
  if (metadata['hasAppointment'] === true) {
    return true;
  }

  const appointmentCode = extractAppointmentCode(ticket);
  if (appointmentCode) {
    return true;
  }

  return false;
};

const isChildFlag = (ticket: QueueTicketSnapshot): boolean => {
  if ((ticket as any).isChild === true) {
    return true;
  }
  const md = toRecord(ticket.metadata) ?? {};
  if (md['isChild'] === true || md['is_child'] === true || md['child'] === true) {
    return true;
  }
  return false;
};

const isPriorityTicket = (ticket: QueueTicketSnapshot): boolean => {
  if (ticket.isPregnant || ticket.isDisabled) {
    return true;
  }

  if (isChildFlag(ticket)) {
    return true;
  }

  if (typeof ticket.isElderly === 'boolean') {
    return ticket.isElderly;
  }

  if (typeof ticket.patientAge === 'number') {
    return ticket.patientAge >= 75;
  }

  return false;
};

const isScheduledTicket = (ticket: QueueTicketSnapshot): boolean => {
  if (!ticket.isOnTime) {
    return false;
  }

  return hasAppointmentReference(ticket);
};

const buildBadges = (ticket: QueueTicketSnapshot): Badge[] => {
  const badges: Badge[] = [];

  if (ticket.status === 'NEXT') {
    badges.push({ label: 'Sắp gọi', className: 'bg-blue-100 text-blue-700' });
  }

  if (ticket.isOnTime) {
    badges.push({ label: 'Đúng giờ', className: 'bg-green-100 text-green-700' });
  }

  if (ticket.isPregnant) {
    badges.push({ label: 'Mang thai', className: 'bg-pink-100 text-pink-700' });
  }

  if (ticket.isDisabled) {
    badges.push({ label: 'Khuyết tật', className: 'bg-purple-100 text-purple-700' });
  }

  if (ticket.isElderly) {
    badges.push({ label: 'Cao tuổi', className: 'bg-gray-200 text-gray-800' });
  }

  if (ticket.isVIP) {
    badges.push({ label: 'VIP', className: 'bg-yellow-100 text-yellow-700' });
  }

  if (ticket.isEmergency) {
    badges.push({ label: 'Cấp cứu', className: 'bg-red-100 text-red-700' });
  }

  if (isChildFlag(ticket)) {
    badges.push({ label: 'Trẻ em', className: 'bg-indigo-100 text-indigo-700' });
  }

  if (ticket.callCount > 0) {
    badges.push({ label: `Gọi ${ticket.callCount}`, className: 'bg-gray-100 text-gray-700' });
  }

  const appointmentCode = extractAppointmentCode(ticket);
  if (appointmentCode) {
    badges.push({ label: `Hẹn ${appointmentCode}`, className: 'bg-sky-100 text-sky-700' });
  }

  return badges;
};

const QueueTableSection: React.FC<QueueTableSectionProps> = ({
  title,
  tickets,
  orderMap,
  emptyMessage,
  showOrder = true,
}) => {
  return (
    <div className="border border-gray-200 bg-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <span className="text-sm text-gray-500">{tickets.length} bệnh nhân</span>
      </div>
      <div className="overflow-x-auto">
        {tickets.length === 0 ? (
          <div className="px-4 py-6 text-sm text-gray-500">{emptyMessage}</div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {showOrder && (
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    #
                  </th>
                )}
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Mã số
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Họ tên
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Tuổi
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Trạng thái
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Ghi chú
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {tickets.map((ticket) => {
                const order = orderMap.get(ticket.ticketId);
                const badges = buildBadges(ticket);
                return (
                  <tr key={ticket.ticketId} className={rowHighlightClass(ticket.status)}>
                    {showOrder && (
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {order !== undefined ? order : '--'}
                      </td>
                    )}
                    <td className="px-4 py-3 text-sm font-semibold text-gray-900">
                      {ticket.queueNumber}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {ticket.patientName}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {typeof ticket.patientAge === 'number' ? ticket.patientAge : '--'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {statusLabels[ticket.status] || ticket.status}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {badges.length === 0 ? (
                          <span className="text-sm text-gray-400">--</span>
                        ) : (
                          badges.map((badge, badgeIndex) => (
                            <span
                              key={`${ticket.ticketId}-${badge.label}-${badgeIndex}`}
                              className={`inline-flex items-center px-2.5 py-1 text-xs font-medium rounded ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const CounterDashboard: React.FC<CounterDashboardProps> = ({ counter, onBack }) => {
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchQueueSnapshot = useCallback(
    async (options?: { silent?: boolean; showSpinner?: boolean }) => {
      const silent = options?.silent ?? false;
      const showSpinner = options?.showSpinner ?? false;

      if (silent) {
        if (showSpinner) {
          setIsRefreshing(true);
        }
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const data = await apiService.getQueueSnapshot(counter.counterId);
        setSnapshot(data);
        setLastUpdated(new Date().toISOString());
        if (!silent) {
          setError(null);
        }
      } catch (err) {
        console.error('Failed to fetch queue snapshot:', err);
        if (!silent) {
          setError('Không thể tải dữ liệu hàng đợi. Vui lòng thử lại.');
        }
      } finally {
        if (silent) {
          if (showSpinner) {
            setIsRefreshing(false);
          }
        } else {
          setLoading(false);
        }
      }
    },
    [counter.counterId]
  );

  useEffect(() => {
    let isSubscribed = true;
    setWsConnected(false);

    const handleRealtimeUpdate = () => {
      if (isSubscribed) {
        void fetchQueueSnapshot({ silent: true });
      }
    };

    const handleNewTicket = (payload: unknown) => {
      try {
        const obj = (payload || {}) as any;
        const ticket = obj?.data ?? obj; // some servers wrap under data
        if (ticket && (ticket.ticketId || ticket.queueNumber)) {
          console.log('[WS] new_ticket received:', ticket);
        } else {
          console.log('[WS] new_ticket payload:', obj);
        }
      } catch {
        console.log('[WS] new_ticket payload (raw)');
      }
      handleRealtimeUpdate();
    };

    const handleQueuePositionChanges = (payload: unknown) => {
      try {
        const obj = (payload || {}) as any;
        const changes = obj?.changes ?? obj;
        const summary = {
          type: obj?.type,
          currentServing: changes?.currentServing,
          currentNext: changes?.currentNext,
          newCount: Array.isArray(changes?.newPatients) ? changes.newPatients.length : undefined,
          movedCount: Array.isArray(changes?.movedPatients) ? changes.movedPatients.length : undefined,
          removedCount: Array.isArray(changes?.removedPatients) ? changes.removedPatients.length : undefined,
        };
        console.log('[WS] queue_position_changes:', summary);
      } catch {
        console.log('[WS] queue_position_changes payload (raw)');
      }
      handleRealtimeUpdate();
    };

    const handleQueueUpdate = (payload: unknown) => {
      try {
        const obj = (payload || {}) as any;
        const counts = {
          hasCurrent: !!obj?.current,
          queueLength: Array.isArray(obj?.queue) ? obj.queue.length : undefined,
          orderedLength: Array.isArray(obj?.ordered) ? obj.ordered.length : undefined,
        };
        console.log('[WS] queue_update:', counts);
      } catch {
        console.log('[WS] queue_update payload (raw)');
      }
      handleRealtimeUpdate();
    };

    const handleConnect = () => {
      if (!isSubscribed) {
        return;
      }
      websocketService.offQueueUpdate();
      websocketService.offQueuePositionChanges();
      websocketService.offNewTicket();
      websocketService.joinCounter(counter.counterId);
      websocketService.onQueueUpdate(handleQueueUpdate);
      websocketService.onQueuePositionChanges(handleQueuePositionChanges);
      websocketService.onNewTicket(handleNewTicket);
      setWsConnected(true);
    };

    const handleDisconnect = () => {
      if (!isSubscribed) {
        return;
      }
      setWsConnected(false);
    };

    void fetchQueueSnapshot();

    const connectAndSubscribe = async () => {
      try {
        if (!websocketService.isConnected()) {
          await websocketService.connect();
        }

        websocketService.onConnect(handleConnect);
        websocketService.onDisconnect(handleDisconnect);

        if (websocketService.isConnected()) {
          handleConnect();
        }
      } catch (err) {
        console.error('WebSocket connection failed:', err);
        setWsConnected(false);
      }
    };

    connectAndSubscribe();

    return () => {
      isSubscribed = false;
      websocketService.offQueueUpdate();
      websocketService.offQueuePositionChanges();
      websocketService.offNewTicket();
      websocketService.offConnect(handleConnect);
      websocketService.offDisconnect(handleDisconnect);
      websocketService.leaveCounter();
    };
  }, [counter.counterId, fetchQueueSnapshot]);

  const orderMap = useMemo(() => {
    const map = new Map<string, number>();
    if (snapshot?.ordered) {
      snapshot.ordered.forEach((ticket, index) => {
        map.set(ticket.ticketId, index + 1);
      });
    }
    return map;
  }, [snapshot]);

  const categorized = useMemo(() => {
    const priority: QueueTicketSnapshot[] = [];
    const scheduled: QueueTicketSnapshot[] = [];
    const waiting: QueueTicketSnapshot[] = [];

    if (snapshot?.ordered) {
      snapshot.ordered.forEach((ticket) => {
        if (ticket.status === 'SERVING') {
          return;
        }

        if (isPriorityTicket(ticket)) {
          priority.push(ticket);
          return;
        }

        if (isScheduledTicket(ticket)) {
          scheduled.push(ticket);
          return;
        }

        waiting.push(ticket);
      });
    }

    return { priority, scheduled, waiting };
  }, [snapshot]);

  const currentList = useMemo(() => {
    if (snapshot?.current) {
      return [snapshot.current];
    }
    return [];
  }, [snapshot]);

  const handleManualRefresh = () => {
    void fetchQueueSnapshot({ silent: true, showSpinner: true });
  };

  const formatUpdatedAt = useMemo(() => {
    if (!lastUpdated) {
      return null;
    }

    try {
      const date = new Date(lastUpdated);
      return date.toLocaleString();
    } catch {
      return lastUpdated;
    }
  }, [lastUpdated]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-gray-900" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Đang tải dữ liệu hàng đợi...</h2>
          <p className="text-gray-600">Vui lòng chờ trong giây lát</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="max-w-md w-full text-center space-y-6">
          <h2 className="text-2xl font-semibold text-gray-900">Không thể tải dữ liệu</h2>
          <p className="text-gray-600">{error}</p>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => fetchQueueSnapshot({ silent: false })}
              className="w-full bg-gray-900 text-white px-6 py-3 font-semibold hover:bg-gray-800 transition-colors"
            >
              Thử lại
            </button>
            <button
              onClick={onBack}
              className="w-full border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-50 transition-colors"
            >
              ← Quay lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white p-8 space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <button
            onClick={onBack}
            className="mb-4 inline-flex items-center text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            ← Quay lại danh sách quầy
          </button>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{counter.counterName}</h1>
          <p className="text-lg text-gray-600">{counter.counterCode} · {counter.location}</p>
        </div>
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <span
              className={`inline-flex h-2 w-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`}
            />
            <span>{wsConnected ? 'Realtime đang hoạt động' : 'Realtime tạm ngắt'}</span>
          </div>
          {formatUpdatedAt && (
            <div className="text-sm text-gray-500">Cập nhật: {formatUpdatedAt}</div>
          )}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className={`inline-flex items-center gap-2 border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors ${
              isRefreshing ? 'cursor-not-allowed opacity-70' : 'hover:bg-gray-50'
            }`}
          >
            {isRefreshing ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-transparent" />
            ) : (
              <span className="text-base">⟳</span>
            )}
            Làm mới
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <QueueTableSection
            title="Đang phục vụ"
            tickets={currentList}
            orderMap={orderMap}
            emptyMessage="Chưa có bệnh nhân nào đang phục vụ"
            showOrder={false}
          />

          <QueueTableSection
            title="Danh sách chờ"
            tickets={categorized.waiting}
            orderMap={orderMap}
            emptyMessage="Không có bệnh nhân trong danh sách chờ"
          />
        </div>

        <div className="space-y-6">
          <QueueTableSection
            title="Ưu tiên"
            tickets={categorized.priority}
            orderMap={orderMap}
            emptyMessage="Không có bệnh nhân ưu tiên"
          />

          <QueueTableSection
            title="Hẹn trước"
            tickets={categorized.scheduled}
            orderMap={orderMap}
            emptyMessage="Không có bệnh nhân hẹn trước đúng giờ"
          />
        </div>
      </div>
    </div>
  );
};

export default CounterDashboard;
