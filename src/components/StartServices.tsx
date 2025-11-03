// Start Services Confirmation View

import React, { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import { apiService } from '../services/api';
import { PendingServicesResponse, StartServiceRequestItem, StartServicesResponse } from '../types';
import csvcImg from '../assets/csvc.jpg';

interface StartServicesProps {
  onBack: () => void;
}

const StartServices: React.FC<StartServicesProps> = ({ onBack }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const codeReaderRef = useRef<any>(null);
  const scannerControlsRef = useRef<any>(null);
  const [scannerStatus, setScannerStatus] = useState<string>('');
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scanningActiveRef = useRef<boolean>(false);
  const lastCodeRef = useRef<string | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const isProcessingRef = useRef<boolean>(false);
  const hasDetectedRef = useRef<boolean>(false);
  const didInitRef = useRef<boolean>(false);

  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingServicesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [startResult, setStartResult] = useState<StartServicesResponse | null>(null);
  const [showPendingModal, setShowPendingModal] = useState<boolean>(false);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [showErrorModal, setShowErrorModal] = useState<string | null>(null);

  const startScanner = async () => {
    try {
      if (scanningActiveRef.current) return;
      setScannerError(null);
      setScannerStatus('Đang mở camera...');
      if (!codeReaderRef.current) {
        codeReaderRef.current = new BrowserQRCodeReader();
      }
      const videoElem = videoRef.current;
      if (!videoElem) return;

      // 1) Request permission and warm up camera stream
      let chosenDeviceId: string | undefined = undefined;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        // @ts-ignore
        videoElem.srcObject = stream;
        await videoElem.play().catch(() => {});
        // 2) Enumerate devices after permission granted and pick first videoinput
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videos = devices.filter(d => d.kind === 'videoinput');
        if (videos.length > 0) {
          chosenDeviceId = videos[0].deviceId;
        }
      } catch (permErr: any) {
        // If permission prompts fail here, zxing may still prompt via decodeFromVideoDevice
      }

      setScannerStatus('Camera đã bật. Đang quét mã phiếu chỉ định...');
      scanningActiveRef.current = true;
      hasDetectedRef.current = false;

      await codeReaderRef.current.decodeFromVideoDevice(chosenDeviceId, videoElem, async (result: any, err: any, controls: any) => {
        if (controls && !scannerControlsRef.current) {
          scannerControlsRef.current = controls;
        }
        if (result?.getText) {
          const text = (result.getText() || '').toString().trim();
          const now = Date.now();
          if (!text) {
            return;
          }
          if (hasDetectedRef.current) return;
          if (isProcessingRef.current) return;
          if (text === lastCodeRef.current && now - lastScanTimeRef.current < 3000) {
            return;
          }
          lastCodeRef.current = text;
          lastScanTimeRef.current = now;
          isProcessingRef.current = true;
          hasDetectedRef.current = true;
          try {
            setScannerStatus('Đã quét mã: ' + text);
            await handleCodeDetected(text);
          } finally {
            isProcessingRef.current = false;
          }
        }
        if (err && (err as any).name === 'NotFoundException') {
          // ignore continuous not found
        }
      });
    } catch (e: any) {
      setScannerError(e?.message || 'Không thể khởi tạo camera.');
      setShowErrorModal(e?.message || 'Không thể khởi tạo camera.');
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

  const handleCodeDetected = async (code: string) => {
    setScannedCode(code);
    setPending(null);
    setStartResult(null);
    setError(null);
    setLoading(true);
    try {
      const res = await apiService.getPendingServicesByCode(code);
      setPending(res);
      setShowPendingModal(true);
    } catch (e: any) {
      const msg = e?.message || 'Không thể tải dịch vụ chờ.';
      setError(msg);
      setShowErrorModal(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmStart = async () => {
    if (!pending) return;
    setLoading(true);
    setError(null);
    setStartResult(null);
    try {
      const items: StartServiceRequestItem[] = pending.services.map(s => ({
        prescriptionId: pending.prescriptionId,
        serviceId: s.serviceId,
      }));
      const res = await apiService.startServices(items);
      setStartResult(res);
      setShowPendingModal(false);
      setShowResultModal(true);
    } catch (e: any) {
      const msg = e?.message || 'Không thể bắt đầu dịch vụ.';
      setError(msg);
      setShowErrorModal(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      startScanner();
    }
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div className="min-h-screen bg-white p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Xác nhận bắt đầu dịch vụ</h1>
          <button className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50" onClick={onBack}>Quay lại</button>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Left: Camera preview with centered dashed-corner red frame and outside dim */}
          <div className="border border-gray-200 p-4">
            <h2 className="text-xl font-semibold text-gray-900 mb-3">Đưa mã QR vào khung</h2>
            <div className="relative aspect-video bg-black/5 border border-gray-200 overflow-hidden">
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline autoPlay />
              {/* Overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center py-8">
                {/* Center square with big shadow to dim outside */}
                <div className="relative w-64 h-64 shadow-[0_0_0_200vmax_rgba(0,0,0,0.5)]">
                  {/* Four red corner brackets with spacing */}
                  <div className="absolute top-0 left-0 w-14 h-14 border-t-4 border-l-4 border-red-500" />
                  <div className="absolute top-0 right-0 w-14 h-14 border-t-4 border-r-4 border-red-500" />
                  <div className="absolute bottom-0 left-0 w-14 h-14 border-b-4 border-l-4 border-red-500" />
                  <div className="absolute bottom-0 right-0 w-14 h-14 border-b-4 border-r-4 border-red-500" />
                </div>
              </div>
            </div>
            {scannerStatus && <div className="mt-2 text-sm text-gray-600">{scannerStatus}</div>}
            {scannerError && <div className="mt-2 text-sm text-red-600">{scannerError}</div>}
          </div>

          {/* Right: Static facility image */}
          <div className="border border-gray-200 p-4 flex items-center justify-center">
            <img src={csvcImg as unknown as string} alt="Cơ sở vật chất" className="max-w-full max-h-[60vh] object-contain" />
          </div>
        </div>
      </div>

      {showPendingModal && pending && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
          <div className="bg-white p-6 w-[560px] border border-gray-200">
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Xác nhận bắt đầu dịch vụ</h3>
            <div className="text-sm text-gray-700 mb-2">Mã phiếu: <span className="font-mono">{pending.prescriptionCode}</span></div>
            <div className="text-base text-gray-900 mb-3">Số dịch vụ chờ: <span className="font-bold">{pending.totalCount}</span></div>
            <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1 max-h-48 overflow-auto mb-4">
              {pending.services.map(s => (
                <li key={s.serviceId}>{s.serviceName}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button className="border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50" onClick={() => { setShowPendingModal(false); hasDetectedRef.current = false; setPending(null); setScannedCode(null); setScannerStatus('Đang quét...'); }}>Hủy</button>
              <button className="bg-gray-900 text-white px-4 py-2 font-semibold hover:bg-gray-800" onClick={handleConfirmStart}>Xác nhận</button>
            </div>
          </div>
        </div>
      )}

      {showResultModal && startResult && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
          <div className="bg-white p-6 w-[520px] border border-gray-200">
            <h3 className="text-xl font-semibold text-gray-900 mb-3">Kết quả khởi động dịch vụ</h3>
            <div className="text-sm text-gray-900 mb-2">Thành công: <span className="font-semibold">{startResult.totalStarted}</span> | Thất bại: <span className="font-semibold">{startResult.totalFailed}</span></div>
            {startResult.failedServices.length > 0 && (
              <div className="mt-2">
                <div className="text-sm text-red-700 font-medium">Không khởi động được:</div>
                <ul className="list-disc pl-5 text-sm text-red-700 space-y-1 max-h-40 overflow-auto">
                  {startResult.failedServices.map(f => (
                    <li key={`${f.serviceId}`}>{f.serviceId}: {f.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button className="bg-gray-900 text-white px-4 py-2 font-semibold hover:bg-gray-800" onClick={() => { setShowResultModal(false); setPending(null); setScannedCode(null); setStartResult(null); hasDetectedRef.current = false; setScannerStatus('Đang quét...'); }}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {showErrorModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
          <div className="bg-white p-5 w-[440px] border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Thông báo</h3>
            <div className="text-sm text-gray-700 mb-4">{showErrorModal}</div>
            <div className="flex justify-end">
              <button className="bg-gray-900 text-white px-4 py-2 font-semibold hover:bg-gray-800" onClick={() => setShowErrorModal(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StartServices;


