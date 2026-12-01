import { ChangeEvent, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, QrCode, VideoOff } from 'lucide-react';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

interface QrCameraScannerProps {
  onDecoded: (rawText: string) => void;
  compact?: boolean;
  autoStart?: boolean;
  onCancel?: () => void;
}

function tryJsQrOnRegion(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxDim: number
): string | null {
  if (sw <= 0 || sh <= 0) return null;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  canvas.width = dw;
  canvas.height = dh;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  const imageData = ctx.getImageData(0, 0, dw, dh);
  const decoded = jsQR(imageData.data, dw, dh, { inversionAttempts: 'attemptBoth' });
  return decoded?.data || null;
}

async function decodeImageElement(img: HTMLImageElement): Promise<string | null> {
  // 1. Try native hardware-accelerated BarcodeDetector first when supported
  if (typeof window !== 'undefined' && window.BarcodeDetector) {
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const results = await detector.detect(img);
      const val = results.find((r) => r.rawValue)?.rawValue;
      if (val) return val;
    } catch {
      // Fall through to jsQR
    }
  }

  // 2. jsQR multi-region pass (full image + center crop + top-right crop for hospital/asset stickers)
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const regions: Array<[number, number, number, number, number]> = [
    [0, 0, w, h, 1000], // full image
    [Math.round(w * 0.5), 0, Math.round(w * 0.5), Math.round(h * 0.65), 800], // top-right sticker corner
    [Math.round(w * 0.18), Math.round(h * 0.18), Math.round(w * 0.64), Math.round(h * 0.64), 800], // center
    [0, 0, w, h, 1600], // high-res full image
  ];

  for (const [sx, sy, sw, sh, maxDim] of regions) {
    const found = tryJsQrOnRegion(ctx, canvas, img, sx, sy, sw, sh, maxDim);
    if (found) return found;
  }
  return null;
}

