import { useState } from 'react';
import { CheckCircle2, LogOut, Menu, RefreshCw, Settings, X } from 'lucide-react';
import { AppView, AuthUser } from '../types/asset';

interface NavbarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onQuickCheckIn: () => void;
  currentUser: AuthUser;
  onLogout: () => void;
  serverAutoMode?: boolean;
  isSyncing?: boolean;
  onRefreshSync?: () => void;
}

const BASE_NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'dashboard', label: 'ภาพรวม' },
  { id: 'registry', label: 'ทะเบียนครุภัณฑ์' },
  { id: 'scanner', label: 'สแกน QR' },
  { id: 'audit', label: 'ตรวจประจำปี' },
];

export function Navbar({
  activeView,
  onSelectView,
  onQuickCheckIn,
  currentUser,
  onLogout,
  serverAutoMode = false,
  isSyncing = false,
  onRefreshSync,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems =
    currentUser.role === 'admin'
      ? [...BASE_NAV_ITEMS, { id: 'settings' as AppView, label: 'ตั้งค่าระบบ' }]
      : BASE_NAV_ITEMS;

  const handleNavigate = (view: AppView) => {
    onSelectView(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-[64px] md:h-[72px] bg-white border-b border-[var(--border)] no-print">
      <div className="mx-auto max-w-[1240px] h-full px-6 md:px-10 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="inline-flex items-baseline gap-1.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2"
          aria-label="KLANG ASSET หน้าหลัก"
        >
          <span className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--foreground)]">
            KLANG
          </span>
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--primary)] -translate-y-1.5">
            ASSET
          </span>
        </button>

        {/* Zone 2: Concise single-line text links */}
        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-6 text-[14px] font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--primary)]'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {item.id === 'settings' && <Settings className="w-3.5 h-3.5" />}
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-[1.5px] bg-[var(--primary)] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Sync status + User badge + CTA / Mobile menu */}
        <div className="flex items-center gap-2 shrink-0">
          {serverAutoMode && onRefreshSync && (
            <button
              type="button"
              onClick={onRefreshSync}
              disabled={isSyncing}
              title="ดึงข้อมูลล่าสุดจาก Google Sheets"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[2px] border border-[var(--border)] bg-[var(--card)] text-[12px] font-medium text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-70 transition-colors whitespace-nowrap shrink-0"
            >
              {isSyncing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[var(--primary)] animate-spin" />
                  <span className="hidden lg:inline">กำลังซิงค์...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" />
                  <span className="hidden lg:inline">Auto-Sync</span>
                </>
              )}
            </button>
          )}

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-[var(--border)]">
            <div className="text-right leading-tight max-w-[140px]">
              <div className="text-[12px] font-medium text-[var(--foreground)] truncate">
                {currentUser.name}
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                {currentUser.role}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[2px] border border-[var(--border)] bg-white text-[var(--muted-foreground)] hover:text-[#b91c1c] hover:border-[#fecaca] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-[2px] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
            aria-label={mobileMenuOpen ? 'ปิดเมนู' : 'เปิดเมนูนำทาง'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile slide-down hairline panel */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-[var(--border)] shadow-sm">
          <div className="px-6 py-3 bg-[var(--card)] border-b border-[var(--border)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--foreground)] truncate">
                {currentUser.name}
              </div>
              <div className="font-mono text-[11px] text-[var(--muted-foreground)] truncate">
                {currentUser.email} · {currentUser.role.toUpperCase()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[#b91c1c]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก</span>
            </button>
          </div>
          <nav aria-label="เมนูมือถือ" className="divide-y divide-[var(--border)]">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full px-6 py-4 text-left flex items-center justify-between text-[15px] transition-colors ${
                    isActive
                      ? 'bg-[var(--card)] text-[var(--primary)] font-semibold'
                      : 'text-[var(--foreground)] hover:bg-[var(--card)]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-[11px] text-[var(--muted-foreground)]">→</span>
                </button>
              );
            })}
            <div className="px-6 py-4 bg-[var(--card)]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onQuickCheckIn();
                }}
                className="w-full h-11 rounded-[2px] bg-[var(--primary)] text-white text-[14px] font-medium hover:bg-[#122a52] transition-colors"
              >
                สแกน QR ตรวจเช็ค / บันทึกการใช้งาน
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
