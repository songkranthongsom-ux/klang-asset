import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  LogOut,
  PlusSquare,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SheetTabMapping, SpreadsheetConnection } from '../types/asset';
import {
  ASSET_SHEET_HEADERS,
  AUDIT_SHEET_HEADERS,
  TRANSACTION_SHEET_HEADERS,
  formatThaiDateTime,
  parseSpreadsheetId,
} from '../utils/assetLogic';

interface GoogleSheetsSectionProps {
  serverAutoMode: boolean;
  user: User | null;
  hasAccessToken: boolean;
  isLoggingIn: boolean;
  isSyncing: boolean;
  authError: string | null;
  syncStatusMessage: string | null;
  syncError: string | null;
  connection: SpreadsheetConnection | null;
  fiscalYear: string;
  assetCount: number;
  transactionCount: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onCreateNewSheet: (title: string) => void;
  onConnectExistingSheet: (spreadsheetId: string) => void;
  onUpdateTabMapping: (mapping: SheetTabMapping) => void;
  onPullFromSheet: () => void;
  onPushToSheet: () => void;
  onClearDemoData: () => void;
}

export function GoogleSheetsSection({
  serverAutoMode,
  user,
  hasAccessToken,
  isLoggingIn,
  isSyncing,
  authError,
  syncStatusMessage,
  syncError,
  connection,
  fiscalYear,
  assetCount,
  transactionCount,
  onSignIn,
  onSignOut,
  onCreateNewSheet,
  onConnectExistingSheet,
  onUpdateTabMapping,
  onPullFromSheet,
  onPushToSheet,
  onClearDemoData,
}: GoogleSheetsSectionProps) {
  const [newSheetTitle, setNewSheetTitle] = useState(
    `ฐานข้อมูลครุภัณฑ์หน่วยงาน ประจำปี ${fiscalYear}`
  );
  const [existingUrlOrId, setExistingUrlOrId] = useState(connection?.spreadsheetId || '');
  const [inputError, setInputError] = useState<string | null>(null);

  const handleConnectSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseSpreadsheetId(existingUrlOrId);
    if (!parsed) {
      setInputError('กรุณาวางลิงก์ Google Sheets หรือรหัส Spreadsheet ID ที่ถูกต้อง');
      return;
    }
    setInputError(null);
    onConnectExistingSheet(parsed);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newSheetTitle.trim()) {
      setInputError('กรุณาระบุชื่อสเปรดชีตที่ต้องการสร้าง');
      return;
    }
    setInputError(null);
    onCreateNewSheet(newSheetTitle.trim());
  };

  return (
    <section className="border-t border-[var(--border)] bg-white">
      <div className="mx-auto max-w-[1240px] grid grid-cols-1 lg:grid-cols-12">
        {/* Left Column: Account Auth & Status */}
        <div className="lg:col-span-4 lg:border-r border-[var(--border)] px-6 md:px-10 py-10 md:py-12 space-y-6">
          <div>
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              <span className="font-mono tracking-[0.1em] mr-1.5">06 /</span>ฐานข้อมูลกลาง Google Sheets
            </span>
            <h1 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] text-[var(--foreground)] mt-2 leading-[1.28]">
              เชื่อมต่อ Google Sheets
            </h1>
            <p className="text-[14px] text-[var(--muted-foreground)] mt-3 leading-[1.7]">
              ลงชื่อเข้าใช้ด้วยบัญชี Google ของหน่วยงานเพื่อใช้ Google Sheets เป็นฐานข้อมูลกลางร่วมกันทั้งทีม ทุกการเขียนหรืออัปเดตข้อมูลจะขอคำยืนยันจากผู้ใช้งานก่อนทุกครั้ง
            </p>
          </div>

          <div className="border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              สถานะการยืนยันตัวตน
            </span>

            {serverAutoMode ? (
              <div className="space-y-2.5">
                <div className="text-[15px] font-semibold text-[#15803d]">
                  เชื่อมต่ออัตโนมัติ (Service Account)
                </div>
                <p className="text-[13px] text-[var(--muted-foreground)] leading-relaxed">
                  ระบบเชื่อมต่อ Google Sheets และสร้างตารางอัตโนมัติผ่าน Vercel Environment Variables แล้ว เจ้าหน้าที่ทุกคนสามารถใช้งานและซิงค์ได้ทันทีโดยไม่ต้องล็อกอินซ้ำ
                </p>
              </div>
            ) : user && hasAccessToken ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-[15px] font-semibold text-[var(--foreground)]">
                    {user.displayName || 'ผู้ใช้งาน Google'}
                  </div>
                  <div className="font-mono text-[12px] text-[var(--muted-foreground)] break-all">
                    {user.email}
                  </div>
                  <div className="text-[12px] text-[#15803d] font-medium pt-1">
                    เชื่อมต่อสิทธิ์ Google Sheets + Google Drive แล้ว
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-[2px] border border-[var(--border)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-[13px] text-[var(--muted-foreground)] leading-relaxed">
                  ขณะนี้ระบบทำงานในโหมดข้อมูลในเครื่อง (พร้อมข้อมูลตัวอย่าง) ลงชื่อเข้าใช้ Google เพื่อเชื่อมต่อสเปรดชีตจริงของหน่วยงาน
                </p>

                {/* Official Google Sign-In Button Pattern */}
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isLoggingIn}
                  className="gsi-material-button w-full"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        className="block w-full h-full"
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isLoggingIn ? 'กำลังลงชื่อเข้าใช้...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            )}

            {authError && (
              <p role="alert" className="text-[12px] text-[#b91c1c] leading-relaxed">
                {authError}
              </p>
            )}
          </div>

          <div className="text-[13px] text-[var(--muted-foreground)] space-y-2 border-t border-[var(--border)] pt-5">
            <div className="text-[12px] font-medium text-[var(--foreground)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
              <span>ระบบป้องกันการเขียนทับ &amp; เก็บภาพบน Drive</span>
            </div>
            <p className="leading-relaxed">
              ก่อนซิงค์ทุกครั้ง ระบบจะตรวจสอบเวอร์ชันล่าสุดบน Google Sheets อัตโนมัติ หากพบการแก้ไขจากเครื่องอื่นจะให้เลือกผสานข้อมูล (Smart Merge) แทนการเขียนทับ ส่วนภาพถ่ายสภาพอุปกรณ์จะถูกอัปโหลดเก็บในโฟลเดอร์ <code className="font-mono text-[11px]">KlangAsset_Photos</code> บน Google Drive
            </p>
          </div>

          {!serverAutoMode && (
            <div className="border-t border-[var(--border)] pt-5 space-y-2.5">
              <div className="text-[12px] font-medium text-[var(--foreground)]">
                เริ่มใช้งานจริง (Production)
              </div>
              <p className="text-[12px] text-[var(--muted-foreground)] leading-relaxed">
                หากต้องการล้างข้อมูลตัวอย่างในเครื่องเพื่อเริ่มลงทะเบียนครุภัณฑ์จริงหรือดึงข้อมูลจากชีตเปล่า
              </p>
              <button
                type="button"
                onClick={onClearDemoData}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ล้างข้อมูลตัวอย่างในเครื่อง</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Spreadsheet Connection & Sync Operations */}
        <div className="lg:col-span-8 px-6 md:px-10 py-10 md:py-14 space-y-8">
          {syncStatusMessage && (
            <div
              role="status"
              className="p-4 border border-[#15803d] bg-[#f0fdf4] text-[14px] text-[#15803d] font-medium"
            >
              {syncStatusMessage}
            </div>
          )}

          {syncError && (
            <div
              role="alert"
              className="p-4 border border-[#b91c1c] bg-[#fef2f2] text-[14px] text-[#b91c1c]"
            >
              {syncError}
            </div>
          )}

          {/* Connected Spreadsheet Status Card */}
          {connection && (
            <div className="border border-[var(--primary)] bg-[var(--card)] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--primary)]">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>เชื่อมต่อฐานข้อมูลแล้ว</span>
                  </div>
                  <h2 className="text-[20px] font-semibold text-[var(--foreground)]">
                    {connection.spreadsheetTitle}
                  </h2>
                  <p className="font-mono text-[12px] text-[var(--muted-foreground)] break-all">
                    ID: {connection.spreadsheetId}
                  </p>
                  {connection.lastSyncedAt && (
                    <p className="font-mono text-[12px] text-[var(--muted-foreground)]">
                      ซิงค์ล่าสุด: {formatThaiDateTime(connection.lastSyncedAt)}
                      {typeof connection.lastSyncedRevision === 'number'
                        ? ` · Rev #${connection.lastSyncedRevision}`
                        : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {connection.driveFolderUrl && (
                    <a
                      href={connection.driveFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)] hover:border-[var(--primary)] whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>โฟลเดอร์รูป (Drive)</span>
                    </a>
                  )}
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--primary)] hover:border-[var(--primary)] whitespace-nowrap"
                  >
                    <span>เปิดใน Google Sheets</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Dynamic Tab Mapping (Read-only in Service Account Auto-Sync mode to prevent accidental mis-mapping) */}
              {serverAutoMode ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[var(--border)] font-mono text-[12px]">
                  <div className="bg-white border border-[var(--border)] px-3 py-2.5">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] block">
                      แท็บทะเบียนครุภัณฑ์
                    </span>
                    <span className="font-semibold text-[var(--foreground)] mt-0.5 block">
                      {connection.tabMapping.assetsTab}
                    </span>
                  </div>
                  <div className="bg-white border border-[var(--border)] px-3 py-2.5">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] block">
                      แท็บประวัติรับเข้า-คืน
                    </span>
                    <span className="font-semibold text-[var(--foreground)] mt-0.5 block">
                      {connection.tabMapping.transactionsTab}
                    </span>
                  </div>
                  <div className="bg-white border border-[var(--border)] px-3 py-2.5">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] block">
                      แท็บตรวจเช็คประจำปี
                    </span>
                    <span className="font-semibold text-[var(--foreground)] mt-0.5 block">
                      {connection.tabMapping.auditTab}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[var(--border)]">
                  <div>
                    <label
                      htmlFor="map-assets-tab"
                      className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] mb-1"
                    >
                      แท็บทะเบียนครุภัณฑ์
                    </label>
                    <select
                      id="map-assets-tab"
                      value={connection.tabMapping.assetsTab}
                      onChange={(e) =>
                        onUpdateTabMapping({
                          ...connection.tabMapping,
                          assetsTab: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[12px]"
                    >
                      {Array.from(
                        new Set([
                          connection.tabMapping.assetsTab,
                          ...connection.availableTabs.filter((t) => t !== '_SyncMeta'),
                        ])
                      ).map((tab) => (
                        <option key={tab} value={tab}>
                          {tab}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="map-tx-tab"
                      className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] mb-1"
                    >
                      แท็บประวัติรับเข้า-คืน
                    </label>
                    <select
                      id="map-tx-tab"
                      value={connection.tabMapping.transactionsTab}
                      onChange={(e) =>
                        onUpdateTabMapping({
                          ...connection.tabMapping,
                          transactionsTab: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[12px]"
                    >
                      {Array.from(
                        new Set([
                          connection.tabMapping.transactionsTab,
                          ...connection.availableTabs.filter((t) => t !== '_SyncMeta'),
                        ])
                      ).map((tab) => (
                        <option key={tab} value={tab}>
                          {tab}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="map-audit-tab"
                      className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted-foreground)] mb-1"
                    >
                      แท็บตรวจเช็คประจำปี
                    </label>
                    <select
                      id="map-audit-tab"
                      value={connection.tabMapping.auditTab}
                      onChange={(e) =>
                        onUpdateTabMapping({
                          ...connection.tabMapping,
                          auditTab: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[12px]"
                    >
                      {Array.from(
                        new Set([
                          connection.tabMapping.auditTab,
                          ...connection.availableTabs.filter((t) => t !== '_SyncMeta'),
                        ])
                      ).map((tab) => (
                        <option key={tab} value={tab}>
                          {tab}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Pull / Push Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onPullFromSheet}
                  disabled={(!serverAutoMode && !hasAccessToken) || isSyncing}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-[2px] border border-[var(--foreground)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {isSyncing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="w-4 h-4" />
                  )}
                  <span>ดึงข้อมูลล่าสุดจาก Sheets</span>
                </button>

                <button
                  type="button"
                  onClick={onPushToSheet}
                  disabled={(!serverAutoMode && !hasAccessToken) || isSyncing}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  <span>
                    ซิงค์ข้อมูลขึ้น Sheets ({assetCount} ครุภัณฑ์ · {transactionCount} ประวัติ)
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Create New or Connect Existing (Only shown in manual OAuth mode) */}
          {!serverAutoMode && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Option A: Create New Spreadsheet */}
            <form
              onSubmit={handleCreateSubmit}
              className="border border-[var(--border)] p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
                  <span className="font-mono mr-1.5">01 ·</span>สร้างฐานข้อมูลใหม่
                </span>
                <h3 className="text-[18px] font-semibold text-[var(--foreground)]">
                  สร้าง Google Sheet อัตโนมัติ
                </h3>
                <p className="text-[13px] text-[var(--muted-foreground)] leading-relaxed">
                  สร้างไฟล์สเปรดชีตใหม่ในบัญชี Google ของคุณพร้อม 3 แท็บมาตรฐาน (`Assets`, `Transactions`, `AnnualAudit_{fiscalYear}`) และส่งข้อมูลปัจจุบันขึ้นทันที
                </p>
                <div>
                  <label
                    htmlFor="new-sheet-title"
                    className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1.5"
                  >
                    ชื่อไฟล์สเปรดชีต
                  </label>
                  <input
                    id="new-sheet-title"
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!hasAccessToken || isSyncing}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 transition-colors"
              >
                <PlusSquare className="w-4 h-4" />
                <span>สร้างสเปรดชีตกลางใหม่</span>
              </button>
            </form>

            {/* Option B: Connect Existing Spreadsheet */}
            <form
              onSubmit={handleConnectSubmit}
              className="border border-[var(--border)] p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
                  <span className="font-mono mr-1.5">02 ·</span>เชื่อมต่อไฟล์ที่มีอยู่
                </span>
                <h3 className="text-[18px] font-semibold text-[var(--foreground)]">
                  วางลิงก์หรือ Spreadsheet ID
                </h3>
                <p className="text-[13px] text-[var(--muted-foreground)] leading-relaxed">
                  เชื่อมต่อกับไฟล์ Google Sheets เดิมของหน่วยงาน ระบบจะอ่านชื่อแท็บจริงในไฟล์โดยอัตโนมัติและให้คุณเลือกแท็บได้
                </p>
                <div>
                  <label
                    htmlFor="existing-sheet-id"
                    className="block text-[12px] font-medium text-[var(--muted-foreground)] mb-1.5"
                  >
                    Google Sheets URL หรือ ID
                  </label>
                  <input
                    id="existing-sheet-id"
                    type="text"
                    value={existingUrlOrId}
                    onChange={(e) => {
                      setExistingUrlOrId(e.target.value);
                      setInputError(null);
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white font-mono text-[12px] text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!hasAccessToken || isSyncing}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[2px] border border-[var(--foreground)] bg-white text-[13px] font-medium text-[var(--foreground)] hover:bg-[var(--card)] disabled:opacity-50 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>ตรวจสอบและเชื่อมต่อไฟล์</span>
              </button>
            </form>
          </div>
          )}

          {inputError && (
            <p role="alert" className="text-[13px] text-[#b91c1c]">
              {inputError}
            </p>
          )}

          {/* Schema Specification Table */}
          <div className="border-t border-[var(--border)] pt-6 space-y-4">
            <span className="text-[12px] font-medium text-[var(--muted-foreground)] block">
              โครงสร้างคอลัมน์มาตรฐานบน Google Sheets
            </span>
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] text-[13px]">
              <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2">
                <div className="md:col-span-3 font-mono font-medium text-[var(--primary)]">
                  Assets
                </div>
                <div className="md:col-span-9 font-mono text-[12px] text-[var(--muted-foreground)] leading-relaxed">
                  {ASSET_SHEET_HEADERS.join(' · ')}
                </div>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2">
                <div className="md:col-span-3 font-mono font-medium text-[var(--primary)]">
                  Transactions
                </div>
                <div className="md:col-span-9 font-mono text-[12px] text-[var(--muted-foreground)] leading-relaxed">
                  {TRANSACTION_SHEET_HEADERS.join(' · ')}
                </div>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-2">
                <div className="md:col-span-3 font-mono font-medium text-[var(--primary)]">
                  AnnualAudit_{fiscalYear}
                </div>
                <div className="md:col-span-9 font-mono text-[12px] text-[var(--muted-foreground)] leading-relaxed">
                  {AUDIT_SHEET_HEADERS.join(' · ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
