// Counter Selection Component

import React, { useState, useEffect } from 'react';
import { Counter } from '../types';
import { apiService } from '../services/api';

interface CounterSelectionProps {
  onSelectCounter: (counter: Counter) => void;
  onBack: () => void;
}

const CounterSelection: React.FC<CounterSelectionProps> = ({ onSelectCounter, onBack }) => {
  const [counters, setCounters] = useState<Counter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCounters();
  }, []);

  const loadCounters = async () => {
    try {
      setLoading(true);
      setError(null);
      const counterList = await apiService.getCounters();
      setCounters(counterList ?? []);
    } catch (err) {
      console.error('Failed to load counters:', err);
      setError('Không thể tải danh sách quầy. Vui lòng kiểm tra kết nối server.');
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    loadCounters();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Đang tải danh sách quầy...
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
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Lỗi kết nối
          </h2>
          <p className="text-gray-600 mb-6">
            {error}
          </p>
          <div className="space-y-3">
            <button
              onClick={handleRetry}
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
    <div className="min-h-screen bg-white p-8">
      <div className="w-full">
        {/* Header */}
        <div className="border-b border-gray-200 pb-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 mb-2">
                Chọn Quầy Tiếp Nhận
              </h1>
              <p className="text-xl text-gray-600">
                Chọn quầy để bắt đầu quản lý hàng đợi
              </p>
            </div>
            <button
              onClick={onBack}
              className="border border-gray-300 px-6 py-3 text-gray-700 hover:bg-gray-50 transition-colors"
            >
              ← Quay lại
            </button>
          </div>
        </div>

        {/* Counters Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {counters.map((counter) => (
            <div
              key={counter.counterId}
              className="border border-gray-200 p-6 cursor-pointer hover:border-gray-400 transition-colors"
              onClick={() => onSelectCounter(counter)}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="text-2xl font-bold text-gray-900">
                  {counter.counterCode}
                </div>
              </div>
              
              <h3 className="text-xl font-semibold text-gray-900 mb-3">
                {counter.counterName}
              </h3>
              
              <p className="text-gray-600 mb-4">
                {counter.location}
              </p>
              
              <div className="text-sm text-gray-500">
                Click để chọn
              </div>
            </div>
          ))}
        </div>

        {counters.length === 0 && (
          <div className="text-center py-16">
            <h2 className="text-xl font-semibold text-gray-700 mb-2">
              Không có quầy nào
            </h2>
            <p className="text-gray-500">
              Hiện tại không có quầy tiếp nhận nào được cấu hình
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CounterSelection;
