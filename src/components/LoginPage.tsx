import { FormEvent, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { AuthUser } from '../types/asset';
import { loginWithEmailPassword, storeAuthToken } from '../services/authApi';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgotInfo, setShowForgotInfo] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { token, user } = await loginWithEmailPassword(email.trim(), password, rememberMe);
      storeAuthToken(token, rememberMe);
      onLoginSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Left: Centered ~360px Login Card */}
      <div className="flex flex-col justify-center items-center px-6 py-12 sm:px-10 bg-white">
        <div className="w-full max-w-[360px] space-y-8">
          {/* Logo & Heading */}
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="inline-flex items-baseline gap-1.5">
                <span className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--foreground)]">
                  KLANG
                </span>
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--primary)] -translate-y-1.5">
                  ASSET
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--foreground)]">
                เข้าสู่ระบบจัดการครุภัณฑ์
              </h1>
              <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
                ลงชื่อเข้าใช้ด้วยบัญชีเจ้าหน้าที่ของหน่วยงานเพื่อบันทึกและตรวจนับครุภัณฑ์
              </p>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-[13px] font-medium text-[var(--foreground)]"
              >
                อีเมล (Email)
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                placeholder="name@organization.go.th"
                className="w-full h-11 px-4 rounded-xl border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/65 transition-all focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-[13px] font-medium text-[var(--foreground)]"
              >
                รหัสผ่าน (Password)
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  className="w-full h-11 pl-4 pr-11 rounded-xl border border-[var(--border)] bg-white text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/65 transition-all focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember me + Forgot password on same row */}
            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--border)] text-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25 accent-[var(--primary)]"
                />
                <span className="text-[13px] text-[var(--muted-foreground)]">
                  จดจำการเข้าสู่ระบบ
                </span>
              </label>

              <button
                type="button"
                onClick={() => setShowForgotInfo((prev) => !prev)}
                className="text-[13px] font-medium text-[var(--primary)] hover:underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25 rounded"
              >
                ลืมรหัสผ่าน?
              </button>
            </div>

            {showForgotInfo && (
              <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--card)] text-[12px] text-[var(--muted-foreground)] leading-relaxed">
                กรุณาติดต่อผู้ดูแลระบบ (Admin) ของหน่วยงานเพื่อทำการรีเซ็ตรหัสผ่านใหม่ในเมนู{' '}
                <strong className="text-[var(--foreground)]">ตั้งค่าระบบ → จัดการผู้ใช้งาน</strong>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[13px] text-[#b91c1c]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[var(--primary)] text-white text-[14px] font-semibold hover:bg-[#122a52] disabled:opacity-65 transition-all focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35 focus:ring-offset-2 inline-flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังตรวจสอบสิทธิ์...</span>
                </>
              ) : (
                <span>เข้าสู่ระบบ</span>
              )}
            </button>
          </form>

          <p className="text-center text-[12px] text-[var(--muted-foreground)]">
            ระบบจัดเก็บและตรวจนับครุภัณฑ์ภายในหน่วยงาน · Auto-Sync Google Sheets
          </p>
        </div>
      </div>

      {/* Right: Solid Brand-Colored Panel (hidden below lg) */}
      <div className="hidden lg:flex flex-col justify-between p-14 xl:p-20 bg-[var(--primary)] text-white relative overflow-hidden">
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/70">
          INTERNAL ASSET REGISTRY &amp; ANNUAL AUDIT
        </div>

        <div className="space-y-6 max-w-[480px]">
          <h2 className="text-[38px] xl:text-[44px] font-semibold tracking-[-0.02em] leading-[1.22] text-balance">
            จัดเก็บและตรวจนับครุภัณฑ์ภายในหน่วยงานอย่างเป็นระบบ
          </h2>
          <p className="text-[16px] text-white/80 leading-[1.75]">
            สแกน QR Code เพื่อยืนยันตำแหน่งและสภาพอุปกรณ์ ถ่ายภาพหลักฐานเก็บขึ้น Google Drive อัตโนมัติ พร้อมระบบป้องกันการเขียนทับข้อมูลบน Google Sheets
          </p>
        </div>

        <figure className="max-w-[480px] border-t border-white/20 pt-6 space-y-3">
          <blockquote className="text-[15px] leading-[1.7] text-white/90">
            “ลดเวลาตรวจนับครุภัณฑ์ประจำปีจากหลายสัปดาห์เหลือเพียงไม่กี่วัน ทุกฝ่ายสามารถตรวจสอบสถานะและภาพถ่ายล่าสุดได้ตรงกันทันที”
          </blockquote>
          <figcaption className="flex items-center gap-3 text-[13px]">
            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center font-semibold text-white">
              กพ
            </div>
            <div>
              <div className="font-medium text-white">คณะทำงานบริหารและตรวจนับพัสดุ</div>
              <div className="text-white/65 text-[12px]">ฝ่ายธุรการและเทคโนโลยีสารสนเทศ</div>
            </div>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
