import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import { Asset, CategoryOption } from '../types/asset';
import { DEFAULT_CATEGORIES, getCategoryLabel } from '../utils/assetLogic';

interface QrLabelModalProps {
  asset: Asset | null;
  categories?: CategoryOption[];
  onClose: () => void;
}

export function QrLabelModal({
  asset,
  categories = DEFAULT_CATEGORIES,
  onClose,
}: QrLabelModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const mouseDownOnBackdropRef = useRef(false);

  useEffect(() => {
    if (!asset) {
      setQrDataUrl('');
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(asset.code, {
      width: 320,
      margin: 2,
      color: {
        dark: '#161d28',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR-${asset.code}.png`;
    link.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161d28]/50 p-4 print-modal-backdrop"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onMouseUp={(e) => {
        if (mouseDownOnBackdropRef.current && e.target === e.currentTarget) onClose();
        mouseDownOnBackdropRef.current = false;
      }}
    >
      <div className="w-full max-w-[440px] bg-white border border-[var(--border)] rounded-[2px] print-label-card">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] no-print">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
            ป้ายรหัส QR ครุภัณฑ์
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="ปิดหน้าต่างป้าย QR"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="border border-[var(--foreground)] p-5 bg-white space-y-4">
            <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
              <span className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--foreground)]">
                KLANG ASSET
              </span>
              <span className="font-mono text-[11px] text-[var(--primary)] font-medium">
                {asset.code}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="w-36 h-36 shrink-0 border border-[var(--border)] p-2 flex items-center justify-center bg-white">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code สำหรับ ${asset.code}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                    กำลังสร้าง QR...
                  </span>
                )}
              </div>

              <div className="space-y-2 text-center sm:text-left min-w-0">
                <h3
                  id="qr-modal-title"
                  className="text-[16px] font-semibold text-[var(--foreground)] leading-snug"
                >
                  {asset.name}
                </h3>
                <p className="font-mono text-[11px] text-[var(--muted-foreground)]">
                  S/N: {asset.serialNumber}
                </p>
                <p className="text-[12px] text-[var(--muted-foreground)]">
                  {getCategoryLabel(asset.category, categories)} · {asset.department}
                </p>
                <p className="text-[12px] text-[var(--muted-foreground)]">
                  จุดติดตั้ง: {asset.location}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 border-t border-[var(--border)] bg-[var(--card)] no-print">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!qrDataUrl}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>ดาวน์โหลด PNG</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์ป้ายสติกเกอร์</span>
          </button>
        </div>
      </div>
    </div>
  );
}
