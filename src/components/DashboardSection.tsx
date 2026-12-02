import { motion } from 'motion/react';
import {
  AppView,
  Asset,
  AssetTransaction,
  CategoryOption,
  SpreadsheetConnection,
} from '../types/asset';
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  DEFAULT_CATEGORIES,
  STATUS_LABELS,
  computeAssetMetrics,
  formatThaiDateTime,
  matchesCategory,
} from '../utils/assetLogic';
import { MetricCounter } from './MetricCounter';

interface DashboardSectionProps {
  assets: Asset[];
  transactions: AssetTransaction[];
  categories?: CategoryOption[];
  fiscalYear: string;
  connection: SpreadsheetConnection | null;
  onNavigate: (view: AppView) => void;
  onOpenAddAsset: () => void;
  onSelectAsset: (asset: Asset) => void;
  onQuickCheckInOut: (asset: Asset) => void;
}

const EASE_SWISS = [0.16, 1, 0.3, 1] as const;

export function DashboardSection({
  assets,
  transactions,
  categories = DEFAULT_CATEGORIES,
  fiscalYear,
  connection,
  onNavigate,
  onOpenAddAsset,
  onSelectAsset,
  onQuickCheckInOut,
}: DashboardSectionProps) {
  const metrics = computeAssetMetrics(assets);

  const categoryBreakdown = categories.map((cat) => {
    const items = assets.filter((a) => matchesCategory(a.category, cat.key, categories));
    return {
      key: cat.key,
      label: cat.label,
      count: items.length,
      checkedOut: items.filter((a) => a.status === 'checked_out').length,
    };
  });

  const attentionAssets = assets.filter(
    (a) => a.status === 'checked_out' || a.status === 'maintenance' || a.status === 'damaged'
  );

  return (
    <div>
      {/* Section 1: Restrained Swiss-Grid Hero (Type-Dominant) */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 pt-14 md:pt-20 pb-12 md:pb-16">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-9 space-y-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_SWISS }}
                className="text-[12px] font-medium tracking-[0.02em] text-[var(--muted-foreground)]"
              >
                ระบบจัดการสินทรัพย์หน่วยงาน · <span className="font-mono uppercase tracking-[0.1em]">GOOGLE SHEETS</span> · ปีงบประมาณ <span className="font-mono">{fiscalYear}</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.06, ease: EASE_SWISS }}
                className="text-[34px] sm:text-[44px] md:text-[54px] font-semibold tracking-[-0.02em] leading-[1.24] text-[var(--foreground)] text-balance"
              >
                ติดตามสถานะครุภัณฑ์ทุกชิ้น
                <br />
                เช็คอิน-รับคืนผ่าน QR
                <br />
                และตรวจนับประจำปีได้ในที่เดียว
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14, ease: EASE_SWISS }}
                className="max-w-[600px] text-[16px] md:text-[17px] font-normal leading-[1.72] text-[var(--muted-foreground)]"
              >
                ออกแบบมาเพื่อหน่วยงานขนาดเล็กถึงกลาง รองรับทั้ง PC โน้ตบุ๊ก และมือถือ สแกน QR Code เพื่อเบิก-คืน ถ่ายภาพยืนยันสภาพอุปกรณ์หน้างาน และเชื่อมต่อ Google Sheets เป็นฐานข้อมูลกลาง
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.22, ease: EASE_SWISS }}
                className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2"
              >
                <button
                  type="button"
                  onClick={() => onNavigate('scanner')}
                  className="h-12 px-7 rounded-[2px] bg-[var(--primary)] text-white text-[14px] font-medium hover:bg-[#122a52] transition-colors whitespace-nowrap"
                >
                  สแกน QR เช็คอิน / รับคืน
                </button>
                <button
                  type="button"
                  onClick={onOpenAddAsset}
                  className="h-12 px-6 rounded-[2px] border border-[var(--border)] bg-white text-[14px] font-medium text-[var(--foreground)] hover:border-[var(--primary)] transition-colors whitespace-nowrap"
                >
                  ลงทะเบียนครุภัณฑ์ใหม่
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('registry')}
                  className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--primary)] hover:underline underline-offset-4 py-2 whitespace-nowrap"
                >
                  <span>ดูทะเบียนครุภัณฑ์ทั้งหมด</span>
                  <span aria-hidden="true">→</span>
                </button>
              </motion.div>
            </div>
          </div>

          {/* Bottom Hero Hairline Metadata Strip */}
          <div className="mt-12 pt-5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4 text-[11px] text-[var(--muted-foreground)]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono uppercase tracking-[0.12em]">
              <span>QR CHECK-IN / RETURN</span>
              <span aria-hidden="true">·</span>
              <span>LIVE CONDITION PHOTO</span>
              <span aria-hidden="true">·</span>
              <span>ANNUAL AUDIT {fiscalYear}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sheets')}
              className="text-[12px] font-medium text-[var(--primary)] hover:underline underline-offset-4 text-left"
            >
              {connection
                ? `Auto-Sync เชื่อมต่อแล้ว: ${connection.spreadsheetTitle}`
                : 'โหมดข้อมูลในเครื่อง · คลิกเชื่อมต่อฐานข้อมูล →'}
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Metrics Band (4-col Hairline Grid on --card) */}
      <section className="border-t border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-[1240px] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-[var(--border)]">
          <div className="px-6 md:px-10 py-9 border-r border-[var(--border)]">
            <div className="text-[38px] md:text-[50px] leading-none tracking-[-0.03em] text-[var(--foreground)]">
              <MetricCounter value={metrics.total} />
            </div>
            <div className="text-[13px] font-medium text-[var(--foreground)] mt-3">
              ครุภัณฑ์ทั้งหมดในระบบ
            </div>
            <div className="font-mono tabular-nums text-[12px] text-[var(--muted-foreground)] mt-1">
              มูลค่ารวม ฿{metrics.totalValue.toLocaleString('th-TH')}
            </div>
          </div>

          <div className="px-6 md:px-10 py-9 lg:border-r border-[var(--border)]">
            <div className="text-[38px] md:text-[50px] leading-none tracking-[-0.03em] text-[#15803d]">
              <MetricCounter value={metrics.available} />
            </div>
            <div className="text-[13px] font-medium text-[var(--foreground)] mt-3">
              พร้อมใช้งานในหน่วยงาน
            </div>
            <div className="text-[12px] text-[var(--muted-foreground)] mt-1">
              สภาพสมบูรณ์พร้อมใช้งาน
            </div>
          </div>

          <div className="px-6 md:px-10 py-9 border-r border-[var(--border)]">
            <div className="text-[38px] md:text-[50px] leading-none tracking-[-0.03em] text-[var(--primary)]">
              <MetricCounter value={metrics.checkedOut} />
            </div>
            <div className="text-[13px] font-medium text-[var(--foreground)] mt-3">
              กำลังเบิกใช้งาน
            </div>
            <div className="text-[12px] text-[var(--muted-foreground)] mt-1">
              ซ่อมบำรุง / ชำรุด {metrics.maintenance + metrics.damaged} รายการ
            </div>
          </div>

          <div className="px-6 md:px-10 py-9">
            <div className="text-[38px] md:text-[50px] leading-none tracking-[-0.03em] text-[var(--foreground)]">
              <MetricCounter value={metrics.auditPercent} suffix="%" />
            </div>
            <div className="text-[13px] font-medium text-[var(--foreground)] mt-3">
              ตรวจเช็คประจำปี {fiscalYear}
            </div>
            <div className="font-mono tabular-nums text-[12px] text-[var(--muted-foreground)] mt-1">
              ตรวจแล้ว {metrics.auditedCount} / {metrics.total} รายการ
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: 01 / Category Overview (Effect 1 Hairline Grid) */}
      <section className="border-t border-[var(--border)] bg-white">
        <div className="mx-auto max-w-[1240px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 md:border-r border-[var(--border)] px-6 md:px-10 py-12 md:py-16 space-y-3">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">01 /</span>ภาพรวมตามหมวดหมู่
            </span>
            <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
              แบ่งโครงสร้างครุภัณฑ์ออกเป็น 4 กลุ่มหลักเพื่อให้ง่ายต่อการตรวจสอบสภาพและการเบิกจ่ายภายในหน่วยงาน
            </p>
          </div>

          <div className="md:col-span-8 px-6 md:px-10 py-12 md:py-16">
            <h2 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] leading-[1.28] text-[var(--foreground)] mb-8">
              สัดส่วนครุภัณฑ์แต่ละหมวดหมู่
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-[var(--border)]">
              {categoryBreakdown.map((cat, idx) => (
                <div
                  key={cat.key}
                  className={`py-6 border-b border-[var(--border)] ${
                    idx % 2 === 0 ? 'sm:pr-8 sm:border-r' : 'sm:pl-8'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                      0{idx + 1}
                    </span>
                    <span className="font-mono tabular-nums text-[24px] font-semibold text-[var(--foreground)]">
                      {cat.count}
                    </span>
                  </div>
                  <h3 className="text-[18px] font-medium text-[var(--foreground)] mt-2">
                    {cat.label}
                  </h3>
                  <p className="text-[13px] text-[var(--muted-foreground)] mt-1.5">
                    กำลังใช้งาน {cat.checkedOut} รายการ · พร้อมใช้งาน{' '}
                    {Math.max(0, cat.count - cat.checkedOut)} รายการ
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: 02 / Active Check-Outs & Maintenance (Effect 3 Case Study Rows on --card) */}
      <section className="border-t border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-[1240px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 md:border-r border-[var(--border)] px-6 md:px-10 py-12 md:py-16 space-y-4">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">02 /</span>รายการที่ต้องติดตาม
            </span>
            <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
              ครุภัณฑ์ที่อยู่ระหว่างการใช้งาน ส่งซ่อมบำรุง หรือแจ้งชำรุดภายในหน่วยงาน สามารถกดอัปเดตสถานะหรือดูสภาพล่าสุดได้ทันที
            </p>
            <button
              type="button"
              onClick={() => onNavigate('registry')}
              className="text-[13px] font-medium text-[var(--primary)] hover:underline underline-offset-4"
            >
              → เปิดทะเบียนทั้งหมด
            </button>
          </div>

          <div className="md:col-span-8 px-6 md:px-10 py-12 md:py-16">
            <h2 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] leading-[1.28] text-[var(--foreground)] mb-6">
              อุปกรณ์กำลังใช้งานและรอซ่อมบำรุง
            </h2>

            {attentionAssets.length === 0 ? (
              <div className="border border-[var(--border)] bg-white p-8 text-[14px] text-[var(--muted-foreground)]">
                ครุภัณฑ์ทุกรายการภายในหน่วยงานอยู่ในสภาพปกติและพร้อมใช้งานครบถ้วน
              </div>
            ) : (
              <div className="border-t border-[var(--border)]">
                {attentionAssets.map((item) => (
                  <div
                    key={item.id}
                    className="group grid grid-cols-1 md:grid-cols-12 items-baseline gap-3 md:gap-4 border-b border-[var(--border)] py-5 transition-colors hover:bg-white px-2 -mx-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectAsset(item)}
                      className="md:col-span-3 font-mono text-[12px] font-medium text-[var(--primary)] text-left"
                    >
                      {item.code}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAsset(item)}
                      className="md:col-span-5 text-left"
                    >
                      <span className="text-[16px] font-medium text-[var(--foreground)] block">
                        {item.name}
                      </span>
                      <span className="text-[12px] text-[var(--muted-foreground)]">
                        ผู้ถือครอง: {item.holder} · {item.location}
                      </span>
                    </button>
                    <div className="md:col-span-2 text-[12px] font-medium text-[var(--muted-foreground)]">
                      {STATUS_LABELS[item.status]}
                    </div>
                    <div className="md:col-span-2 md:text-right">
                      <button
                        type="button"
                        onClick={() => onQuickCheckInOut(item)}
                        className="font-mono text-[12px] text-[var(--primary)] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        {item.status === 'checked_out' ? 'รับคืน →' : 'อัปเดต →'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 5: 03 / Recent Movement Log */}
      <section className="border-t border-[var(--border)] bg-white">
        <div className="mx-auto max-w-[1240px] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 md:border-r border-[var(--border)] px-6 md:px-10 py-12 md:py-16 space-y-3">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">03 /</span>ความเคลื่อนไหวล่าสุด
            </span>
            <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
              บันทึกเวลาแบบเรียลไทม์ทุกครั้งที่มีการสแกน QR รับเข้า-คืน หรือตรวจเช็คสภาพประจำปี
            </p>
          </div>

          <div className="md:col-span-8 px-6 md:px-10 py-12 md:py-16">
            <h2 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] leading-[1.28] text-[var(--foreground)] mb-6">
              ประวัติการรับเข้า-คืนล่าสุด
            </h2>
            <div className="border-t border-[var(--border)]">
              {transactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="group grid grid-cols-1 md:grid-cols-12 items-baseline gap-2 md:gap-4 border-b border-[var(--border)] py-5 transition-colors hover:bg-[var(--card)] px-2 -mx-2"
                >
                  <span className="md:col-span-3 font-mono text-[11px] text-[var(--muted-foreground)]">
                    {formatThaiDateTime(tx.timestamp)}
                  </span>
                  <div className="md:col-span-5">
                    <span className="text-[15px] font-medium text-[var(--foreground)]">
                      {ACTION_LABELS[tx.action]} · {tx.assetName}
                    </span>
                    <span className="block text-[12px] text-[var(--muted-foreground)] mt-0.5">
                      {tx.assetCode} · โดย {tx.actorName} ({tx.department})
                    </span>
                  </div>
                  <div className="md:col-span-4 text-[13px] text-[var(--muted-foreground)] md:opacity-80 md:group-hover:opacity-100 transition-opacity">
                    {tx.note || CONDITION_LABELS[tx.condition]}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Navy Full-Bleed Action Band (Inspired by Northfield Section 10) */}
      <section className="bg-[var(--primary)] text-white">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-14 md:py-20 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-3">
            <span className="text-[12px] font-medium text-white/75 block">
              ตรวจเช็คประจำปี &amp; ฐานข้อมูลกลาง
            </span>
            <h2 className="text-[26px] md:text-[36px] font-semibold tracking-[-0.015em] leading-[1.28] text-balance">
              พร้อมปิดบัญชีตรวจนับครุภัณฑ์ประจำปี {fiscalYear} หรือเชื่อมต่อ Google Sheets
            </h2>
            <p className="text-[15px] text-white/80 leading-[1.7] max-w-xl">
              เหลือรายการที่ยังไม่ได้ตรวจเช็คอีก {metrics.auditPendingCount} รายการ สามารถตรวจผ่านมือถือและซิงค์ขึ้น Google Sheets ของหน่วยงานได้ทันที
            </p>
          </div>
          <div className="md:col-span-5 flex flex-col sm:flex-row md:flex-col lg:flex-row md:justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="h-12 px-6 rounded-[2px] bg-[var(--highlight)] text-white text-[14px] font-medium hover:bg-[#d9771c] transition-colors whitespace-nowrap"
            >
              เริ่มตรวจเช็คประจำปี ({metrics.auditPercent}%)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sheets')}
              className="h-12 px-6 rounded-[2px] border border-white/35 bg-transparent text-white text-[14px] font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              ตั้งค่า Google Sheets
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
