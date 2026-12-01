import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
  blocking?: boolean;
}

export function LoadingOverlay({
  visible,
  message = 'กำลังดำเนินการและซิงค์ข้อมูลกับ Google Sheets...',
  blocking = false,
}: LoadingOverlayProps) {
  if (!visible) return null;

  if (blocking) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[60] flex items-center justify-center bg-[#161d28]/45 backdrop-blur-[1px] p-4 no-print"
      >
        <div className="bg-white border border-[var(--border)] rounded-xl px-7 py-6 shadow-lg flex items-center gap-4 max-w-md w-full">
          <Loader2 className="w-6 h-6 text-[var(--primary)] animate-spin shrink-0" />
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-[var(--foreground)]">{message}</div>
            <div className="text-[12px] text-[var(--muted-foreground)] mt-0.5">
              กรุณารอสักครู่ อย่าเพิ่งปิดหน้าต่างนี้
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 bg-[var(--foreground)] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-[13px] font-medium no-print"
    >
      <Loader2 className="w-4 h-4 animate-spin text-[var(--highlight)] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
