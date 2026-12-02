import { FormEvent, useEffect, useRef, useState } from 'react';
import { QrCode, X } from 'lucide-react';
import {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetFormInput,
  AssetStatus,
  CategoryOption,
  DepartmentOption,
  LocationOption,
} from '../types/asset';
import {
  CONDITION_LABELS,
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LOCATIONS,
  STATUS_LABELS,
  extractAssetIdFromQr,
  getCategoryLabel,
  getCurrentThaiFiscalYear,
  validateAssetInput,
} from '../utils/assetLogic';
import { PhotoCaptureControl } from './PhotoCaptureControl';
import { QrCameraScanner } from './QrCameraScanner';

interface AssetFormModalProps {
  isOpen: boolean;
  editingAsset: Asset | null;
  existingAssets: Asset[];
  categories?: CategoryOption[];
  departments?: DepartmentOption[];
  locations?: LocationOption[];
  onClose: () => void;
  onSave: (input: AssetFormInput, editingId?: string) => void;
}

const CUSTOM_LOCATION_VALUE = '__custom__';

function createInitialForm(
  editingAsset: Asset | null,
  categories: CategoryOption[],
  departments: DepartmentOption[],
  locations: LocationOption[]
): AssetFormInput {
  if (editingAsset) {
    return {
      code: editingAsset.code,
      name: editingAsset.name,
      category: getCategoryLabel(editingAsset.category, categories),
      serialNumber: editingAsset.serialNumber || '',
      location: editingAsset.location,
      department: editingAsset.department,
      holder: editingAsset.holder,
      status: editingAsset.status,
      condition: editingAsset.condition,
      purchaseYear: editingAsset.purchaseYear,
      purchaseValue: editingAsset.purchaseValue,
      photoUrl: editingAsset.photoUrl,
      notes: editingAsset.notes,
    };
  }

  return {
    code: '',
    name: '',
    category: categories[0]?.label || 'คอมพิวเตอร์ / ไอที',
    serialNumber: '',
    location: locations[0]?.label || '',
    department: departments[0]?.label || '',
    holder: 'จัดเก็บภายในหน่วยงาน',
    status: 'available',
    condition: 'excellent',
    purchaseYear: getCurrentThaiFiscalYear(),
    purchaseValue: 0,
    photoUrl: '',
    notes: '',
  };
}