export function QrCameraScanner({
  onDecoded,
  compact = false,
  autoStart = false,
  onCancel,
}: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const isScanningRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [decodingPhoto, setDecodingPhoto] = useState(false);

  const stopScanner = () => {
    isScanningRef.current = false;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && window.BarcodeDetector) {
      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = null;
      }
    }
    return () => {
      stopScanner();
    };
  }, []);

  const scheduleNextFrame = () => {
    if (!isScanningRef.current) return;
    scanTimerRef.current = window.setTimeout(() => {
      void scanTick();
    }, 160);
  };

  const scanTick = async () => {
    if (!isScanningRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
      // 1. Native BarcodeDetector (fast on Android Chrome)
      if (detectorRef.current) {
        try {
          const results = await detectorRef.current.detect(video);
          const raw = results.find((r) => r.rawValue)?.rawValue;
          if (raw) {
            stopScanner();
            onDecoded(raw);
            return;
          }
        } catch {
          // fall back to jsQR
        }
      }

      // 2. jsQR fallback (iOS Safari, Firefox, Desktop) — center crop + full frame
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;

        // First scan zoomed center square (best for small physical asset stickers)
        const cropSize = Math.round(Math.min(vw, vh) * 0.7);
        const cx = Math.round((vw - cropSize) / 2);
        const cy = Math.round((vh - cropSize) / 2);
        const centerHit = tryJsQrOnRegion(ctx, canvas, video, cx, cy, cropSize, cropSize, 520);
        if (centerHit) {
          stopScanner();
          onDecoded(centerHit);
          return;
        }

        // Then scan downscaled full frame
        const fullHit = tryJsQrOnRegion(ctx, canvas, video, 0, 0, vw, vh, 640);
        if (fullHit) {
          stopScanner();
          onDecoded(fullHit);
          return;
        }
      }
    }

    scheduleNextFrame();
  };

  const startLiveScanner = async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด (กรุณาเปิดผ่าน HTTPS หรือใช้ปุ่ม "ถ่ายรูป QR" ด้านล่างแทน)'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Fallback for devices that reject facingMode/resolution constraints
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      // Best-effort continuous autofocus for close-up asset stickers
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
        try {
          await videoTrack.applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          });
        } catch {
          // ignore unsupported focus constraint
        }
      }

      streamRef.current = stream;
      isScanningRef.current = true;
      setScanning(true);

      const video = videoRef.current;
      if (video) {
        video.setAttribute('playsinline', 'true');
        video.muted = true;
        video.srcObject = stream;
        await video.play();
        scheduleNextFrame();
      }
    } catch (err) {
      stopScanner();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setScanError(
          'ไม่ได้รับอนุญาตให้เข้าถึงกล้อง กรุณากดอนุญาตสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์ หรือใช้ปุ่ม "ถ่ายรูป QR" แทน'
        );
      } else {
        setScanError(
          'ไม่สามารถเปิดกล้องสดได้ กรุณาลองใช้ปุ่ม "ถ่ายรูป QR" หรือ "เลือกรูปภาพ QR" ด้านล่าง'
        );
      }
    }
  };

  useEffect(() => {
    if (autoStart) {
      void startLiveScanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    setDecodingPhoto(true);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const decoded = await decodeImageElement(img);
          if (decoded) {
            stopScanner();
            onDecoded(decoded);
          } else {
            setScanError(
              'ไม่พบรหัส QR ในภาพที่ถ่าย กรุณาขยับกล้องให้ใกล้และคมชัดขึ้นตรงบริเวณ QR Code แล้วลองใหม่'
            );
          }
        } finally {
          setDecodingPhoto(false);
        }
      };
      img.onerror = () => {
        setDecodingPhoto(false);
        setScanError('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาลองใหม่อีกครั้ง');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <div className="border border-[var(--border)] bg-[var(--card)] rounded-[2px] overflow-hidden">
        {/* Keep <video> mounted in DOM so mobile Safari/Chrome can play() reliably inside user gesture */}
        <div className={scanning ? 'relative bg-[#161d28]' : 'hidden'}>
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full object-cover ${compact ? 'aspect-[4/3] max-h-64' : 'aspect-[4/3]'}`}
          />
          <canvas ref={canvasRef} className="hidden" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-44 h-44 border-2 border-[var(--highlight)] shadow-[0_0_0_9999px_rgba(22,29,40,0.35)]" />
          </div>
          <div className="p-3 bg-white border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
              นำ QR Code ให้อยู่ในกรอบสีส้ม...
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => mobileCameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>ถ่ายภาพ QR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopScanner();
                  onCancel?.();
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
              >
                <VideoOff className="w-3.5 h-3.5" />
                <span>หยุดสแกน</span>
              </button>
            </div>
          </div>
        </div>

        {!scanning && (
          <div className={compact ? 'p-4 text-center space-y-3' : 'p-6 text-center space-y-4'}>
            {!compact && (
              <div className="w-14 h-14 mx-auto border border-[var(--border)] bg-white flex items-center justify-center text-[var(--primary)]">
                <QrCode className="w-7 h-7" />
              </div>
            )}
            <div className="space-y-1">
              <p className="text-[14px] font-medium text-[var(--foreground)]">
                {decodingPhoto ? 'กำลังถอดรหัส QR จากภาพ...' : 'พร้อมสแกน QR Code จากป้ายครุภัณฑ์'}
              </p>
              <p className="text-[12px] text-[var(--muted-foreground)]">
                รองรับทั้งกล้องสแกนสดบนมือถือ/โน้ตบุ๊ก หรือถ่ายภาพสติกเกอร์ QR โดยตรง
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={startLiveScanner}
                disabled={decodingPhoto}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>เปิดกล้องสแกนสด</span>
              </button>
              <button
                type="button"
                onClick={() => mobileCameraInputRef.current?.click()}
                disabled={decodingPhoto}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[2px] border border-[var(--primary)] bg-white text-[13px] font-medium text-[var(--primary)] hover:bg-[var(--card)] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>ถ่ายรูป QR (มือถือ)</span>
              </button>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                disabled={decodingPhoto}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <ImageUp className="w-4 h-4" />
                <span>เลือกรูปภาพ</span>
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="h-10 px-3 rounded-[2px] text-[12px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  ปิด
                </button>
              )}
            </div>
          </div>
        )}

        <input
          ref={mobileCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImageFile}
          className="hidden"
          aria-label="ถ่ายรูป QR Code ด้วยกล้องมือถือ"
        />
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFile}
          className="hidden"
          aria-label="เลือกไฟล์รูปภาพ QR Code"
        />
      </div>

      {scanError && (
        <div
          role="alert"
          className="p-3 border border-[#fecaca] bg-[#fef2f2] text-[12px] text-[#b91c1c] leading-relaxed"
        >
          {scanError}
        </div>
      )}
    </div>
  );
}
