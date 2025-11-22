// Kiosk Screen Component

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiService } from '../services/api';
import { TakeNumberRequest, TakeNumberResponse } from '../types';
import { BrowserQRCodeReader } from '@zxing/browser';

interface KioskScreenProps {
  onBack: () => void;
}

const KioskScreen: React.FC<KioskScreenProps> = ({ onBack }) => {
  const [formData, setFormData] = useState<TakeNumberRequest>({
    isPregnant: false,
    isDisabled: false,
    isElderly: false,
    isVIP: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TakeNumberResponse | null>(null);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [birthYear, setBirthYear] = useState<number | undefined>(currentYear - 18);

  // QR Scanner
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const codeReaderRef = useRef<any>(null);
  const scannerControlsRef = useRef<any>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scannerStatus, setScannerStatus] = useState<string>('');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const hasSubmittedRef = useRef<boolean>(false);
  const lastCodeRef = useRef<string | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const scanningActiveRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);

  // Confirm priority options after QR detection
  const [showConfirm, setShowConfirm] = useState<boolean>(false);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [confirmIsPregnant, setConfirmIsPregnant] = useState<boolean>(false);
  const [confirmIsDisabled, setConfirmIsDisabled] = useState<boolean>(false);

  const updateField = (field: keyof TakeNumberRequest, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const setGender = (gender: 'MALE' | 'FEMALE' | 'OTHER' | undefined) => {
    updateField('patientGender', gender as any);
    // Nếu chọn Nam thì bỏ chọn mang thai
    if (gender === 'MALE') {
      updateField('isPregnant', false);
    }
  };

  const handlePregnantChange = (checked: boolean) => {
    // Nếu đang là "Khác" mà chọn mang thai thì tự động đổi thành Nữ
    if (checked && formData.patientGender === 'OTHER') {
      setGender('FEMALE');
    }
    updateField('isPregnant', checked);
  };

  const handleBirthYearChange = (year: number | undefined) => {
    setBirthYear(year);
    if (year) {
      const age = Math.max(0, currentYear - year);
      updateField('patientAge', age);
    } else {
      updateField('patientAge', undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      const res = await apiService.takeNumber(formData);
      setResult(res);
    } catch (err: any) {
      // Extract detailed error message
      let errorMsg = 'Không thể bốc số. Vui lòng thử lại.';
      if (err?.message) {
        errorMsg = err.message;
      } else if (err?.status) {
        errorMsg = `Lỗi ${err.status}: ${err.statusText || 'Không thể kết nối đến server'}`;
      } else if (typeof err === 'string') {
        errorMsg = err;
      }
      setError(errorMsg);
      console.error('Take number error:', err);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({ isPregnant: false, isDisabled: false, isElderly: false, isVIP: false });
    setResult(null);
    setError(null);
    setGender(undefined);
    setBirthYear(currentYear - 18);
  };

  // Auto-submit when a valid QR found
  const submitWithCode = async (codeText: string, overrides?: Partial<TakeNumberRequest>) => {
    if (!codeText) return;
    const text = codeText.toString().trim();

    let payload: TakeNumberRequest | null = null;
    if (text.startsWith('PR-')) {
      payload = { ...formData, patientProfileCode: text, appointmentCode: undefined };
    } else if (text.startsWith('APT-')) {
      payload = { ...formData, appointmentCode: text, patientProfileCode: undefined };
    }
    if (!payload) return;

    if (hasSubmittedRef.current || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    hasSubmittedRef.current = true;

    try {
      setLoading(true);
      setError(null);
      const res = await apiService.takeNumber({
        ...payload,
        ...(overrides || {}),
      });
      stopScanner();
      setResult(res);
    } catch (err: any) {
      // Extract detailed error message
      let errorMsg = 'Không thể bốc số từ QR.';
      if (err?.message) {
        errorMsg = err.message;
      } else if (err?.status) {
        errorMsg = `Lỗi ${err.status}: ${err.statusText || 'Không thể kết nối đến server'}`;
      } else if (typeof err === 'string') {
        errorMsg = err;
      }
      setError(errorMsg);
      console.error('Take number from QR error:', err);
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const startScanner = async () => {
    try {
      if (scanningActiveRef.current) return; // prevent parallel decoders
      // ensure no dangling sessions
      stopScanner();
      setScannerError(null);
      setScannerStatus('Đang khởi tạo camera...');
      if (!codeReaderRef.current) {
        codeReaderRef.current = new BrowserQRCodeReader();
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter(d => d.kind === 'videoinput');
      setVideoDevices(cams);
      const deviceId = selectedDeviceId || cams[0]?.deviceId;
      if (!cams || cams.length === 0 || !deviceId) {
        setScannerError('Không tìm thấy camera.');
        setScannerStatus('');
        return;
      }
      const videoElem = videoRef.current;
      if (!videoElem) return;
      setScannerStatus('Camera đã bật. Đang quét...');
      scanningActiveRef.current = true;
      await codeReaderRef.current.decodeFromVideoDevice(deviceId, videoElem, (result: any, err: any, controls: any) => {
        if (controls && !scannerControlsRef.current) {
          scannerControlsRef.current = controls;
        }
        if (result?.getText) {
          const text = (result.getText() || '').toString().trim();
          const now = Date.now();
          if (text === lastCodeRef.current && now - lastScanTimeRef.current < 3000) {
            return;
          }
          if (text.startsWith('PR-') || text.startsWith('APT-')) {
            lastCodeRef.current = text;
            lastScanTimeRef.current = now;
            if (hasSubmittedRef.current || isSubmittingRef.current) return;
            try { scannerControlsRef.current?.stop?.(); } catch {}
            scanningActiveRef.current = false;
            // Ask user for priority info before submit
            setPendingCode(text);
            setConfirmIsPregnant(false);
            setConfirmIsDisabled(false);
            setShowConfirm(true);
          }
        }
        if (err && (err as any).name === 'NotFoundException') {
          // ignore
        }
      });
    } catch (e: any) {
      setScannerError(e?.message || 'Không thể khởi tạo camera.');
      setScannerStatus('');
    }
  };

  const stopScanner = () => {
    try {
      scannerControlsRef.current?.stop?.();
      (codeReaderRef.current as any)?.reset?.();
      const stream = (videoRef.current?.srcObject as any) as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach((t: MediaStreamTrack) => {
          try { t.stop(); } catch {}
        });
      }
      if (videoRef.current) {
        // @ts-ignore
        videoRef.current.srcObject = null;
      }
      setScannerStatus('Đã tắt camera');
      scanningActiveRef.current = false;
    } catch {}
  };

  useEffect(() => {
    if (!result) {
      hasSubmittedRef.current = false;
      lastCodeRef.current = null;
      lastScanTimeRef.current = 0;
      isSubmittingRef.current = false;
      // Tự động bật scanner khi component mount
      startScanner();
    }
    return () => {
      stopScanner();
    };
  }, [result, selectedDeviceId]);

  // Tự động bật scanner khi component mount lần đầu
  useEffect(() => {
    if (!result && !scanningActiveRef.current) {
      startScanner();
    }
  }, []);

  // Tính tuổi mặc định khi component mount
  useEffect(() => {
    if (birthYear && !formData.patientAge) {
      const age = Math.max(0, currentYear - birthYear);
      updateField('patientAge', age);
    }
  }, [birthYear, currentYear]);

  if (loading) {
    return (
      <div className="h-screen bg-white flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Đang xử lý...</h2>
          <p className="text-gray-600">Vui lòng chờ trong giây lát</p>
        </div>
      </div>
    );
  }

  if (result) {
    const t = result.ticket;
    // Auto print or save PDF, then do not keep this screen around
    (async () => {
      try {
        const html = `<!doctype html><html><head><meta charset="utf-8"/><style>
          body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:24px}
          .title{font-size:24px;font-weight:800;margin-bottom:12px}
          .code{font-size:40px;font-weight:900;margin-bottom:4px}
          .label{color:#555}
          .row{display:flex;gap:24px;flex-wrap:wrap}
          .cell{min-width:220px;margin:6px 0}
        </style></head><body>
        <div class="title">PHIẾU KHÁM BỆNH</div>
        <div class="code">${t.queueNumber}</div>
        <div class="row">
          <div class="cell"><span class="label">Tên:</span> ${t.patientName}</div>
          <div class="cell"><span class="label">Tuổi:</span> ${t.patientAge}</div>
          <div class="cell"><span class="label">Quầy:</span> ${t.counterCode} - ${t.counterName}</div>
          <div class="cell"><span class="label">Chờ ước tính:</span> ${t.estimatedWaitTime} phút</div>
          <div class="cell"><span class="label">Ưu tiên:</span> ${t.priorityLevel}</div>
          <div class="cell"><span class="label">Giờ nhận:</span> ${new Date(t.assignedAt).toLocaleTimeString()}</div>
        </div>
        </body></html>`;
        await window.kiosk?.printOrSaveTicket?.(html);
        // Auto reset to kiosk form for next patient
        setTimeout(() => {
          try { resetForm(); } catch {}
        }, 200);
      } catch {}
    })();
    return (
      <div className="h-screen bg-white overflow-hidden p-4">
        <div className="h-full w-full flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Kiosk Bốc Số</h1>
              <p className="text-base text-gray-600">Bốc số thành công</p>
            </div>
            <button onClick={onBack} className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 transition-colors">← Trang chính</button>
          </div>

          <div className="flex-1 flex items-stretch gap-4 pt-4">
            <div className="flex-1 border border-gray-200 p-6 flex flex-col justify-center">
              <div className="text-center">
                <div className="text-5xl font-extrabold text-gray-900 tracking-wide mb-2">{t.queueNumber}</div>
                <div className="text-lg text-gray-700 mb-6">Mã khám</div>
                <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-gray-800 text-base">
                  <div><span className="font-semibold">Tên:</span> {t.patientName}</div>
                  <div><span className="font-semibold">Tuổi:</span> {t.patientAge}</div>
                  <div><span className="font-semibold">Quầy:</span> {t.counterCode} - {t.counterName}</div>
                  <div><span className="font-semibold">Chờ ước tính:</span> {t.estimatedWaitTime} phút</div>
                  <div><span className="font-semibold">Ưu tiên:</span> {t.priorityLevel}</div>
                  <div><span className="font-semibold">Giờ nhận:</span> {new Date(t.assignedAt).toLocaleTimeString()}</div>
                </div>
                <div className="mt-6 flex justify-center gap-3">
                  <button onClick={() => { resetForm(); }} className="bg-gray-900 text-white px-5 py-2 font-semibold hover:bg-gray-800 transition-colors">Bốc số khác</button>
                  <button onClick={() => { onBack(); }} className="border border-gray-300 px-5 py-2 text-gray-700 hover:bg-gray-50 transition-colors">Về trang chính</button>
                </div>
              </div>
            </div>

            <div className="w-80 border border-gray-200 p-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Lưu ý</h3>
              <ul className="text-sm text-gray-600 space-y-2">
                <li>• Vui lòng chờ tại khu vực {t.counterCode}</li>
                <li>• Khi tới lượt sẽ có màn hình gọi</li>
                <li>• Giữ gìn trật tự và nghe hướng dẫn</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex flex-col overflow-hidden">
      <style>{`
        @keyframes scanLine {
          0% {
            top: -2px;
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            top: calc(100% + 2px);
            opacity: 0;
          }
        }
      `}</style>
      <div className="flex-1 flex flex-col p-6 gap-4 overflow-hidden">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Kiosk Bốc Số</h1>
              <p className="text-base text-gray-600">Bệnh nhân tự thao tác để lấy số</p>
            </div>
            <button 
              onClick={onBack} 
              className="px-5 py-2 border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-all shadow-sm"
            >
              ← Trang chính
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded-lg shadow-sm flex-shrink-0">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3 flex-1">
                <p className="text-sm font-medium">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Main Content - Grid layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 overflow-hidden">
          {/* Left: Form panel */}
          <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-y-auto">
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Thông tin cơ bản */}
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-3 pb-2 border-b border-gray-200">Thông tin bệnh nhân</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Tên bệnh nhân *</label>
                    <input 
                      className="w-full border-2 border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all" 
                      value={formData.patientName || ''} 
                      onChange={e => updateField('patientName', e.target.value)} 
                      placeholder="VD: Nguyễn Văn A" 
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Số điện thoại</label>
                    <input 
                      className="w-full border-2 border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all" 
                      value={formData.patientPhone || ''} 
                      onChange={e => updateField('patientPhone', e.target.value)} 
                      placeholder="VD: 0123456789" 
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Năm sinh</label>
                    <div className="space-y-2">
                      <div className="flex items-center gap-4">
                        <input 
                          type="range" 
                          min={currentYear - 100} 
                          max={currentYear} 
                          value={birthYear ?? currentYear - 18} 
                          onChange={e => handleBirthYearChange(parseInt(e.target.value, 10))} 
                          className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-gray-900"
                        />
                        <div className="w-20 text-right text-base font-semibold text-gray-900 bg-gray-100 px-3 py-1 rounded">{birthYear ?? '-'}</div>
                      </div>
                      <div className="text-sm text-gray-600">Tuổi: <span className="font-semibold">{formData.patientAge ?? '-'}</span></div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Giới tính</label>
                    <div className="flex items-center gap-6 pt-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="gender" 
                          checked={formData.patientGender === 'MALE'} 
                          onChange={() => setGender('MALE')}
                          className="w-4 h-4 text-gray-900 focus:ring-gray-900"
                        />
                        <span className="text-sm font-medium">Nam</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="gender" 
                          checked={formData.patientGender === 'FEMALE'} 
                          onChange={() => setGender('FEMALE')}
                          className="w-4 h-4 text-gray-900 focus:ring-gray-900"
                        />
                        <span className="text-sm font-medium">Nữ</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input 
                          type="radio" 
                          name="gender" 
                          checked={formData.patientGender === 'OTHER'} 
                          onChange={() => setGender('OTHER')}
                          className="w-4 h-4 text-gray-900 focus:ring-gray-900"
                        />
                        <span className="text-sm font-medium">Khác</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ưu tiên */}
              <div className="pt-3 border-t border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Tùy chọn ưu tiên</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className={`inline-flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${formData.isPregnant ? 'border-pink-300 bg-pink-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input 
                      type="checkbox" 
                      checked={!!formData.isPregnant} 
                      onChange={e => handlePregnantChange(e.target.checked)}
                      disabled={formData.patientGender === 'MALE'}
                      className="w-5 h-5 text-pink-600 focus:ring-pink-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    <span className={`text-sm font-medium ${formData.patientGender === 'MALE' ? 'text-gray-400' : 'text-gray-700'}`}>
                      Mang thai
                    </span>
                  </label>
                  <label className={`inline-flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${formData.isDisabled ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input 
                      type="checkbox" 
                      checked={!!formData.isDisabled} 
                      onChange={e => updateField('isDisabled', e.target.checked)}
                      className="w-5 h-5 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Khuyết tật</span>
                  </label>
                  <label className={`inline-flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${formData.isElderly ? 'border-amber-300 bg-amber-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input 
                      type="checkbox" 
                      checked={!!formData.isElderly} 
                      onChange={e => updateField('isElderly', e.target.checked)}
                      className="w-5 h-5 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Người cao tuổi</span>
                  </label>
                  <label className={`inline-flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${formData.isVIP ? 'border-purple-300 bg-purple-50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input 
                      type="checkbox" 
                      checked={!!formData.isVIP} 
                      onChange={e => updateField('isVIP', e.target.checked)}
                      className="w-5 h-5 text-purple-600 focus:ring-purple-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Khám dịch vụ</span>
                  </label>
                </div>
                {formData.patientGender === 'MALE' && (
                  <p className="text-xs text-gray-500 mt-2">* Không thể chọn "Mang thai" khi giới tính là Nam</p>
                )}
              </div>

              {/* Ghi chú */}
              <div>
                <label className="block text-gray-700 mb-2 text-sm font-medium">Ghi chú</label>
                <textarea 
                  className="w-full border-2 border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all resize-none" 
                  rows={3} 
                  value={formData.notes || ''} 
                  onChange={e => updateField('notes', e.target.value)} 
                  placeholder="VD: Khám tim mạch, tái khám..." 
                />
              </div>

              {/* Tùy chọn khác */}
              <div className="pt-3 border-t border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Thông tin bổ sung</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Mã hồ sơ</label>
                    <input 
                      className="w-full border-2 border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all font-mono text-sm" 
                      value={formData.patientProfileCode || ''} 
                      onChange={e => updateField('patientProfileCode', e.target.value)} 
                      placeholder="VD: PR-12345" 
                    />
                  </div>
                  <div>
                    <label className="block text-gray-700 mb-2 text-sm font-medium">Mã lịch khám</label>
                    <input 
                      className="w-full border-2 border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all font-mono text-sm" 
                      value={formData.appointmentCode || ''} 
                      onChange={e => updateField('appointmentCode', e.target.value)} 
                      placeholder="VD: APT-67890" 
                    />
                  </div>
                </div>
              </div>

              {/* Submit buttons */}
              <div className="pt-3 border-t border-gray-200 flex gap-3">
                <button 
                  type="submit" 
                  className="flex-1 bg-gray-900 text-white px-5 py-3 font-bold text-base rounded-lg hover:bg-gray-800 transition-all shadow-lg hover:shadow-xl"
                >
                  Bốc số
                </button>
                <button 
                  type="button" 
                  onClick={resetForm} 
                  className="px-5 py-3 border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-all"
                >
                  Làm mới
                </button>
              </div>
            </form>
          </div>

          {/* Right: Camera Scanner panel */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 flex flex-col overflow-hidden">
            <h3 className="text-lg font-bold text-gray-900 mb-3 flex-shrink-0">Quét mã QR</h3>
            <div className="flex-1 relative bg-black rounded-lg overflow-hidden mb-3 min-h-0">
              <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" muted playsInline autoPlay />
              {/* Overlay with red frame */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center py-8">
                {/* Center square with big shadow to dim outside */}
                <div className="relative w-64 h-64 shadow-[0_0_0_200vmax_rgba(0,0,0,0.5)]">
                  {/* Four red corner brackets */}
                  <div className="absolute top-0 left-0 w-14 h-14 border-t-4 border-l-4 border-red-500" />
                  <div className="absolute top-0 right-0 w-14 h-14 border-t-4 border-r-4 border-red-500" />
                  <div className="absolute bottom-0 left-0 w-14 h-14 border-b-4 border-l-4 border-red-500" />
                  <div className="absolute bottom-0 right-0 w-14 h-14 border-b-4 border-r-4 border-red-500" />
                  {/* Scanning line animation - only inside the red frame */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <div 
                      className="absolute left-0 right-0 h-1 bg-gradient-to-b from-transparent via-red-500 to-transparent shadow-[0_0_15px_rgba(239,68,68,1)]"
                      style={{
                        animation: 'scanLine 2s ease-in-out infinite',
                        top: '-2px',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
            {scannerError && (
              <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-2 rounded mb-2 text-xs flex-shrink-0">
                {scannerError}
              </div>
            )}
            {scannerStatus && !scannerError && (
              <div className="bg-blue-50 border-l-4 border-blue-500 text-blue-700 p-2 rounded mb-2 text-xs flex-shrink-0">
                {scannerStatus}
              </div>
            )}
            <div className="text-xs text-gray-600 mb-2 leading-relaxed flex-shrink-0">
              Đưa mã QR vào khung. Hệ thống sẽ tự nhận <span className="font-semibold">PR-</span> (mã hồ sơ) hoặc <span className="font-semibold">APT-</span> (mã lịch khám) và bốc số ngay.
            </div>
            {videoDevices.length > 1 && (
              <select 
                className="w-full border-2 border-gray-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent flex-shrink-0"
                value={selectedDeviceId} 
                onChange={e => setSelectedDeviceId(e.target.value || undefined)}
              >
                {videoDevices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(-4)}`}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Confirm priority modal */}
        {showConfirm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl border border-gray-200 p-6 w-[560px]">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">Xác nhận thông tin ưu tiên</h3>
              <p className="text-sm text-gray-600 mb-6">Vui lòng xác nhận các tuỳ chọn ưu tiên (nếu có):</p>
              <div className="space-y-3 mb-6">
                <label className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${confirmIsPregnant ? 'border-pink-300 bg-pink-50' : 'border-gray-200 hover:border-gray-300'} ${formData.patientGender === 'MALE' ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <input 
                    type="checkbox" 
                    checked={confirmIsPregnant} 
                    onChange={e => {
                      const checked = e.target.checked;
                      if (checked && formData.patientGender === 'OTHER') {
                        setGender('FEMALE');
                      }
                      setConfirmIsPregnant(checked);
                    }}
                    disabled={formData.patientGender === 'MALE'}
                    className="w-5 h-5 text-pink-600 focus:ring-pink-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                  <span className={`text-sm font-medium ${formData.patientGender === 'MALE' ? 'text-gray-400' : 'text-gray-700'}`}>
                    Mang thai
                  </span>
                </label>
                <label className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${confirmIsDisabled ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <input 
                    type="checkbox" 
                    checked={confirmIsDisabled} 
                    onChange={e => setConfirmIsDisabled(e.target.checked)}
                    className="w-5 h-5 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">Khuyết tật</span>
                </label>
              </div>
              {formData.patientGender === 'MALE' && (
                <p className="text-xs text-gray-500 mb-4">* Không thể chọn "Mang thai" khi giới tính là Nam</p>
              )}
              <div className="flex justify-end gap-3">
                <button 
                  className="px-6 py-3 border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-all" 
                  onClick={() => { setShowConfirm(false); setPendingCode(null); setScannerStatus('Đang quét...'); startScanner(); }}
                >
                  Hủy
                </button>
                <button 
                  className="px-6 py-3 bg-gray-900 text-white font-bold rounded-lg hover:bg-gray-800 transition-all shadow-lg" 
                  onClick={() => {
                    const code = pendingCode;
                    setShowConfirm(false);
                    if (code) {
                      submitWithCode(code, {
                        isPregnant: confirmIsPregnant,
                        isDisabled: confirmIsDisabled,
                      });
                    }
                  }}
                >
                  Tiếp tục bốc số
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default KioskScreen;


