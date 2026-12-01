import { ChangeEvent, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { Camera, Flashlight, FlashlightOff, ImageUp, QrCode, VideoOff, ZoomIn } from 'lucide-react';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

// Configure zxing-wasm to load the bundled WASM binary directly from our app origin
let zxingPrepared = false;
function ensureZXingPrepared() {
  if (zxingPrepared) return;
  zxingPrepared = true;
  prepareZXingModule({
    overrides: {
      locateFile: (path: string) => {
        if (path.endsWith('.wasm')) return zxingWasmUrl;
        return path;
      },
    },
  });
}

interface QrCameraScannerProps {
  onDecoded: (rawText: string) => void;
  compact?: boolean;
  autoStart?: boolean;
  onCancel?: () => void;
}

/**
 * Enhances local contrast on glossy / faded thermal-printed stickers
 * so small QR modules stand out sharply for both ZXing and jsQR.
 */
function enhanceContrast(imageData: ImageData): ImageData {
  const data = imageData.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  const range = Math.max(1, max - min);
  if (range < 220) {
    const scale = 255 / range;
    for (let i = 0; i < data.length; i += 4) {
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      const stretched = Math.max(0, Math.min(255, Math.round((lum - min) * scale)));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    }
  }
  return imageData;
}

async function decodeImageDataWithZXing(
  imageData: ImageData,
  tryHarder: boolean
): Promise<string | null> {
  try {
    ensureZXingPrepared();
    const results = await readBarcodes(imageData, {
      formats: ['QRCode', 'MicroQRCode', 'DataMatrix', 'Code128', 'Code39'],
      tryHarder,
      tryRotate: true,
      tryInvert: true,
      tryDenoise: tryHarder,
      tryDownscale: true,
      maxNumberOfSymbols: 1,
    });
    const text = results.find((r) => r.text)?.text;
    return text || null;
  } catch {
    return null;
  }
}

async function decodeCanvasRegion(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  source: HTMLVideoElement | HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxDim: number,
  tryHarder: boolean,
  applyContrastBoost = false
): Promise<string | null> {
  if (sw <= 0 || sh <= 0) return null;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  canvas.width = dw;
  canvas.height = dh;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  const rawImageData = ctx.getImageData(0, 0, dw, dh);
  const imageData = applyContrastBoost ? enhanceContrast(rawImageData) : rawImageData;

  // 1. Industrial ZXing-C++ WASM decoder (best on small/glossy/tilted thermal stickers)
  const zxingHit = await decodeImageDataWithZXing(imageData, tryHarder);
  if (zxingHit) return zxingHit;

  // 2. Fallback to jsQR
  const jsQrHit = jsQR(imageData.data, dw, dh, { inversionAttempts: 'attemptBoth' });
  return jsQrHit?.data || null;
}

async function decodeUploadedImage(img: HTMLImageElement): Promise<string | null> {
  // 1. Native hardware BarcodeDetector first if available
  if (typeof window !== 'undefined' && window.BarcodeDetector) {
    try {
      const detector = new window.BarcodeDetector({
        formats: ['qr_code', 'data_matrix', 'code_128', 'code_39'],
      });
      const results = await detector.detect(img);
      const val = results.find((r) => r.rawValue)?.rawValue;
      if (val) return val;
    } catch {
      // fall through
    }
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  // Multi-region scan: full image, top-right corner (hospital stickers), center, and contrast-boosted
  const passes: Array<[number, number, number, number, number, boolean]> = [
    [0, 0, w, h, 1400, false],
    [Math.round(w * 0.5), 0, Math.round(w * 0.5), Math.round(h * 0.65), 1000, false],
    [Math.round(w * 0.5), 0, Math.round(w * 0.5), Math.round(h * 0.65), 1000, true],
    [Math.round(w * 0.15), Math.round(h * 0.15), Math.round(w * 0.7), Math.round(h * 0.7), 1000, true],
    [0, 0, w, h, 1600, true],
  ];

  for (const [sx, sy, sw, sh, maxDim, boost] of passes) {
    const found = await decodeCanvasRegion(ctx, canvas, img, sx, sy, sw, sh, maxDim, true, boost);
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
  const tickCountRef = useRef(0);

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [decodingPhoto, setDecodingPhoto] = useState(false);

  // Camera zoom & torch controls (huge help for tiny ~1.5cm thermal asset stickers)
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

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
    setZoomRange(null);
    setZoomLevel(1);
    setTorchSupported(false);
    setTorchOn(false);
  };

  useEffect(() => {
    ensureZXingPrepared();
    if (typeof window !== 'undefined' && window.BarcodeDetector) {
      try {
        detectorRef.current = new window.BarcodeDetector({
          formats: ['qr_code', 'data_matrix', 'code_128', 'code_39'],
        });
      } catch {
        detectorRef.current = null;
      }
    }
    return () => {
      stopScanner();
    };
  }, []);

  const handleSuccess = (rawText: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(70);
      } catch {
        // ignore
      }
    }
    stopScanner();
    onDecoded(rawText);
  };

  const applyCameraZoom = async (nextZoom: number) => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || !zoomRange) return;
    const clamped = Math.max(zoomRange.min, Math.min(zoomRange.max, nextZoom));
    try {
      await track.applyConstraints({
        advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
      });
      setZoomLevel(clamped);
    } catch {
      // ignore
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore
    }
  };

  const scheduleNextFrame = () => {
    if (!isScanningRef.current) return;
    scanTimerRef.current = window.setTimeout(() => {
      void scanTick();
    }, 150);
  };

  const scanTick = async () => {
    if (!isScanningRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
      tickCountRef.current += 1;

      // 1. Native hardware BarcodeDetector (instant on Android Chrome)
      if (detectorRef.current) {
        try {
          const results = await detectorRef.current.detect(video);
          const raw = results.find((r) => r.rawValue)?.rawValue;
          if (raw) {
            handleSuccess(raw);
            return;
          }
        } catch {
          // continue to ZXing-WASM
        }
      }

      // 2. ZXing-C++ WASM + jsQR on high-res tight center crop (preserves tiny sticker pixels!)
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const useBoost = tickCountRef.current % 2 === 0;

        // Tight 55% center square at near-native resolution (best for small ~1.5cm QR stickers)
        const cropSize = Math.round(Math.min(vw, vh) * 0.58);
        const cx = Math.round((vw - cropSize) / 2);
        const cy = Math.round((vh - cropSize) / 2);
        const centerHit = await decodeCanvasRegion(
          ctx,
          canvas,
          video,
          cx,
          cy,
          cropSize,
          cropSize,
          900,
          true,
          useBoost
        );
        if (centerHit) {
          handleSuccess(centerHit);
          return;
        }

        // Every 3rd tick, also scan full frame in case QR is slightly off-center
        if (tickCountRef.current % 3 === 0) {
          const fullHit = await decodeCanvasRegion(
            ctx,
            canvas,
            video,
            0,
            0,
            vw,
            vh,
            960,
            false,
            false
          );
          if (fullHit) {
            handleSuccess(fullHit);
            return;
          }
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
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      // Inspect camera capabilities for autofocus, zoom, and torch
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        const caps =
          typeof videoTrack.getCapabilities === 'function'
            ? (videoTrack.getCapabilities() as MediaTrackCapabilities & {
                zoom?: { min: number; max: number };
                torch?: boolean;
              })
            : null;

        const advancedConstraints: Record<string, unknown>[] = [];
        advancedConstraints.push({ focusMode: 'continuous' });

        if (caps?.zoom && caps.zoom.max > caps.zoom.min) {
          setZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
          // Auto-set gentle 1.8x zoom so small stickers stay sharp at ~15-20cm focus distance
          const idealZoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.8));
          setZoomLevel(idealZoom);
          advancedConstraints.push({ zoom: idealZoom });
        }

        if (caps?.torch) {
          setTorchSupported(true);
        }

        if (typeof videoTrack.applyConstraints === 'function') {
          try {
            await videoTrack.applyConstraints({
              advanced: advancedConstraints as MediaTrackConstraintSet[],
            });
          } catch {
            // ignore unsupported constraints
          }
        }
      }

      streamRef.current = stream;
      isScanningRef.current = true;
      tickCountRef.current = 0;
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
          const decoded = await decodeUploadedImage(img);
          if (decoded) {
            handleSuccess(decoded);
          } else {
            setScanError(
              'ไม่พบรหัส QR ในภาพที่ถ่าย กรุณาซูมเข้าไปใกล้ตัว QR Code ให้คมชัดและไม่สะท้อนแสง แล้วลองใหม่'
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
            className={`w-full object-cover ${compact ? 'aspect-[4/3] max-h-72' : 'aspect-[4/3]'}`}
          />
          <canvas ref={canvasRef} className="hidden" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-40 h-40 border-2 border-[var(--highlight)] shadow-[0_0_0_9999px_rgba(22,29,40,0.4)]" />
          </div>

          {/* Zoom & Torch overlay controls for tiny asset stickers */}
          <div className="p-3 bg-white border-t border-[var(--border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                ถือห่างป้าย ~15 ซม. ให้ QR อยู่ในกรอบสีส้ม
              </span>
              <div className="flex items-center gap-1.5">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-[2px] border text-[12px] font-medium ${
                      torchOn
                        ? 'border-[var(--highlight)] bg-[var(--highlight)] text-white'
                        : 'border-[var(--border)] bg-white text-[var(--foreground)]'
                    }`}
                    title="เปิด/ปิดไฟฉาย"
                  >
                    {torchOn ? (
                      <FlashlightOff className="w-3.5 h-3.5" />
                    ) : (
                      <Flashlight className="w-3.5 h-3.5" />
                    )}
                    <span>ไฟฉาย</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => mobileCameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>ถ่ายภาพ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopScanner();
                    onCancel?.();
                  }}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>หยุด</span>
                </button>
              </div>
            </div>

            {zoomRange && (
              <div className="flex items-center gap-2 pt-1 border-t border-[var(--border)]">
                <ZoomIn className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                <span className="font-mono text-[11px] text-[var(--muted-foreground)] shrink-0">
                  ซูม {zoomLevel.toFixed(1)}x
                </span>
                <input
                  type="range"
                  min={zoomRange.min}
                  max={Math.min(zoomRange.max, 5)}
                  step={0.1}
                  value={zoomLevel}
                  onChange={(e) => void applyCameraZoom(Number(e.target.value))}
                  aria-label="ปรับระดับการซูมกล้อง"
                  className="flex-1 accent-[var(--primary)]"
                />
                {[1, 2, 3].map((preset) =>
                  preset <= zoomRange.max ? (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void applyCameraZoom(preset)}
                      className={`h-6 px-2 rounded-[2px] font-mono text-[10px] border ${
                        Math.abs(zoomLevel - preset) < 0.25
                          ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                          : 'bg-white text-[var(--foreground)] border-[var(--border)]'
                      }`}
                    >
                      {preset}x
                    </button>
                  ) : null
                )}
              </div>
            )}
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
                ใช้ตัวถอดรหัส ZXing-WASM ความแม่นยำสูง รองรับป้ายสติกเกอร์ขนาดเล็กและการซูมกล้อง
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
