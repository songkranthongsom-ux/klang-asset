import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AppView } from '../types/asset';

interface NavbarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onQuickCheckIn: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'dashboard', label: 'ภาพรวม' },
  { id: 'registry', label: 'ทะเบียนครุภัณฑ์' },
  { id: 'scanner', label: 'สแกน QR' },
  { id: 'audit', label: 'ตรวจประจำปี' },
  { id: 'sheets', label: 'Google Sheets' },
];

export function Navbar({ activeView, onSelectView, onQuickCheckIn }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavigate = (view: AppView) => {
    onSelectView(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-[64px] md:h-[72px] bg-white border-b border-[var(--border)] no-print">
      <div className="mx-auto max-w-[1240px] h-full px-6 md:px-10 flex items-center justify-between gap-8">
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

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-7 text-[14px] font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--primary)]'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {item.label}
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

        {/* Zone 3: 1 primary CTA on desktop, hamburger on mobile */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onQuickCheckIn();
            }}
            className="hidden md:inline-flex items-center justify-center h-10 px-5 rounded-[2px] bg-[var(--primary)] text-[var(--primary-foreground)] text-[13px] font-medium tracking-[0.01em] hover:bg-[#122a52] transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            เช็คอิน / รับคืน
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-[2px] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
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
          <nav aria-label="เมนูมือถือ" className="divide-y divide-[var(--border)]">
            {NAV_ITEMS.map((item) => {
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
                สแกน QR เช็คอิน / รับคืน
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
