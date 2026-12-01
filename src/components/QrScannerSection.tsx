import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Search } from 'lucide-react';
import { Asset, AssetCondition } from '../types/asset';
import {
  CONDITION_LABELS,
  STATUS_LABELS,
  CheckInOutPayload,
  extractAssetIdFromQr,
} from '../utils/assetLogic';
import { PhotoCaptureControl } from './PhotoCaptureControl';
import { QrCameraScanner } from './QrCameraScanner';

interface QrScannerSectionProps {
  assets: Asset[];
  fiscalYear: string;
  initialAssetId?: string | null;
  onCompleteAction: (payload: CheckInOutPayload) => void;
  onShowQr: (asset: Asset) => void;
}

export function QrScannerSection({
  assets,
  fiscalYear,
  initialAssetId,
  onCompleteAction,
  onShowQr,
}: QrScannerSectionProps) {
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    initialAssetId || assets[0]?.id || ''
  );

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) || null;

  const [actionType, setActionType] = useState<'check_out' | 'check_in' | 'audit'>('check_in');
  const [actorName, setActorName] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [condition, setCondition] = useState<AssetCondition>('excellent');
  const [note, setNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (initialAssetId) {
      setSelectedAssetId(initialAssetId);
    }
  }, [initialAssetId]);

  useEffect(() => {
    if (!selectedAsset) return;
    setActionType(selectedAsset.status === 'checked_out' ? 'check_in' : 'check_out');
    setDepartment(selectedAsset.department);
    setLocation(selectedAsset.location);
    setCondition(selectedAsset.condition);
    setActorName(
      selectedAsset.status === 'checked_out' &&
        selectedAsset.holder !== 'จัดเก็บภายในหน่วยงาน' &&
        selectedAsset.holder !== 'คลังกลางหน่วยงาน'
        ? selectedAsset.holder
        : ''
    );
    setNote('');
    setPhotoUrl('');
    setFormError(null);
  }, [selectedAsset?.id]);

  const resolveScannedCode = (rawCode: string): boolean => {
    const extracted = extractAssetIdFromQr(rawCode);
    const cleaned = extracted.toLowerCase();
    const rawLower = rawCode.trim().toLowerCase();
    if (!cleaned) return false;

    const exactMatch = assets.find(
      (a) =>
        a.code.toLowerCase() === cleaned ||
        a.code.toLowerCase() === rawLower ||
        a.id.toLowerCase() === cleaned ||
        (a.serialNumber && a.serialNumber.toLowerCase() === cleaned)
    );
    const matched =
      exactMatch ||
      assets.find(
        (a) =>
          a.code.trim() !== '' &&
          (cleaned.includes(a.code.toLowerCase()) || rawLower.includes(a.code.toLowerCase()))
      );

    if (matched) {
      setSelectedAssetId(matched.id);
      setManualCode(matched.code);
      setScanError(null);
      setScanMessage(`พบครุภัณฑ์ ID Asset: ${matched.code} — ${matched.name}`);
      setSuccessBanner(null);
      return true;
    }

    setManualCode(extracted);
    setScanError(`ไม่พบครุภัณฑ์ ID Asset "${extracted}" ในทะเบียนปัจจุบัน`);
    return false;
  };

  const handleManualLookup = (e: FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) {
      setScanError('กรุณากรอก ID Asset ก่อนค้นหา');
      return;
    }
    resolveScannedCode(manualCode);
  };

  const handleSubmitAction = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;

    if (!actorName.trim()) {
      setFormError('กรุณาระบุชื่อผู้เบิก / ผู้ส่งคืน / ผู้ตรวจเช็ค');
      return;
    }
    if (!location.trim()) {
      setFormError('กรุณาระบุสถานที่ใช้งานหรือจุดจัดเก็บ');
      return;
    }

    setFormError(null);
    onCompleteAction({
      assetId: selectedAsset.id,
      action: actionType,
      actorName: actorName.trim(),
      department: department.trim() || selectedAsset.department,
      location: location.trim(),
      condition,
      note: note.trim(),
      photoUrl: photoUrl || undefined,
      fiscalYear,
    });

    const actionText =
      actionType === 'check_out'
        ? 'บันทึกการเบิกใช้งานเรียบร้อยแล้ว'
        : actionType === 'check_in'
          ? 'บันทึกรับคืนเข้าหน่วยงานเรียบร้อยแล้ว'
          : 'บันทึกผลตรวจสภาพประจำปีเรียบร้อยแล้ว';
    setSuccessBanner(`${selectedAsset.code} — ${actionText}`);
    setNote('');
    setPhotoUrl('');
  };

  return (
    <section className="border-t border-[var(--border)] bg-white">
      <div className="mx-auto max-w-[1240px] grid grid-cols-1 lg:grid-cols-12">
        {/* Left Column: QR Scanner & Quick Code Lookup */}
        <div className="lg:col-span-5 lg:border-r border-[var(--border)] px-6 md:px-10 py-8 md:py-10 space-y-5">
          <div>
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">04 /</span>สแกน QR รับเข้า-คืน
            </span>
            <h1 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] text-[var(--foreground)] mt-1.5 leading-[1.26]">
              เช็คอินและรับคืนผ่าน QR Code
            </h1>
            <p className="text-[14px] text-[var(--muted-foreground)] mt-2 leading-[1.65]">
              สแกนป้าย QR บนตัวครุภัณฑ์ผ่านกล้องมือถือหรือโน้ตบุ๊กเพื่อดึงข้อมูลทันที พร้อมบันทึกภาพถ่ายสภาพอุปกรณ์แบบเรียลไทม์
            </p>
          </div>

          {/* Mobile-Ready Live Camera & Photo QR Scanner */}
          <QrCameraScanner onDecoded={(raw) => resolveScannedCode(raw)} />

          {/* Direct Code Lookup */}
          <form onSubmit={handleManualLookup} className="space-y-1.5">
            <label
              htmlFor="manual-qr-input"
              className="block text-[12px] font-medium text-[var(--muted-foreground)]"
            >
              หรือค้นหาด้วย ID Asset
            </label>
            <div className="flex gap-2">
              <input
                id="manual-qr-input"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="เช่น 002300005195"
                className="flex-1 h-10 px-3.5 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-[2px] border border-[var(--foreground)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>ดึงข้อมูล</span>
              </button>
            </div>
          </form>

          {scanMessage && (
            <div className="p-3 border border-[var(--primary)] bg-[var(--card)] text-[13px] text-[var(--primary)] font-medium">
              {scanMessage}
            </div>
          )}

          {scanError && (
            <div role="alert" className="p-3 border border-[#b91c1c] bg-[#fef2f2] text-[13px] text-[#b91c1c]">
              {scanError}
            </div>
          )}

          {/* Quick-pick asset list */}
          <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              เลือกครุภัณฑ์ด่วนเพื่อทดสอบสแกน
            </span>
            <div className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {assets.slice(0, 5).map((item) => {
                const isSelected = item.id === selectedAsset?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedAssetId(item.id);
                      setManualCode(item.code);
                      setScanMessage(`เลือกรายการ ${item.code} — ${item.name}`);
                      setScanError(null);
                      setSuccessBanner(null);
                    }}
                    className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-[var(--card)]' : 'bg-white hover:bg-[var(--card)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[12px] font-medium text-[var(--primary)] block">
                        {item.code}
                      </span>
                      <span className="text-[13px] text-[var(--foreground)] truncate block">
                        {item.name}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--muted-foreground)] whitespace-nowrap shrink-0">
                      {STATUS_LABELS[item.status]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Quick Check-in / Check-out / Audit Form */}
        <div className="lg:col-span-7 px-6 md:px-10 py-8 md:py-10">
          {!selectedAsset ? (
            <div className="border border-[var(--border)] bg-[var(--card)] p-10 text-center">
              <p className="text-[15px] text-[var(--muted-foreground)]">
                สแกน QR Code หรือเลือกรายการครุภัณฑ์ด้านซ้ายเพื่อเริ่มบันทึกรับเข้า-คืน
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {successBanner && (
                <div
                  role="status"
                  className="flex items-start gap-3 p-3.5 border border-[#15803d] bg-[#f0fdf4] text-[#15803d]"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="text-[14px] font-medium">{successBanner}</div>
                </div>
              )}

              {/* Selected Asset Summary Header */}
              <div className="border border-[var(--border)] bg-[var(--card)] p-4 flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-28 aspect-[4/3] border border-[var(--border)] bg-white overflow-hidden shrink-0">
                  {selectedAsset.photoUrl ? (
                    <img
                      src={selectedAsset.photoUrl}
                      alt={selectedAsset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-mono text-[10px] text-[var(--muted-foreground)]">
                      NO PHOTO
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-medium text-[var(--primary)]">
                      {selectedAsset.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => onShowQr(selectedAsset)}
                      className="text-[12px] font-medium text-[var(--muted-foreground)] hover:text-[var(--primary)] underline underline-offset-4"
                    >
                      ดูป้าย QR
                    </button>
                  </div>
                  <h2 className="text-[18px] font-semibold text-[var(--foreground)] leading-snug">
                    {selectedAsset.name}
                  </h2>
                  <p className="text-[13px] text-[var(--muted-foreground)]">
                    สถานะปัจจุบัน: <strong className="text-[var(--foreground)]">{STATUS_LABELS[selectedAsset.status]}</strong> · ผู้ดูแล: {selectedAsset.holder}
                  </p>
                </div>
              </div>

              {/* Action Type Segmented Selector */}
              <form onSubmit={handleSubmitAction} noValidate className="space-y-4">
                <div>
                  <span className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1.5">
                    ประเภทรายการดำเนินการ
                  </span>
                  <div className="grid grid-cols-3 border border-[var(--border)] divide-x divide-[var(--border)]">
                    {[
                      { id: 'check_out' as const, label: 'เบิกใช้งาน' },
                      { id: 'check_in' as const, label: 'ส่งคืนหน่วยงาน' },
                      { id: 'audit' as const, label: 'ตรวจสภาพประจำปี' },
                    ].map((tab) => {
                      const active = actionType === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActionType(tab.id)}
                          className={`h-10 px-3 text-[13px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-white text-[var(--foreground)] hover:bg-[var(--card)]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="tx-actor"
                      className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1"
                    >
                      {actionType === 'check_out'
                        ? 'ชื่อผู้เบิกใช้งาน *'
                        : actionType === 'check_in'
                          ? 'ชื่อผู้ส่งคืน / เจ้าหน้าที่รับคืน *'
                          : 'ชื่อผู้ตรวจเช็ค *'}
                    </label>
                    <input
                      id="tx-actor"
                      type="text"
                      value={actorName}
                      onChange={(e) => {
                        setActorName(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="เช่น ณัฐพล วงศ์สุวรรณ"
                      className="w-full h-10 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tx-department"
                      className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1"
                    >
                      ฝ่าย / แผนก
                    </label>
                    <input
                      id="tx-department"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tx-location"
                      className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1"
                    >
                      สถานที่ใช้งาน / จุดจัดเก็บ *
                    </label>
                    <input
                      id="tx-location"
                      type="text"
                      value={location}
                      onChange={(e) => {
                        setLocation(e.target.value);
                        setFormError(null);
                      }}
                      className="w-full h-10 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tx-condition"
                      className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1"
                    >
                      สภาพอุปกรณ์ขณะตรวจรับ
                    </label>
                    <select
                      id="tx-condition"
                      value={condition}
                      onChange={(e) => setCondition(e.target.value as AssetCondition)}
                      className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                    >
                      {(Object.keys(CONDITION_LABELS) as AssetCondition[]).map((key) => (
                        <option key={key} value={key}>
                          {CONDITION_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <PhotoCaptureControl
                  value={photoUrl}
                  onChange={setPhotoUrl}
                  label="ถ่ายภาพยืนยันสภาพอุปกรณ์ (อัปเดตภาพล่าสุดลงทะเบียน)"
                  compact
                />

                <div>
                  <label
                    htmlFor="tx-note"
                    className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1"
                  >
                    บันทึกเพิ่มเติม / รายละเอียดสภาพ
                  </label>
                  <textarea
                    id="tx-note"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="เช่น คืนพร้อมสายชาร์จและกระเป๋าครบ สภาพปกติ"
                    className="w-full p-3 rounded-[2px] border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-[13px] text-[#b91c1c]">
                    {formError}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)]">
                  <span className="text-[12px] text-[var(--muted-foreground)]">
                    ระบบจะอัปเดตสถานะบนแดชบอร์ดและประวัติการเคลื่อนไหวทันที
                  </span>
                  <button
                    type="submit"
                    className="h-11 px-7 rounded-[2px] bg-[var(--highlight)] text-white text-[14px] font-medium hover:bg-[#d9771c] transition-colors whitespace-nowrap"
                  >
                    {actionType === 'check_out'
                      ? 'ยืนยันเบิกใช้งาน'
                      : actionType === 'check_in'
                        ? 'ยืนยันส่งคืนหน่วยงาน'
                        : 'ยืนยันผลตรวจสภาพ'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
