import { useEffect, useState } from 'react';
import { Camera, Download, QrCode, Search } from 'lucide-react';
import { Asset, AuditStatus } from '../types/asset';
import {
  AUDIT_STATUS_LABELS,
  STATUS_LABELS,
  computeAssetMetrics,
  filterAuditAssets,
  formatThaiDateTime,
  generateAuditCsv,
} from '../utils/assetLogic';
import { PhotoCaptureControl } from './PhotoCaptureControl';

interface AnnualAuditSectionProps {
  assets: Asset[];
  fiscalYear: string;
  defaultInspectorName?: string;
  onUpdateAudit: (
    assetId: string,
    auditStatus: AuditStatus,
    inspectorName: string,
    note: string,
    photoUrl?: string
  ) => void;
  onJumpToQrAudit: (asset: Asset) => void;
  onSyncAuditToSheets?: () => void;
  isSheetsConnected: boolean;
}

export function AnnualAuditSection({
  assets,
  fiscalYear,
  defaultInspectorName = '',
  onUpdateAudit,
  onJumpToQrAudit,
  onSyncAuditToSheets,
  isSheetsConnected,
}: AnnualAuditSectionProps) {
  const [auditFilter, setAuditFilter] = useState<AuditStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [inspectorName, setInspectorName] = useState(
    defaultInspectorName || 'คณะกรรมการตรวจนับพัสดุ'
  );
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');

  useEffect(() => {
    if (defaultInspectorName) {
      setInspectorName(defaultInspectorName);
    }
  }, [defaultInspectorName]);

  const metrics = computeAssetMetrics(assets);
  const filtered = filterAuditAssets(assets, auditFilter, query);

  const handleExportCsv = () => {
    const csvContent = generateAuditCsv(assets, fiscalYear);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `annual-asset-audit-${fiscalYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openInspectorDrawer = (asset: Asset) => {
    if (expandedAssetId === asset.id) {
      setExpandedAssetId(null);
      return;
    }
    setExpandedAssetId(asset.id);
    setDraftNote(asset.auditNote || '');
    setDraftPhoto('');
  };

  const commitAudit = (asset: Asset, status: AuditStatus, useDraft = false) => {
    onUpdateAudit(
      asset.id,
      status,
      inspectorName.trim() || 'คณะกรรมการตรวจนับพัสดุ',
      useDraft ? draftNote : asset.auditNote,
      useDraft && draftPhoto ? draftPhoto : undefined
    );
    if (useDraft) {
      setExpandedAssetId(null);
      setDraftPhoto('');
    }
  };

  return (
    <section className="border-t border-[var(--border)] bg-white">
      {/* Header & Progress Band */}
      <div className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-[1240px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-5 md:border-r border-[var(--border)] px-6 md:px-10 py-9 space-y-2.5">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">05 /</span>ตรวจเช็คครุภัณฑ์ประจำปี พ.ศ. {fiscalYear}
            </span>
            <h1 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] text-[var(--foreground)] leading-[1.28]">
              บัญชีตรวจนับสภาพครุภัณฑ์
            </h1>
            <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
              ตรวจยืนยันการมีอยู่และสภาพอุปกรณ์ทุกรายการ รองรับการติ๊กตรวจทีละรายการ ถ่ายภาพยืนยันหน้างาน และส่งออกรายงานประจำปี
            </p>
          </div>

          <div className="md:col-span-7 px-6 md:px-10 py-9 flex flex-col justify-between gap-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="font-mono tabular-nums text-[28px] font-bold text-[var(--primary)]">
                  {metrics.auditPercent}%
                </div>
                <div className="text-[12px] font-medium text-[var(--muted-foreground)] mt-1">
                  ความคืบหน้ารวม
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-[28px] font-bold text-[#15803d]">
                  {metrics.auditVerifiedCount}
                </div>
                <div className="text-[12px] font-medium text-[var(--muted-foreground)] mt-1">
                  ตรวจพบปกติ
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-[28px] font-bold text-[var(--foreground)]">
                  {metrics.auditPendingCount}
                </div>
                <div className="text-[12px] font-medium text-[var(--muted-foreground)] mt-1">
                  ยังไม่ตรวจเช็ค
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-[28px] font-bold text-[#b91c1c]">
                  {metrics.auditIssueCount}
                </div>
                <div className="text-[12px] font-medium text-[var(--muted-foreground)] mt-1">
                  ชำรุด / ไม่พบ
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="w-full h-2 bg-white border border-[var(--border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--primary)] transition-all duration-300"
                  style={{ width: `${metrics.auditPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[12px] text-[var(--muted-foreground)] tabular-nums">
                  ตรวจนับแล้ว {metrics.auditedCount} จากทั้งหมด {metrics.total} รายการ
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออกรายงาน CSV</span>
                  </button>
                  {isSheetsConnected && onSyncAuditToSheets && (
                    <button
                      type="button"
                      onClick={onSyncAuditToSheets}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap"
                    >
                      <span>อัปเดตชีตตรวจประจำปี</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Inspector Toolbar */}
      <div className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `ทั้งหมด (${assets.length})` },
                { id: 'pending', label: `ยังไม่ตรวจ (${metrics.auditPendingCount})` },
                { id: 'verified', label: `ตรวจพบปกติ (${metrics.auditVerifiedCount})` },
                { id: 'issue', label: 'พบชำรุด' },
                { id: 'missing', label: 'ไม่พบ' },
              ] as const
            ).map((tab) => {
              const active = auditFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAuditFilter(tab.id)}
                  className={`h-9 px-3.5 rounded-[2px] text-[13px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--border)] bg-white text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหารหัส หรือชื่อครุภัณฑ์..."
                aria-label="ค้นหารายการตรวจเช็คประจำปี"
                className="w-full sm:w-60 h-10 pl-9 pr-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="audit-inspector"
                className="text-[12px] font-medium text-[var(--muted-foreground)] whitespace-nowrap"
              >
                ผู้ตรวจ:
              </label>
              <input
                id="audit-inspector"
                type="text"
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                className="h-10 w-44 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Checklist Rows */}
      <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-6">
        {filtered.length === 0 ? (
          <div className="py-16 text-center border border-[var(--border)] bg-[var(--card)]">
            <p className="text-[15px] text-[var(--muted-foreground)]">
              ไม่พบรายการครุภัณฑ์ที่ตรงกับเงื่อนไขการกรอง
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
            {filtered.map((asset) => {
              const isExpanded = expandedAssetId === asset.id;
              const auditColor =
                asset.auditStatus === 'verified'
                  ? 'text-[#15803d]'
                  : asset.auditStatus === 'issue'
                    ? 'text-[#b45309]'
                    : asset.auditStatus === 'missing'
                      ? 'text-[#b91c1c]'
                      : 'text-[var(--muted-foreground)]';

              return (
                <div key={asset.id} className="py-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-2">
                      <span className="font-mono text-[12px] font-medium text-[var(--primary)] block">
                        {asset.code}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                        {STATUS_LABELS[asset.status]}
                      </span>
                    </div>

                    <div className="lg:col-span-4 min-w-0">
                      <div className="text-[16px] font-medium text-[var(--foreground)]">
                        {asset.name}
                      </div>
                      <div className="text-[13px] text-[var(--muted-foreground)] mt-0.5">
                        {asset.department} · {asset.location}
                      </div>
                      {asset.auditNote && (
                        <div className="text-[12px] text-[var(--foreground)] mt-1">
                          บันทึกตรวจ: {asset.auditNote}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-2">
                      <span className={`text-[13px] font-semibold block ${auditColor}`}>
                        {AUDIT_STATUS_LABELS[asset.auditStatus]}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                        {asset.auditDate ? formatThaiDateTime(asset.auditDate) : 'รอการตรวจนับ'}
                      </span>
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center lg:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => commitAudit(asset, 'verified')}
                        aria-label={`ตรวจพบปกติ ${asset.code}`}
                        className={`h-9 px-3 rounded-[2px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                          asset.auditStatus === 'verified'
                            ? 'bg-[#15803d] text-white'
                            : 'border border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[#15803d] hover:text-[#15803d]'
                        }`}
                      >
                        พบปกติ
                      </button>
                      <button
                        type="button"
                        onClick={() => commitAudit(asset, 'issue')}
                        aria-label={`พบชำรุด ${asset.code}`}
                        className={`h-9 px-3 rounded-[2px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                          asset.auditStatus === 'issue'
                            ? 'bg-[#b45309] text-white'
                            : 'border border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[#b45309] hover:text-[#b45309]'
                        }`}
                      >
                        ชำรุด
                      </button>
                      <button
                        type="button"
                        onClick={() => commitAudit(asset, 'missing')}
                        aria-label={`ไม่พบ ${asset.code}`}
                        className={`h-9 px-3 rounded-[2px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                          asset.auditStatus === 'missing'
                            ? 'bg-[#b91c1c] text-white'
                            : 'border border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[#b91c1c] hover:text-[#b91c1c]'
                        }`}
                      >
                        ไม่พบ
                      </button>
                      <button
                        type="button"
                        onClick={() => openInspectorDrawer(asset)}
                        aria-label={`ถ่ายภาพและบันทึกตรวจ ${asset.code}`}
                        className="inline-flex items-center gap-1 h-9 px-3 rounded-[2px] border border-[var(--border)] bg-[var(--card)] text-[12px] font-medium text-[var(--foreground)] hover:border-[var(--primary)] whitespace-nowrap"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>ถ่ายรูป</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToQrAudit(asset)}
                        aria-label={`เปิดสแกน QR สำหรับ ${asset.code}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-[2px] border border-[var(--border)] bg-white text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                        title="สแกน QR / เช็คอินรายการนี้"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Photo & Note Audit Drawer */}
                  {isExpanded && (
                    <div className="mt-4 p-5 border border-[var(--border)] bg-[var(--card)] grid grid-cols-1 md:grid-cols-2 gap-5">
                      <PhotoCaptureControl
                        value={draftPhoto || asset.photoUrl}
                        onChange={setDraftPhoto}
                        label={`ถ่ายภาพหลักฐานการตรวจนับ (${asset.code})`}
                        compact
                      />
                      <div className="flex flex-col justify-between gap-4">
                        <div>
                          <label
                            htmlFor={`audit-note-${asset.id}`}
                            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                          >
                            หมายเหตุการตรวจเช็คประจำปี
                          </label>
                          <textarea
                            id={`audit-note-${asset.id}`}
                            rows={3}
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="ระบุตำแหน่งที่พบ สภาพการใช้งาน หรือเหตุผลกรณีชำรุด"
                            className="w-full p-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedAssetId(null)}
                            className="h-9 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)]"
                          >
                            ปิด
                          </button>
                          <button
                            type="button"
                            onClick={() => commitAudit(asset, 'verified', true)}
                            className="h-9 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium hover:bg-[#122a52]"
                          >
                            บันทึกตรวจพบปกติพร้อมรูป
                          </button>
                          <button
                            type="button"
                            onClick={() => commitAudit(asset, 'issue', true)}
                            className="h-9 px-4 rounded-[2px] bg-[#b45309] text-white text-[12px] font-medium hover:bg-[#92400e]"
                          >
                            บันทึกพบชำรุดพร้อมรูป
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
