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
  const [birthYear, setBirthYear] = useState<number | undefined>(undefined);
  const currentYear = useMemo(() => new Date().getFullYear(), []);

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
      setError(err?.message || 'Không thể bốc số. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({ isPregnant: false, isDisabled: false, isElderly: false, isVIP: false });
    setResult(null);
    setError(null);
    setGender(undefined);
    setBirthYear(undefined);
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
      setError(err?.message || 'Không thể bốc số từ QR.');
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
      startScanner();
    }
    return () => {
      stopScanner();
    };
  }, [result, selectedDeviceId]);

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
    <div className="h-screen bg-white overflow-hidden p-4">
      <div className="h-full w-full flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-gray-200">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Kiosk Bốc Số</h1>
            <p className="text-base text-gray-600">Bệnh nhân tự thao tác để lấy số</p>
          </div>
          <button onClick={onBack} className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 transition-colors">← Trang chính</button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-3 mt-3">{error}</div>
        )}

        <div className="flex-1 flex items-stretch gap-4 pt-4">
          {/* Left: Form panel */}
          <div className="flex-1 border border-gray-200 p-4">
            <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <h2 className="text-xl font-semibold text-gray-900">Thông tin bệnh nhân</h2>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 text-sm">Tên bệnh nhân</label>
                <input className="w-full border border-gray-300 px-3 py-2" value={formData.patientName || ''} onChange={e => updateField('patientName', e.target.value)} placeholder="VD: Nguyễn Văn A" />
              </div>
              <div>
                <label className="block text-gray-700 mb-1 text-sm">Số điện thoại</label>
                <input className="w-full border border-gray-300 px-3 py-2" value={formData.patientPhone || ''} onChange={e => updateField('patientPhone', e.target.value)} placeholder="VD: 0123456789" />
              </div>
              <div>
                <label className="block text-gray-700 mb-1 text-sm">Năm sinh</label>
                <div className="flex items-center gap-3">
                  <input type="range" min={currentYear - 100} max={currentYear} value={birthYear ?? currentYear - 30} onChange={e => handleBirthYearChange(parseInt(e.target.value, 10))} className="flex-1" />
                  <div className="w-24 text-right text-sm text-gray-700">{birthYear ?? '-'}</div>
                </div>
                <div className="text-xs text-gray-500 mt-1">Tuổi: {formData.patientAge ?? '-'}</div>
              </div>

              <div className="col-span-2">
                <label className="block text-gray-700 mb-1 text-sm">Giới tính</label>
                <div className="flex items-center gap-6">
                  <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.patientGender === 'MALE'} onChange={() => setGender(formData.patientGender === 'MALE' ? undefined : 'MALE')} /> Nam</label>
                  <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.patientGender === 'FEMALE'} onChange={() => setGender(formData.patientGender === 'FEMALE' ? undefined : 'FEMALE')} /> Nữ</label>
                  <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.patientGender === 'OTHER'} onChange={() => setGender(formData.patientGender === 'OTHER' ? undefined : 'OTHER')} /> Khác</label>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={!!formData.isPregnant} onChange={e => updateField('isPregnant', e.target.checked)} /> Mang thai</label>
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={!!formData.isDisabled} onChange={e => updateField('isDisabled', e.target.checked)} /> Khuyết tật</label>
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={!!formData.isElderly} onChange={e => updateField('isElderly', e.target.checked)} /> Người cao tuổi</label>
              </div>

              <div className="col-span-2">
                <label className="block text-gray-700 mb-1 text-sm">Ghi chú</label>
                <textarea className="w-full border border-gray-300 px-3 py-2" rows={2} value={formData.notes || ''} onChange={e => updateField('notes', e.target.value)} placeholder="VD: Khám tim mạch" />
              </div>

              <div className="col-span-2 pt-1 border-t border-gray-200">
                <h2 className="text-xl font-semibold text-gray-900 mt-2">Tùy chọn khác</h2>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 text-sm">Mã hồ sơ</label>
                <input className="w-full border border-gray-300 px-3 py-2" value={formData.patientProfileCode || ''} onChange={e => updateField('patientProfileCode', e.target.value)} placeholder="VD: PR-12345" />
              </div>
              <div>
                <label className="block text-gray-700 mb-1 text-sm">Mã lịch khám</label>
                <input className="w-full border border-gray-300 px-3 py-2" value={formData.appointmentCode || ''} onChange={e => updateField('appointmentCode', e.target.value)} placeholder="VD: APT-67890" />
              </div>
              <div className="col-span-2 border border-gray-200 p-3">
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={!!formData.isVIP} onChange={e => updateField('isVIP', e.target.checked)} /> Khám VIP</label>
              </div>

              <div className="col-span-2 mt-1 flex gap-3">
                <button type="submit" className="bg-gray-900 text-white px-5 py-2 font-semibold hover:bg-gray-800 transition-colors">Bốc số</button>
                <button type="button" onClick={resetForm} className="border border-gray-300 px-5 py-2 text-gray-700 hover:bg-gray-50 transition-colors">Làm mới</button>
              </div>
            </form>
          </div>

          {/* Right: Camera Scanner panel */}
          <div className="w-96 border border-gray-200 p-4 flex flex-col">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Quét mã QR</h3>
            <div className="relative aspect-[4/3] bg-black overflow-hidden">
              <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" muted playsInline />
              <div className="absolute inset-0 border-2 border-white/50 pointer-events-none" />
            </div>
            {scannerError && (
              <div className="text-xs text-red-600 mt-2">{scannerError}</div>
            )}
            {scannerStatus && !scannerError && (
              <div className="text-xs text-gray-600 mt-2">{scannerStatus}</div>
            )}
            <div className="text-xs text-gray-600 mt-2">
              Đưa mã QR vào khung. Hệ thống sẽ tự nhận PR- (mã hồ sơ) hoặc APT- (mã lịch khám) và bốc số ngay.
            </div>
            <div className="mt-2 flex flex-col gap-2">
              {videoDevices.length > 1 && (
                <select className="border border-gray-300 px-2 py-1 text-sm" value={selectedDeviceId} onChange={e => setSelectedDeviceId(e.target.value || undefined)}>
                  {videoDevices.map(d => (
                    <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(-4)}`}</option>
                  ))}
                </select>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={startScanner} className="border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50">Bật camera</button>
                <button type="button" onClick={stopScanner} className="border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50">Tắt camera</button>
              </div>
            </div>
          </div>
        </div>

        {/* Confirm priority modal */}
        {showConfirm && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
            <div className="bg-white p-6 w-[520px] border border-gray-200">
              <h3 className="text-xl font-semibold text-gray-900 mb-4">Xác nhận thông tin ưu tiên</h3>
              <p className="text-sm text-gray-600 mb-4">Vui lòng xác nhận các tuỳ chọn ưu tiên (nếu có):</p>
              <div className="flex items-center gap-6 mb-4">
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmIsPregnant} onChange={e => setConfirmIsPregnant(e.target.checked)} /> Mang thai</label>
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmIsDisabled} onChange={e => setConfirmIsDisabled(e.target.checked)} /> Khuyết tật</label>
              </div>
              <div className="flex justify-end gap-2">
                <button className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50" onClick={() => { setShowConfirm(false); setPendingCode(null); setScannerStatus('Đang quét...'); startScanner(); }}>Hủy</button>
                <button className="bg-gray-900 text-white px-4 py-2 font-semibold hover:bg-gray-800" onClick={() => {
                  const code = pendingCode;
                  setShowConfirm(false);
                  if (code) {
                    submitWithCode(code, {
                      isPregnant: confirmIsPregnant,
                      isDisabled: confirmIsDisabled,
                    });
                  }
                }}>Tiếp tục bốc số</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default KioskScreen;


