import { useEffect, useRef, useState } from 'react';
import { Pencil, QrCode, ScanLine, Trash2, X } from 'lucide-react';
import { Asset, AssetTransaction, CategoryOption } from '../types/asset';
import {
  ACTION_LABELS,
  AUDIT_STATUS_LABELS,
  CONDITION_LABELS,
  DEFAULT_CATEGORIES,
  STATUS_LABELS,
  formatThaiDateTime,
  getCategoryLabel,
} from '../utils/assetLogic';

interface AssetDetailDrawerProps {
  asset: Asset | null;
  transactions: AssetTransaction[];
  categories?: CategoryOption[];
  canDelete?: boolean;
  onClose: () => void;
  onEdit: (asset: Asset) => void;
  onDelete: (asset: Asset) => void;
  onShowQr: (asset: Asset) => void;
  onOpenCheckInOut: (asset: Asset) => void;
}

export function AssetDetailDrawer({
  asset,
  transactions,
  categories = DEFAULT_CATEGORIES,
  canDelete = false,
  onClose,
  onEdit,
  onDelete,
  onShowQr,
  onOpenCheckInOut,
}: AssetDetailDrawerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const mouseDownOnBackdropRef = useRef(false);

  useEffect(() => {
    setImgFailed(false);
  }, [asset?.id, asset?.photoUrl]);

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  const assetHistory = transactions.filter(
    (tx) => tx.assetId === asset.id || tx.assetCode === asset.code
  );

  const statusTone =
    asset.status === 'available'
      ? 'text-[#15803d]'
      : asset.status === 'checked_out'
        ? 'text-[var(--primary)]'
        : asset.status === 'maintenance'
          ? 'text-[#b45309]'
          : 'text-[#b91c1c]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-[#161d28]/45 no-print"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onMouseUp={(e) => {
        if (mouseDownOnBackdropRef.current && e.target === e.currentTarget) onClose();
        mouseDownOnBackdropRef.current = false;
      }}
    >
      <div className="w-full max-w-[560px] bg-white h-full border-l border-[var(--border)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
          <div className="min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--primary)] block">
              {asset.code} · {getCategoryLabel(asset.category, categories)}
            </span>
            <h2
              id="asset-drawer-title"
              className="text-[19px] font-semibold text-[var(--foreground)] truncate mt-0.5"
            >
              {asset.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] shrink-0"
            aria-label="ปิดรายละเอียดครุภัณฑ์"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
          {/* Equipment Photo */}
          <div className="p-6 bg-[var(--card)]">
            {asset.photoUrl && !imgFailed ? (
              <div className="border border-[var(--border)] bg-white overflow-hidden rounded-[2px]">
                <img
                  src={asset.photoUrl}
                  alt={asset.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full aspect-[4/3] object-cover"
                />
              </div>
            ) : (
              <div className="aspect-[4/3] border border-[var(--border)] bg-white flex flex-col items-center justify-center text-center p-6">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
                  ยังไม่มีภาพถ่ายสภาพอุปกรณ์
                </span>
                <p className="text-[13px] text-[var(--muted-foreground)] mt-2">
                  กดปุ่มแก้ไขข้อมูลหรือสแกนเช็คอินเพื่อถ่ายภาพบันทึกสภาพปัจจุบัน
                </p>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenCheckInOut(asset)}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap"
              >
                <ScanLine className="w-4 h-4" />
                <span>เช็คอิน / รับคืน</span>
              </button>
              <button
                type="button"
                onClick={() => onShowQr(asset)}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                <span>พิมพ์ป้าย QR</span>
              </button>
            </div>
          </div>

          {/* Core Specs Grid */}
          <div className="p-6 grid grid-cols-2 gap-x-6 gap-y-5 text-[14px]">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                สถานะการใช้งาน
              </span>
              <span className={`font-semibold mt-1 block ${statusTone}`}>
                {STATUS_LABELS[asset.status]}
              </span>
            </div>

            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                สภาพอุปกรณ์
              </span>
              <span className="font-medium text-[var(--foreground)] mt-1 block">
                {CONDITION_LABELS[asset.condition]}
              </span>
            </div>

            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                ผู้ถือครองปัจจุบัน
              </span>
              <span className="font-medium text-[var(--foreground)] mt-1 block">
                {asset.holder}
              </span>
            </div>

            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                ฝ่าย / หน่วยงาน
              </span>
              <span className="font-medium text-[var(--foreground)] mt-1 block">
                {asset.department}
              </span>
            </div>

            <div className="col-span-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                สถานที่จัดเก็บ / จุดใช้งาน
              </span>
              <span className="font-medium text-[var(--foreground)] mt-1 block">
                {asset.location}
              </span>
            </div>

            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                หมายเลขซีเรียล
              </span>
              <span className="font-mono text-[13px] text-[var(--foreground)] mt-1 block">
                {asset.serialNumber}
              </span>
            </div>

            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                ปีจัดซื้อ · มูลค่า
              </span>
              <span className="font-mono tabular-nums text-[13px] text-[var(--foreground)] mt-1 block">
                พ.ศ. {asset.purchaseYear} · ฿{asset.purchaseValue.toLocaleString('th-TH')}
              </span>
            </div>

            <div className="col-span-2 pt-3 border-t border-[var(--border)]">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                ผลตรวจเช็คประจำปี พ.ศ. {asset.auditYear}
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="font-semibold text-[var(--foreground)]">
                  {AUDIT_STATUS_LABELS[asset.auditStatus]}
                </span>
                {asset.auditBy && (
                  <>
                    <span className="text-[var(--muted-foreground)]">·</span>
                    <span className="text-[var(--muted-foreground)]">
                      ผู้ตรวจ: {asset.auditBy}
                    </span>
                  </>
                )}
                {asset.auditDate && (
                  <>
                    <span className="text-[var(--muted-foreground)]">·</span>
                    <span className="font-mono text-[12px] text-[var(--muted-foreground)]">
                      {formatThaiDateTime(asset.auditDate)}
                    </span>
                  </>
                )}
              </div>
              {asset.auditNote && (
                <p className="text-[13px] text-[var(--muted-foreground)] mt-1.5 leading-relaxed">
                  {asset.auditNote}
                </p>
              )}
            </div>

            {asset.notes && (
              <div className="col-span-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted-foreground)] block">
                  หมายเหตุ
                </span>
                <p className="text-[14px] text-[var(--foreground)] mt-1 leading-relaxed">
                  {asset.notes}
                </p>
              </div>
            )}
          </div>

          {/* Movement History */}
          <div className="p-6 space-y-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] block">
              ประวัติการเบิก-คืนและตรวจเช็ค ({assetHistory.length})
            </span>

            {assetHistory.length === 0 ? (
              <p className="text-[13px] text-[var(--muted-foreground)]">
                ยังไม่มีประวัติการเคลื่อนไหวสำหรับครุภัณฑ์รายการนี้
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
                {assetHistory.map((tx) => (
                  <div key={tx.id} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-semibold text-[var(--foreground)]">
                        {ACTION_LABELS[tx.action]} · {tx.actorName}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--muted-foreground)] shrink-0">
                        {formatThaiDateTime(tx.timestamp)}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--muted-foreground)]">
                      {tx.location} · สภาพ: {CONDITION_LABELS[tx.condition]}
                    </p>
                    {tx.note && (
                      <p className="text-[13px] text-[var(--foreground)]">{tx.note}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--card)] flex items-center justify-between gap-3 shrink-0">
          {canDelete ? (
            <button
              type="button"
              onClick={() => onDelete(asset)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[#b91c1c] hover:bg-[#fef2f2] transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>ลบครุภัณฑ์ (Admin)</span>
            </button>
          ) : (
            <span className="text-[12px] text-[var(--muted-foreground)]">
              เฉพาะ Admin เท่านั้นที่ลบรายการได้
            </span>
          )}

          <button
            type="button"
            onClick={() => onEdit(asset)}
            className="inline-flex items-center gap-1.5 h-10 px-5 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
          >
            <Pencil className="w-4 h-4" />
            <span>แก้ไขข้อมูล / ถ่ายรูป</span>
          </button>
        </div>
      </div>
    </div>
  );
}