export function AssetFormModal({
  isOpen,
  editingAsset,
  existingAssets,
  categories = DEFAULT_CATEGORIES,
  departments = DEFAULT_DEPARTMENTS,
  locations = DEFAULT_LOCATIONS,
  onClose,
  onSave,
}: AssetFormModalProps) {
  const [form, setForm] = useState<AssetFormInput>(() =>
    createInitialForm(editingAsset, categories, departments, locations)
  );
  const [errors, setErrors] = useState<Partial<Record<keyof AssetFormInput, string>>>({});
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [useCustomLocation, setUseCustomLocation] = useState(false);
  const initialSnapshotRef = useRef<string>('');

  useEffect(() => {
    if (isOpen) {
      const initial = createInitialForm(editingAsset, categories, departments, locations);
      setForm(initial);
      initialSnapshotRef.current = JSON.stringify(initial);
      setErrors({});
      setShowDiscardConfirm(false);
      setShowQrScanner(false);
      const inPresetList = locations.some((l) => l.label === initial.location);
      setUseCustomLocation(Boolean(initial.location && !inPresetList));
    }
    // Intentionally omit existingAssets/categories/departments/locations so background syncs don't wipe user input while typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingAsset?.id]);

  const isDirty = isOpen && JSON.stringify(form) !== initialSnapshotRef.current;

  const requestClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showQrScanner) {
          setShowQrScanner(false);
        } else if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isOpen) return null;

  const handleQrDecoded = (rawText: string) => {
    const extracted = extractAssetIdFromQr(rawText);
    if (extracted) {
      setForm((prev) => ({ ...prev, code: extracted }));
      setErrors((prev) => ({ ...prev, code: undefined }));
    }
    setShowQrScanner(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateAssetInput(form, existingAssets, editingAsset?.id);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    onSave(
      {
        ...form,
        code: form.code.trim(),
        name: form.name.trim(),
        serialNumber: form.serialNumber.trim(),
        location: form.location.trim(),
        department: form.department.trim(),
        holder: form.holder.trim() || 'จัดเก็บภายในหน่วยงาน',
        purchaseYear: form.purchaseYear.trim() || getCurrentThaiFiscalYear(),
        notes: form.notes.trim(),
      },
      editingAsset?.id
    );
  };

  // NOTE: Intentionally NO backdrop click-to-close on this form modal so selecting/dragging text
  // or moving the mouse outside the modal box never accidentally closes it and loses input.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161d28]/50 p-4 overflow-y-auto no-print"
    >
      <div className="w-full max-w-[760px] bg-white border border-[var(--border)] rounded-[2px] my-6 max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] block">
              {editingAsset ? 'แก้ไขข้อมูลครุภัณฑ์' : 'ลงทะเบียนครุภัณฑ์ใหม่'}
            </span>
            <h2
              id="asset-form-title"
              className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--foreground)] mt-0.5"
            >
              {editingAsset
                ? `${editingAsset.code} — ${editingAsset.name}`
                : 'เพิ่มรายการเข้าทะเบียนครุภัณฑ์หน่วยงาน'}
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-9 h-9 inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="ปิดหน้าต่างแบบฟอร์ม"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {showDiscardConfirm && (
          <div className="px-6 py-3.5 bg-[#fef2f2] border-b border-[#fecaca] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <span className="text-[13px] font-medium text-[#b91c1c]">
              คุณมีข้อมูลที่ยังไม่ได้บันทึก ต้องการปิดหน้าต่างและละทิ้งข้อมูลหรือไม่?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="h-8 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)]"
              >
                พิมพ์ต่อ
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-[2px] bg-[#b91c1c] text-white text-[12px] font-medium"
              >
                ปิดโดยไม่บันทึก
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="overflow-y-auto flex-1">
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* ID Asset + QR Code Scan button */}
              <div className="md:col-span-2 space-y-2.5">
                <label
                  htmlFor="asset-code"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]"
                >
                  ID Asset *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="asset-code"
                    type="text"
                    value={form.code}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, code: e.target.value }));
                      setErrors((prev) => ({ ...prev, code: undefined }));
                    }}
                    placeholder="สแกน QR Code หรือกรอก เช่น 002300005195"
                    className="flex-1 h-11 px-3.5 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowQrScanner((prev) => !prev)}
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{showQrScanner ? 'ปิดกล้องสแกน' : 'สแกน QR ป้ายครุภัณฑ์'}</span>
                  </button>
                </div>

                {showQrScanner && (
                  <QrCameraScanner
                    compact
                    autoStart
                    onDecoded={handleQrDecoded}
                    onCancel={() => setShowQrScanner(false)}
                  />
                )}

                {errors.code && (
                  <p role="alert" className="text-[12px] text-[#b91c1c]">
                    {errors.code}
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="asset-name"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  ชื่อรายการครุภัณฑ์ / ยี่ห้อ-รุ่น *
                </label>
                <input
                  id="asset-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, name: e.target.value }));
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="เช่น Notebook Lenovo ThinkStation L14 Gen2"
                  className="w-full h-11 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
                {errors.name && (
                  <p role="alert" className="mt-1.5 text-[12px] text-[#b91c1c]">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="asset-category"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  หมวดหมู่ครุภัณฑ์
                </label>
                <select
                  id="asset-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, category: e.target.value as AssetCategory }))
                  }
                  className="w-full h-11 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.key} value={cat.label}>
                      {cat.label}
                    </option>
                  ))}
                  {!categories.some((c) => c.label === form.category) && form.category && (
                    <option value={form.category}>{form.category}</option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="asset-status"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  สถานะปัจจุบัน
                </label>
                <select
                  id="asset-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, status: e.target.value as AssetStatus }))
                  }
                  className="w-full h-11 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  {(Object.keys(STATUS_LABELS) as AssetStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="asset-department"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  ฝ่าย / หน่วยงานรับผิดชอบ *
                </label>
                <select
                  id="asset-department"
                  value={form.department}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, department: e.target.value }));
                    setErrors((prev) => ({ ...prev, department: undefined }));
                  }}
                  className="w-full h-11 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  <option value="">-- เลือกหน่วยงานรับผิดชอบ --</option>
                  {departments.map((dept) => (
                    <option key={dept.key} value={dept.label}>
                      {dept.label}
                    </option>
                  ))}
                  {form.department && !departments.some((d) => d.label === form.department) && (
                    <option value={form.department}>{form.department}</option>
                  )}
                </select>
                {errors.department && (
                  <p role="alert" className="mt-1.5 text-[12px] text-[#b91c1c]">
                    {errors.department}
                  </p>
                )}
              </div>

              {/* Location Selector + Custom option */}
              <div className="space-y-2">
                <label
                  htmlFor="asset-location-select"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]"
                >
                  สถานที่จัดเก็บ / จุดใช้งาน *
                </label>
                <select
                  id="asset-location-select"
                  value={useCustomLocation ? CUSTOM_LOCATION_VALUE : form.location}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === CUSTOM_LOCATION_VALUE) {
                      setUseCustomLocation(true);
                      setForm((prev) => ({ ...prev, location: '' }));
                    } else {
                      setUseCustomLocation(false);
                      setForm((prev) => ({ ...prev, location: val }));
                    }
                    setErrors((prev) => ({ ...prev, location: undefined }));
                  }}
                  className="w-full h-11 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  <option value="">-- เลือกสถานที่จัดเก็บ --</option>
                  {locations.map((loc) => (
                    <option key={loc.key} value={loc.label}>
                      {loc.label}
                    </option>
                  ))}
                  <option value={CUSTOM_LOCATION_VALUE}>+ ระบุสถานที่เอง...</option>
                </select>

                {useCustomLocation && (
                  <input
                    id="asset-location-custom"
                    type="text"
                    value={form.location}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, location: e.target.value }));
                      setErrors((prev) => ({ ...prev, location: undefined }));
                    }}
                    placeholder="พิมพ์ชื่อห้องหรือจุดจัดเก็บ..."
                    className="w-full h-10 px-3.5 rounded-[2px] border border-[var(--primary)] bg-white text-[14px] text-[var(--foreground)] focus:outline-none"
                  />
                )}

                {errors.location && (
                  <p role="alert" className="text-[12px] text-[#b91c1c]">
                    {errors.location}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="asset-holder"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  ผู้ถือครอง / ผู้ดูแล
                </label>
                <input
                  id="asset-holder"
                  type="text"
                  value={form.holder}
                  onChange={(e) => setForm((prev) => ({ ...prev, holder: e.target.value }))}
                  placeholder="จัดเก็บภายในหน่วยงาน หรือชื่อผู้ดูแล"
                  className="w-full h-11 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="asset-condition"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  สภาพอุปกรณ์
                </label>
                <select
                  id="asset-condition"
                  value={form.condition}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, condition: e.target.value as AssetCondition }))
                  }
                  className="w-full h-11 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                >
                  {(Object.keys(CONDITION_LABELS) as AssetCondition[]).map((key) => (
                    <option key={key} value={key}>
                      {CONDITION_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="asset-year"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  ปีงบประมาณที่จัดซื้อ (พ.ศ.)
                </label>
                <input
                  id="asset-year"
                  type="text"
                  value={form.purchaseYear}
                  onChange={(e) => setForm((prev) => ({ ...prev, purchaseYear: e.target.value }))}
                  placeholder="2569"
                  className="w-full h-11 px-3.5 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="asset-value"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
                >
                  มูลค่าจัดซื้อ (บาท)
                </label>
                <input
                  id="asset-value"
                  type="number"
                  min={0}
                  value={form.purchaseValue}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, purchaseValue: Number(e.target.value) }));
                    setErrors((prev) => ({ ...prev, purchaseValue: undefined }));
                  }}
                  className="w-full h-11 px-3.5 rounded-[2px] border border-[var(--border)] bg-white font-mono tabular-nums text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                />
                {errors.purchaseValue && (
                  <p role="alert" className="mt-1.5 text-[12px] text-[#b91c1c]">
                    {errors.purchaseValue}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border)]">
              <PhotoCaptureControl
                value={form.photoUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, photoUrl: url }))}
                label="ถ่ายภาพหรืออัปโหลดรูปสภาพอุปกรณ์ (รองรับ PC / Notebook / มือถือ)"
              />
            </div>

            <div>
              <label
                htmlFor="asset-notes"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)] mb-1.5"
              >
                หมายเหตุ / อุปกรณ์เสริมประกอบ
              </label>
              <textarea
                id="asset-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="ระบุอุปกรณ์เสริม สภาพรอยขีดข่วน หรือรายละเอียดการรับประกัน"
                className="w-full p-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 px-6 py-4 border-t border-[var(--border)] bg-[var(--card)] sticky bottom-0">
            <button
              type="button"
              onClick={requestClose}
              className="h-11 px-5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="h-11 px-6 rounded-[2px] bg-[var(--primary)] text-white text-[14px] font-medium hover:bg-[#122a52] transition-colors"
            >
              {editingAsset ? 'บันทึกการแก้ไข' : 'ลงทะเบียนครุภัณฑ์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
