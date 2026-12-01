import { useEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { ConfirmDialogState } from '../types/asset';

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export function ConfirmDialog({ dialog, onClose }: ConfirmDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [typedConfirm, setTypedConfirm] = useState('');
  const mouseDownOnBackdropRef = useRef(false);

  useEffect(() => {
    setTypedConfirm('');
  }, [dialog?.title, dialog?.requireConfirmText, dialog?.isOpen]);

  useEffect(() => {
    if (!dialog || !dialog.isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, submitting, onClose]);

  if (!dialog || !dialog.isOpen) return null;

  const expectedText = dialog.requireConfirmText?.trim() || '';
  const isConfirmUnlocked =
    !expectedText || typedConfirm.trim().toLowerCase() === expectedText.toLowerCase();

  const handleConfirm = async () => {
    if (!isConfirmUnlocked) return;
    setSubmitting(true);
    try {
      await dialog.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const confirmClass =
    dialog.variant === 'danger'
      ? 'bg-[#b91c1c] hover:bg-[#991b1b] text-white'
      : dialog.variant === 'highlight'
        ? 'bg-[var(--highlight)] hover:bg-[#d9771c] text-white'
        : 'bg-[var(--primary)] hover:bg-[#122a52] text-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#161d28]/50 p-4 no-print"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onMouseUp={(e) => {
        if (mouseDownOnBackdropRef.current && e.target === e.currentTarget && !submitting) {
          onClose();
        }
        mouseDownOnBackdropRef.current = false;
      }}
    >
      <div className="w-full max-w-[520px] bg-white border border-[var(--border)] rounded-[2px]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
            ยืนยันการดำเนินการ
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-8 h-8 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="ปิดหน้าต่างยืนยัน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-6 space-y-4">
          <h3
            id="confirm-dialog-title"
            className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--foreground)]"
          >
            {dialog.title}
          </h3>
          <p className="text-[14px] leading-[1.68] text-[var(--muted-foreground)]">
            {dialog.description}
          </p>

          {dialog.details.length > 0 && (
            <div className="bg-[var(--card)] border border-[var(--border)] p-4 space-y-1.5">
              {dialog.details.map((line, index) => (
                <div
                  key={index}
                  className="font-mono text-[12px] text-[var(--foreground)] leading-relaxed"
                >
                  {line}
                </div>
              ))}
            </div>
          )}

          {expectedText && (
            <div className="pt-2 space-y-2">
              <label
                htmlFor="confirm-type-input"
                className="block text-[13px] font-medium text-[var(--foreground)]"
              >
                {dialog.requireConfirmLabel ||
                  `กรุณาพิมพ์รหัสครุภัณฑ์ "${expectedText}" เพื่อยืนยันการลบ:`}
              </label>
              <input
                id="confirm-type-input"
                type="text"
                autoComplete="off"
                value={typedConfirm}
                onChange={(e) => setTypedConfirm(e.target.value)}
                placeholder={expectedText}
                className="w-full h-11 px-3.5 rounded-[2px] border border-[#fca5a5] bg-white font-mono text-[14px] text-[var(--foreground)] focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
              />
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 px-6 py-4 border-t border-[var(--border)] bg-[var(--card)]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-10 px-5 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || !isConfirmUnlocked}
            className={`inline-flex items-center justify-center gap-2 h-10 px-6 rounded-[2px] text-[13px] font-medium transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${confirmClass}`}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'กำลังดำเนินการ...' : dialog.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
