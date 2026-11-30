import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Trash2, Upload, VideoOff } from 'lucide-react';

interface PhotoCaptureControlProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  compact?: boolean;
}

function compressImageToDataUrl(
  source: HTMLImageElement | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number
): string {
  const maxDim = 640;
  let width = sourceWidth;
  let height = sourceHeight;

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export function PhotoCaptureControl({
  value,
  onChange,
  label = 'ภาพถ่ายสภาพอุปกรณ์',
  compact = false,
}: PhotoCaptureControlProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  useEffect(() => {
    setImgFailed(false);
  }, [value]);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด กรุณาใช้ปุ่มอัปโหลดหรือถ่ายจากมือถือ');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        'ไม่สามารถเข้าถึงกล้องได้ กรุณาอนุญาตสิทธิ์กล้อง หรือใช้ปุ่มอัปโหลด/ถ่ายภาพจากอุปกรณ์แทน'
      );
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const dataUrl = compressImageToDataUrl(video, video.videoWidth, video.videoHeight);
    if (dataUrl) {
      onChange(dataUrl);
    }
    stopCamera();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageToDataUrl(img, img.naturalWidth, img.naturalHeight);
        if (compressed) {
          onChange(compressed);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-medium text-[var(--muted-foreground)]">
          {label}
        </span>
        {value && !cameraActive && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted-foreground)] hover:text-[#b91c1c] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>ลบรูป</span>
          </button>
        )}
      </div>

      {/* Live webcam preview */}
      {cameraActive ? (
        <div className="border border-[var(--border)] bg-[#161d28] rounded-[2px] overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full object-cover ${compact ? 'h-48' : 'h-60'}`}
          />
          <div className="flex items-center justify-between gap-2 p-3 bg-white border-t border-[var(--border)]">
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
            >
              <VideoOff className="w-3.5 h-3.5" />
              <span>ปิดกล้อง</span>
            </button>
            <button
              type="button"
              onClick={captureFromVideo}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[2px] bg-[var(--highlight)] text-white text-[12px] font-medium hover:bg-[#d9771c]"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>กดถ่ายภาพ</span>
            </button>
          </div>
        </div>
      ) : value && !imgFailed ? (
        <div className="border border-[var(--border)] bg-[var(--card)] rounded-[2px] overflow-hidden">
          <img
            src={value}
            alt="ภาพถ่ายสภาพครุภัณฑ์"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full object-cover ${compact ? 'h-40' : 'h-52'}`}
          />
          <div className="flex flex-wrap items-center gap-2 p-3 bg-white border-t border-[var(--border)]">
            <button
              type="button"
              onClick={startLiveCamera}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ถ่ายใหม่ด้วยกล้องเว็บ</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[2px] border border-[var(--border)] text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>เปลี่ยนไฟล์รูป / กล้องมือถือ</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`border border-dashed border-[var(--border)] bg-[var(--card)] rounded-[2px] flex flex-col items-center justify-center text-center gap-2.5 ${
            compact ? 'p-3.5' : 'p-5'
          }`}
        >
          <p className="text-[12px] text-[var(--muted-foreground)] max-w-sm">
            รองรับการเปิดกล้องเว็บแคมบน PC / Notebook และการถ่ายรูปจากกล้องมือถือโดยตรง
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={startLiveCamera}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>เปิดกล้องถ่ายรูป</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ถ่ายจากมือถือ / เลือกรูป</span>
            </button>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        aria-label="อัปโหลดหรือถ่ายภาพอุปกรณ์"
      />

      {cameraError && (
        <p className="text-[12px] text-[#b91c1c] leading-relaxed">{cameraError}</p>
      )}
    </div>
  );
}
