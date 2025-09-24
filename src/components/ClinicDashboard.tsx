// Clinic Dashboard Component (Placeholder)

import React from 'react';

interface ClinicDashboardProps {
  onBack: () => void;
}

const ClinicDashboard: React.FC<ClinicDashboardProps> = ({ onBack }) => {
  return (
    <div className="min-h-screen bg-white p-6">
      <div className="w-full">
        {/* Header */}
        <div className="border-b border-gray-200 pb-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 mb-2">
                Phòng Khám Dashboard
              </h1>
              <p className="text-xl text-gray-600">
                Quản lý bệnh nhân trong phòng khám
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

        {/* Coming Soon */}
        <div className="text-center py-16">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">
            Tính năng đang phát triển
          </h2>
          <p className="text-xl text-gray-600 mb-8">
            Dashboard phòng khám sẽ sớm được cập nhật
          </p>
          <div className="border border-gray-200 p-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Tính năng dự kiến:
            </h3>
            <ul className="text-gray-700 space-y-2 text-left">
              <li>• Xem danh sách bệnh nhân</li>
              <li>• Cập nhật trạng thái khám</li>
              <li>• Hoàn thành khám bệnh</li>
              <li>• Quản lý lịch trình</li>
              <li>• Tích hợp với hệ thống routing</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClinicDashboard;
