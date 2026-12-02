import { useState } from 'react';
import { Plus, QrCode, ScanLine, Search } from 'lucide-react';
import { Asset, AssetCategory, AssetStatus, CategoryOption } from '../types/asset';
import {
  AUDIT_STATUS_LABELS,
  CONDITION_LABELS,
  DEFAULT_CATEGORIES,
  STATUS_LABELS,
  filterAssets,
  formatThaiDateTime,
  getCategoryLabel,
  matchesCategory,
} from '../utils/assetLogic';

interface AssetRegistrySectionProps {
  assets: Asset[];
  categories?: CategoryOption[];
  onAddAsset: () => void;
  onSelectAsset: (asset: Asset) => void;
  onShowQr: (asset: Asset) => void;
  onQuickCheckInOut: (asset: Asset) => void;
}

export function AssetRegistrySection({
  assets,
  categories = DEFAULT_CATEGORIES,
  onAddAsset,
  onSelectAsset,
  onShowQr,
  onQuickCheckInOut,
}: AssetRegistrySectionProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssetStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<AssetCategory | 'all'>('all');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Include any extra category values typed directly in Google Sheets so every row is filterable
  const allCategoryOptions: CategoryOption[] = [...categories];
  for (const item of assets) {
    const rawCat = (item.category || '').trim();
    if (!rawCat) continue;
    const alreadyCovered = allCategoryOptions.some((c) =>
      matchesCategory(rawCat, c.key, allCategoryOptions)
    );
    if (!alreadyCovered) {
      allCategoryOptions.push({ key: rawCat, label: rawCat });
    }
  }

  const filtered = filterAssets(
    assets,
    {
      query,
      status: statusFilter,
      category: categoryFilter,
    },
    allCategoryOptions
  );

  const statusTone = (status: AssetStatus) => {
    if (status === 'available') return 'text-[#15803d]';
    if (status === 'checked_out') return 'text-[var(--primary)]';
    if (status === 'maintenance') return 'text-[#b45309]';
    return 'text-[#b91c1c]';
  };

  return (
    <section className="border-t border-[var(--border)] bg-white">
      {/* Header Band */}
      <div className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-[1240px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 md:border-r border-[var(--border)] px-6 md:px-10 py-9">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">03 /</span>ทะเบียนครุภัณฑ์หน่วยงาน
            </span>
            <p className="tabular-nums text-[13px] font-medium text-[var(--foreground)] mt-2.5">
              แสดง {filtered.length} จาก {assets.length} รายการ
            </p>
          </div>
          <div className="md:col-span-8 px-6 md:px-10 py-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] text-[var(--foreground)] leading-[1.28]">
                รายการสินทรัพย์และสถานะปัจจุบัน
              </h1>
              <p className="text-[14px] text-[var(--muted-foreground)] mt-2">
                คลิกที่รายการใดก็ได้เพื่อดูภาพถ่ายสภาพอุปกรณ์ ประวัติเบิก-คืน หรือพิมพ์ป้ายสติกเกอร์ QR Code
              </p>
            </div>
            <button
              type="button"
              onClick={onAddAsset}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มครุภัณฑ์ใหม่</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'ทุกสถานะ' },
                { id: 'available', label: 'พร้อมใช้งาน' },
                { id: 'checked_out', label: 'กำลังเบิกใช้งาน' },
                { id: 'maintenance', label: 'ส่งซ่อมบำรุง' },
                { id: 'damaged', label: 'ชำรุด' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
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
            <select
              aria-label="กรองตามหมวดหมู่ครุภัณฑ์"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AssetCategory | 'all')}
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
            >
              <option value="all">ทุกหมวดหมู่</option>
              {allCategoryOptions.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหา ID Asset ชื่อ ผู้ดูแล สถานที่..."
                aria-label="ค้นหาทะเบียนครุภัณฑ์"
                className="w-full sm:w-64 h-10 pl-9 pr-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Swiss Hairline Rows (Effect 3) */}
      <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-6">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center border border-[var(--border)] bg-[var(--card)] space-y-4">
            <p className="text-[15px] text-[var(--muted-foreground)]">
              ไม่พบรายการครุภัณฑ์ที่ตรงกับคำค้นหาหรือตัวกรองที่เลือก
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className="h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)]"
              >
                ล้างตัวกรองทั้งหมด
              </button>
              <button
                type="button"
                onClick={onAddAsset}
                className="h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium"
              >
                เพิ่มครุภัณฑ์ใหม่
              </button>
            </div>
          </div>
        ) : (
          <div className="border-t border-[var(--border)]">
            {/* Desktop column headers */}
            <div className="hidden md:grid grid-cols-12 gap-4 py-3 border-b border-[var(--border)] text-[12px] font-medium text-[var(--muted-foreground)]">
              <div className="col-span-2">ID Asset / หมวดหมู่</div>
              <div className="col-span-4">รายการครุภัณฑ์ / สถานที่</div>
              <div className="col-span-2">ผู้ถือครอง</div>
              <div className="col-span-2">สถานะ / สภาพ</div>
              <div className="col-span-2 text-right">การดำเนินการ</div>
            </div>

            {filtered.map((asset) => (
              <div
                key={asset.id}
                className="group grid grid-cols-1 md:grid-cols-12 items-center gap-4 border-b border-[var(--border)] py-5 transition-colors hover:bg-[var(--card)]"
              >
                {/* Code & Category */}
                <div className="md:col-span-2 flex items-center justify-between md:block">
                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset)}
                    className="font-mono text-[13px] font-medium text-[var(--primary)] hover:underline underline-offset-4 text-left"
                  >
                    {asset.code}
                  </button>
                  <span className="text-[12px] text-[var(--muted-foreground)] md:block md:mt-0.5">
                    {getCategoryLabel(asset.category, categories)}
                  </span>
                </div>

                {/* Thumbnail + Name + Location */}
                <div className="md:col-span-4 flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset)}
                    className="w-16 h-12 shrink-0 border border-[var(--border)] bg-[var(--card)] overflow-hidden rounded-[2px]"
                    aria-label={`ดูรายละเอียด ${asset.name}`}
                  >
                    {asset.photoUrl && !brokenImages[asset.id] ? (
                      <img
                        src={asset.photoUrl}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [asset.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-mono text-[9px] text-[var(--muted-foreground)]">
                        IMG
                      </div>
                    )}
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectAsset(asset)}
                      className="text-[16px] font-medium text-[var(--foreground)] hover:text-[var(--primary)] text-left block truncate max-w-full"
                    >
                      {asset.name}
                    </button>
                    <div className="text-[12px] text-[var(--muted-foreground)] truncate mt-0.5">
                      {asset.location}
                    </div>
                  </div>
                </div>

                {/* Holder & Department */}
                <div className="md:col-span-2 min-w-0">
                  <div className="text-[14px] text-[var(--foreground)] truncate">
                    {asset.holder}
                  </div>
                  <div className="text-[12px] text-[var(--muted-foreground)] truncate">
                    {asset.department}
                  </div>
                </div>

                {/* Status & Condition (Zero-pill unboxed typography) */}
                <div className="md:col-span-2">
                  <div className={`text-[13px] font-semibold ${statusTone(asset.status)}`}>
                    {STATUS_LABELS[asset.status]}
                  </div>
                  <div className="text-[12px] text-[var(--muted-foreground)] mt-0.5">
                    {CONDITION_LABELS[asset.condition]} · {AUDIT_STATUS_LABELS[asset.auditStatus]}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--muted-foreground)] md:hidden mt-1">
                    อัปเดต {formatThaiDateTime(asset.lastUpdated)}
                  </div>
                </div>

                {/* Actions */}
                <div className="md:col-span-2 flex items-center md:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onQuickCheckInOut(asset)}
                    aria-label={`เช็คอินหรือรับคืน ${asset.code}`}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors whitespace-nowrap"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    <span>{asset.status === 'checked_out' ? 'รับคืน' : 'เบิกใช้'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onShowQr(asset)}
                    aria-label={`พิมพ์ป้าย QR สำหรับ ${asset.code}`}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-[2px] border border-[var(--border)] bg-white text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:border-[var(--primary)] transition-colors"
                    title="ดูป้าย QR"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset)}
                    aria-label={`เปิดดูข้อมูล ${asset.code}`}
                    className="hidden md:inline-flex items-center justify-center w-8 h-9 text-[var(--muted-foreground)] group-hover:text-[var(--primary)] transition-transform duration-200 group-hover:translate-x-1"
                  >
                    →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
