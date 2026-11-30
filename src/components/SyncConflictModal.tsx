import { useEffect, useState } from 'react';
import { AlertTriangle, GitMerge, ArrowDownToLine, ShieldAlert, X } from 'lucide-react';
import { SyncConflictInfo } from '../types/asset';
import { formatThaiDateTime } from '../utils/assetLogic';

interface SyncConflictModalProps {
  conflict: SyncConflictInfo | null;
  onClose: () => void;
  onSmartMerge: () => Promise<void>;
  onPullRemote: () => Promise<void>;
  onForceOverwrite: () => Promise<void>;
}

export function SyncConflictModal({
  conflict,
  onClose,
  onSmartMerge,
  onPullRemote,
  onForceOverwrite,
}: SyncConflictModalProps) {
  const [busyAction, setBusyAction] = useState<'merge' | 'pull' | 'force' | null>(null);

  useEffect(() => {
    if (!conflict) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [conflict, busyAction, onClose]);

  if (!conflict) return null;

  const runAction = async (type: 'merge' | 'pull' | 'force', fn: () => Promise<void>) => {
    setBusyAction(type);
    try {
      await fn();
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-conflict-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161d28]/55 p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose();
      }}
    >
      <div className="w-full max-w-[580px] bg-white border border-[var(--border)] rounded-[2px]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[#fef2f2]">
          <div className="inline-flex items-center gap-2 text-[#b91c1c] font-mono text-[11px] uppercase tracking-[0.14em] font-semibold">
            <AlertTriangle className="w-4 h-4" />
            <span>ตรวจพบการเปลี่ยนแปลงบน Google Sheets (Overwrite Protection)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busyAction)}
            className="w-8 h-8 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="ปิดหน้าต่างแจ้งเตือนข้อมูลชนกัน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-6 space-y-4">
          <h3
            id="sync-conflict-title"
            className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--foreground)]"
          >
            มีการอัปเดตข้อมูลบน Google Sheets จากเครื่องอื่นหรือแก้ไขโดยตรงในชีต
          </h3>
          <p className="text-[14px] leading-[1.68] text-[var(--muted-foreground)]">
            ระบบได้ระงับการเขียนทับอัตโนมัติเพื่อป้องกันข้อมูลของเจ้าหน้าที่คนอื่นสูญหาย กรุณาเลือกวิธีจัดการข้อมูลด้านล่าง
          </p>

          <div className="bg-[var(--card)] border border-[var(--border)] p-4 space-y-2 font-mono text-[12px]">
            <div className="flex justify-between gap-4">
              <span className="text-[var(--muted-foreground)]">เวอร์ชันบน Google Sheets:</span>
              <span className="font-semibold text-[var(--foreground)]">
                Rev #{conflict.remoteRevision} (ฐานเดิมของคุณ #{conflict.localBaseRevision})
              </span>
            </div>
            {conflict.remoteUpdatedBy && (
              <div className="flex justify-between gap-4">
                <span className="text-[var(--muted-foreground)]">ผู้ซิงค์ล่าสุดบนชีต:</span>
                <span className="text-[var(--foreground)]">{conflict.remoteUpdatedBy}</span>
              </div>
            )}
            {conflict.remoteUpdatedAt && (
              <div className="flex justify-between gap-4">
                <span className="text-[var(--muted-foreground)]">เวลาอัปเดตล่าสุด:</span>
                <span className="text-[var(--foreground)]">
                  {formatThaiDateTime(conflict.remoteUpdatedAt)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-[var(--border)] grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <span className="text-[var(--muted-foreground)] block">บน Google Sheets</span>
                <span className="font-semibold text-[var(--foreground)]">
                  {conflict.remoteAssetCount} ครุภัณฑ์ · {conflict.remoteTransactionCount} ประวัติ
                </span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)] block">ในเครื่องของคุณ</span>
                <span className="font-semibold text-[var(--primary)]">
                  {conflict.localAssetCount} ครุภัณฑ์ · {conflict.localTransactionCount} ประวัติ
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction('merge', onSmartMerge)}
              className="w-full p-3.5 rounded-[2px] bg-[var(--primary)] text-white hover:bg-[#122a52] disabled:opacity-60 transition-colors text-left flex items-start gap-3"
            >
              <GitMerge className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <div className="text-[14px] font-semibold">
                  {busyAction === 'merge'
                    ? 'กำลังผสานข้อมูลและซิงค์...'
                    : 'ผสานข้อมูลอัตโนมัติแล้วซิงค์ (แนะนำ)'}
                </div>
                <div className="text-[12px] text-white/80 mt-0.5">
                  รวมรายการจากทั้งสองฝั่ง โดยยึดข้อมูลที่มีเวลาอัปเดตล่าสุดของแต่ละครุภัณฑ์ และรวมประวัติทั้งหมดไม่ให้หาย
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction('pull', onPullRemote)}
              className="w-full p-3.5 rounded-[2px] border border-[var(--border)] bg-white hover:bg-[var(--card)] disabled:opacity-60 transition-colors text-left flex items-start gap-3"
            >
              <ArrowDownToLine className="w-5 h-5 shrink-0 mt-0.5 text-[var(--foreground)]" />
              <div>
                <div className="text-[14px] font-medium text-[var(--foreground)]">
                  {busyAction === 'pull'
                    ? 'กำลังดึงข้อมูลจาก Sheets...'
                    : 'ดึงข้อมูลล่าสุดจาก Sheets มาใช้แทน (ไม่เขียนทับชีต)'}
                </div>
                <div className="text-[12px] text-[var(--muted-foreground)] mt-0.5">
                  โหลดข้อมูลชุดล่าสุดจาก Google Sheets ลงเครื่องเพื่อตรวจสอบก่อน
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction('force', onForceOverwrite)}
              className="w-full p-3 rounded-[2px] border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] disabled:opacity-60 transition-colors text-left flex items-start gap-3"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-[#b91c1c]" />
              <div>
                <div className="text-[13px] font-medium text-[#b91c1c]">
                  {busyAction === 'force'
                    ? 'กำลังบังคับเขียนทับ...'
                    : 'บังคับเขียนทับ Google Sheets ด้วยข้อมูลในเครื่อง'}
                </div>
                <div className="text-[11px] text-[#991b1b] mt-0.5">
                  ใช้เฉพาะกรณีมั่นใจว่าข้อมูลในเครื่องของคุณถูกต้องที่สุดเท่านั้น
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
