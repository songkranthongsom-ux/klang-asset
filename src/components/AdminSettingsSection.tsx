import { FormEvent, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  KeyRound,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Asset,
  AuthUser,
  ConfirmDialogState,
  ManagedUser,
  OrganizationSettings,
  UserRole,
} from '../types/asset';
import {
  createManagedUser,
  deleteManagedUser,
  fetchManagedUsers,
  resetManagedUserPassword,
} from '../services/authApi';
import { matchesCategory, normalizeCategoriesAndAssets } from '../utils/assetLogic';

interface AdminSettingsSectionProps {
  currentUser: AuthUser;
  assets: Asset[];
  settings: OrganizationSettings;
  isSavingSettings: boolean;
  onSaveSettings: (next: OrganizationSettings) => Promise<void>;
  onBulkNormalizeCategories: (nextSettings: OrganizationSettings, nextAssets: Asset[]) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onNotify: (msg: string) => void;
}

export function AdminSettingsSection({
  currentUser,
  assets,
  settings,
  isSavingSettings,
  onSaveSettings,
  onBulkNormalizeCategories,
  onRequestConfirm,
  onNotify,
}: AdminSettingsSectionProps) {
  // Categories, Departments & Locations state
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [editingCategoryKey, setEditingCategoryKey] = useState<string | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');
  const [newDepartmentLabel, setNewDepartmentLabel] = useState('');
  const [newLocationLabel, setNewLocationLabel] = useState('');
  const [editingLocationKey, setEditingLocationKey] = useState<string | null>(null);
  const [editingLocationValue, setEditingLocationValue] = useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const locations = settings.locations ?? [];
  const hasLegacyCategories =
    settings.categories.some((c) => c.key !== c.label) ||
    assets.some((a) => !settings.categories.some((c) => c.label === a.category));

  // User Management state
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('staff');
  const [newUserDept, setNewUserDept] = useState(settings.departments[0]?.label || '');
  const [creatingUser, setCreatingUser] = useState(false);

  // Password reset inline
  const [resetTargetUser, setResetTargetUser] = useState<ManagedUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingUsers(true);
      setUsersError(null);
      try {
        const list = await fetchManagedUsers();
        if (!cancelled) setUsers(list);
      } catch (err) {
        if (!cancelled) {
          setUsersError(
            err instanceof Error ? err.message : 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้'
          );
        }
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    const label = newCategoryLabel.trim();
    if (!label) return;
    const norm = label.toLowerCase();
    if (
      settings.categories.some(
        (c) => c.label.trim().toLowerCase() === norm || c.key.trim().toLowerCase() === norm
      )
    ) {
      setSettingsError(`หมวดหมู่ "${label}" มีอยู่ในระบบแล้ว`);
      return;
    }
    setSettingsError(null);
    // Use clean human-readable name as both key and label (no opaque cat-... codes)
    const next: OrganizationSettings = {
      ...settings,
      categories: [...settings.categories, { key: label, label }],
    };
    await onSaveSettings(next);
    setNewCategoryLabel('');
  };

  const handleSaveEditCategory = async (oldKey: string, oldLabel: string) => {
    const newLabel = editingCategoryValue.trim();
    if (!newLabel) return;
    const norm = newLabel.toLowerCase();
    if (
      settings.categories.some(
        (c) =>
          c.key !== oldKey &&
          (c.label.trim().toLowerCase() === norm || c.key.trim().toLowerCase() === norm)
      )
    ) {
      setSettingsError(`หมวดหมู่ "${newLabel}" มีอยู่ในระบบแล้ว`);
      return;
    }
    setSettingsError(null);
    const nextSettings: OrganizationSettings = {
      ...settings,
      categories: settings.categories.map((c) =>
        c.key === oldKey ? { key: newLabel, label: newLabel } : c
      ),
    };
    const now = new Date().toISOString();
    const nextAssets = assets.map((a) =>
      matchesCategory(a.category, oldKey, settings.categories) ||
      a.category.trim().toLowerCase() === oldLabel.trim().toLowerCase()
        ? { ...a, category: newLabel, lastUpdated: now }
        : a
    );
    await onBulkNormalizeCategories(nextSettings, nextAssets);
    setEditingCategoryKey(null);
    setEditingCategoryValue('');
  };

  const handleNormalizeAllCategories = () => {
    const preview = normalizeCategoriesAndAssets(assets, settings);
    onRequestConfirm({
      isOpen: true,
      title: 'จัดระเบียบหมวดหมู่ใน Google Sheets ให้เป็นมาตรฐาน',
      description:
        'ระบบจะแปลงรหัสหมวดหมู่เดิมทั้งหมด (เช่น cat-1796..., it, office) เป็นชื่อหมวดหมู่จริงที่อ่านรู้เรื่องตรงๆ และเคลียร์รายการซ้ำในแท็บ Settings ให้อัตโนมัติ (ข้อมูลครุภัณฑ์ไม่สูญหาย)',
      details: [
        `หมวดหมู่มาตรฐานหลังจัดระเบียบ: ${preview.settings.categories.map((c) => c.label).join(', ')}`,
        `จำนวนรายการครุภัณฑ์ที่จะปรับรหัสหมวดหมู่: ${preview.updatedAssetCount} รายการ`,
      ],
      confirmLabel: 'ยืนยันจัดระเบียบและซิงค์',
      variant: 'navy',
      onConfirm: async () => {
        await onBulkNormalizeCategories(preview.settings, preview.assets);
      },
    });
  };

  const handleDeleteCategory = (catKey: string, catLabel: string) => {
    const usedCount = assets.filter((a) =>
      matchesCategory(a.category, catKey, settings.categories)
    ).length;
    if (usedCount > 0) {
      setSettingsError(
        `ไม่สามารถลบหมวดหมู่ "${catLabel}" ได้ เนื่องจากมีครุภัณฑ์ใช้งานอยู่ ${usedCount} รายการ`
      );
      return;
    }
    if (settings.categories.length <= 1) {
      setSettingsError('ต้องมีหมวดหมู่ครุภัณฑ์อย่างน้อย 1 รายการในระบบ');
      return;
    }
    setSettingsError(null);
    onRequestConfirm({
      isOpen: true,
      title: `ยืนยันการลบหมวดหมู่ "${catLabel}"`,
      description: 'หมวดหมู่นี้จะถูกลบออกจากรายการตัวเลือกและซิงค์ลงแท็บ Settings บน Google Sheets ทันที',
      details: [`หมวดหมู่: ${catLabel}`],
      confirmLabel: 'ยืนยันลบหมวดหมู่',
      variant: 'danger',
      onConfirm: async () => {
        const next: OrganizationSettings = {
          ...settings,
          categories: settings.categories.filter((c) => c.key !== catKey),
        };
        await onSaveSettings(next);
      },
    });
  };

  const handleAddDepartment = async (e: FormEvent) => {
    e.preventDefault();
    const label = newDepartmentLabel.trim();
    if (!label) return;
    if (settings.departments.some((d) => d.label.toLowerCase() === label.toLowerCase())) {
      setSettingsError(`หน่วยงาน "${label}" มีอยู่ในระบบแล้ว`);
      return;
    }
    setSettingsError(null);
    const key = `dept-${Date.now()}`;
    const next: OrganizationSettings = {
      ...settings,
      departments: [...settings.departments, { key, label }],
    };
    await onSaveSettings(next);
    setNewDepartmentLabel('');
  };

  const handleDeleteDepartment = (deptKey: string, deptLabel: string) => {
    const usedCount = assets.filter((a) => a.department === deptLabel).length;
    if (usedCount > 0) {
      setSettingsError(
        `ไม่สามารถลบหน่วยงาน "${deptLabel}" ได้ เนื่องจากมีครุภัณฑ์ผูกอยู่ ${usedCount} รายการ`
      );
      return;
    }
    if (settings.departments.length <= 1) {
      setSettingsError('ต้องมีหน่วยงานรับผิดชอบอย่างน้อย 1 รายการในระบบ');
      return;
    }
    setSettingsError(null);
    onRequestConfirm({
      isOpen: true,
      title: `ยืนยันการลบหน่วยงาน "${deptLabel}"`,
      description: 'หน่วยงานนี้จะถูกลบออกจากตัวเลือกและซิงค์ลงแท็บ Settings บน Google Sheets ทันที',
      details: [`หน่วยงานรับผิดชอบ: ${deptLabel}`],
      confirmLabel: 'ยืนยันลบหน่วยงาน',
      variant: 'danger',
      onConfirm: async () => {
        const next: OrganizationSettings = {
          ...settings,
          departments: settings.departments.filter((d) => d.key !== deptKey),
        };
        await onSaveSettings(next);
      },
    });
  };

  const handleAddLocation = async (e: FormEvent) => {
    e.preventDefault();
    const label = newLocationLabel.trim();
    if (!label) return;
    if (locations.some((l) => l.label.toLowerCase() === label.toLowerCase())) {
      setSettingsError(`สถานที่ "${label}" มีอยู่ในระบบแล้ว`);
      return;
    }
    setSettingsError(null);
    const key = `loc-${Date.now()}`;
    const next: OrganizationSettings = {
      ...settings,
      locations: [...locations, { key, label }],
    };
    await onSaveSettings(next);
    setNewLocationLabel('');
  };

  const handleSaveEditLocation = async (locKey: string) => {
    const label = editingLocationValue.trim();
    if (!label) return;
    if (
      locations.some((l) => l.key !== locKey && l.label.toLowerCase() === label.toLowerCase())
    ) {
      setSettingsError(`สถานที่ "${label}" มีอยู่ในระบบแล้ว`);
      return;
    }
    setSettingsError(null);
    const next: OrganizationSettings = {
      ...settings,
      locations: locations.map((l) => (l.key === locKey ? { ...l, label } : l)),
    };
    await onSaveSettings(next);
    setEditingLocationKey(null);
    setEditingLocationValue('');
  };

  const handleDeleteLocation = (locKey: string, locLabel: string) => {
    const usedCount = assets.filter((a) => a.location === locLabel).length;
    if (usedCount > 0) {
      setSettingsError(
        `ไม่สามารถลบสถานที่ "${locLabel}" ได้ เนื่องจากมีครุภัณฑ์จัดเก็บอยู่ ${usedCount} รายการ`
      );
      return;
    }
    if (locations.length <= 1) {
      setSettingsError('ต้องมีสถานที่จัดเก็บอย่างน้อย 1 รายการในระบบ');
      return;
    }
    setSettingsError(null);
    onRequestConfirm({
      isOpen: true,
      title: `ยืนยันการลบสถานที่ "${locLabel}"`,
      description: 'สถานที่นี้จะถูกลบออกจากรายการตัวเลือกและซิงค์ลงแท็บ Settings บน Google Sheets ทันที',
      details: [`สถานที่จัดเก็บ / จุดใช้งาน: ${locLabel}`],
      confirmLabel: 'ยืนยันลบสถานที่',
      variant: 'danger',
      onConfirm: async () => {
        const next: OrganizationSettings = {
          ...settings,
          locations: locations.filter((l) => l.key !== locKey),
        };
        await onSaveSettings(next);
      },
    });
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setUsersError(null);
    if (!newUserEmail.trim() || !newUserName.trim() || newUserPassword.length < 6) {
      setUsersError('กรุณากรอกอีเมล ชื่อ และรหัสผ่านอย่างน้อย 6 ตัวอักษร');
      return;
    }
    setCreatingUser(true);
    try {
      const updated = await createManagedUser({
        email: newUserEmail.trim(),
        name: newUserName.trim(),
        password: newUserPassword,
        role: newUserRole,
        department: newUserDept || settings.departments[0]?.label || 'หน่วยงาน',
      });
      setUsers(updated);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      onNotify(`เพิ่มผู้ใช้งาน ${newUserName.trim()} เรียบร้อยแล้ว`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มผู้ใช้งานได้');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleDeleteUser = (target: ManagedUser) => {
    onRequestConfirm({
      isOpen: true,
      title: `ยืนยันการลบบัญชีผู้ใช้ ${target.name}`,
      description: 'บัญชีผู้ใช้นี้จะไม่สามารถเข้าสู่ระบบได้อีกต่อไป และจะถูกลบออกจากแท็บ Users บน Google Sheets',
      details: [`ชื่อ: ${target.name}`, `อีเมล: ${target.email}`, `สิทธิ์: ${target.role}`],
      confirmLabel: 'ยืนยันลบผู้ใช้',
      variant: 'danger',
      onConfirm: async () => {
        const updated = await deleteManagedUser(target.id);
        setUsers(updated);
        onNotify(`ลบบัญชี ${target.email} เรียบร้อยแล้ว`);
      },
    });
  };

  const handleConfirmResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTargetUser) return;
    if (resetPasswordValue.length < 6) {
      setUsersError('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    setUsersError(null);
    try {
      await resetManagedUserPassword(resetTargetUser.id, resetPasswordValue);
      onNotify(`รีเซ็ตรหัสผ่านของ ${resetTargetUser.email} เรียบร้อยแล้ว`);
      setResetTargetUser(null);
      setResetPasswordValue('');
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตรหัสผ่านได้');
    }
  };

  return (
    <section className="border-t border-[var(--border)] bg-white">
      <div className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-9">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--primary)]">
            <Shield className="w-3.5 h-3.5" />
            <span>สำหรับผู้ดูแลระบบ (Admin Only)</span>
          </span>
          <h1 className="text-[26px] md:text-[32px] font-semibold tracking-[-0.015em] text-[var(--foreground)] mt-2">
            ตั้งค่าหมวดหมู่ หน่วยงาน และผู้ใช้งาน
          </h1>
          <p className="text-[14px] text-[var(--muted-foreground)] mt-1.5">
            เพิ่มหรือลบหมวดหมู่ครุภัณฑ์ หน่วยงานรับผิดชอบ และจัดการบัญชีเจ้าหน้าที่ ข้อมูลทั้งหมดจะซิงค์เก็บใน Google Sheets อัตโนมัติ
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-10 space-y-12">
        {settingsError && (
          <div
            role="alert"
            className="p-4 border border-[#fecaca] bg-[#fef2f2] text-[13px] text-[#b91c1c]"
          >
            {settingsError}
          </div>
        )}

        {/* Categories & Departments 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Categories Card */}
          <div className="border border-[var(--border)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--foreground)]">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--primary)]" />
                <h2 className="text-[18px] font-semibold">
                  หมวดหมู่ครุภัณฑ์ ({settings.categories.length})
                </h2>
              </div>
              {hasLegacyCategories && (
                <button
                  type="button"
                  onClick={handleNormalizeAllCategories}
                  disabled={isSavingSettings}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[2px] border border-[var(--primary)] bg-[var(--card)] text-[12px] font-medium text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white disabled:opacity-50 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>จัดระเบียบหมวดในชีต</span>
                </button>
              )}
            </div>

            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                value={newCategoryLabel}
                onChange={(e) => {
                  setNewCategoryLabel(e.target.value);
                  setSettingsError(null);
                }}
                placeholder="เพิ่มหมวดหมู่ใหม่ เช่น Notebook หรือ เฟอร์นิเจอร์"
                className="flex-1 h-10 px-3.5 rounded-[2px] border border-[var(--border)] text-[14px] focus:border-[var(--primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSavingSettings || !newCategoryLabel.trim()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่ม</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {settings.categories.map((cat) => {
                const count = assets.filter((a) =>
                  matchesCategory(a.category, cat.key, settings.categories)
                ).length;
                const isEditing = editingCategoryKey === cat.key;
                return (
                  <div
                    key={cat.key}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2 min-w-[200px]">
                        <input
                          type="text"
                          value={editingCategoryValue}
                          onChange={(e) => setEditingCategoryValue(e.target.value)}
                          className="flex-1 h-9 px-3 rounded-[2px] border border-[var(--primary)] text-[13px] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEditCategory(cat.key, cat.label)}
                          disabled={isSavingSettings || !editingCategoryValue.trim()}
                          className="inline-flex items-center gap-1 h-9 px-3 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>บันทึก</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategoryKey(null);
                            setEditingCategoryValue('');
                          }}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-[2px] border border-[var(--border)] text-[var(--muted-foreground)]"
                          aria-label="ยกเลิกการแก้ไขหมวดหมู่"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-medium text-[var(--foreground)]">{cat.label}</span>
                          <span className="ml-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                            ({count} รายการ)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryKey(cat.key);
                              setEditingCategoryValue(cat.label);
                              setSettingsError(null);
                            }}
                            disabled={isSavingSettings}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] text-[var(--foreground)] hover:bg-[var(--card)] rounded-[2px] disabled:opacity-40"
                            aria-label={`แก้ไขหมวดหมู่ ${cat.label}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.key, cat.label)}
                            disabled={isSavingSettings}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2] rounded-[2px] disabled:opacity-40"
                            aria-label={`ลบหมวดหมู่ ${cat.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Departments Card */}
          <div className="border border-[var(--border)] p-6 space-y-5">
            <div className="flex items-center gap-2 text-[var(--foreground)]">
              <Building2 className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-[18px] font-semibold">
                หน่วยงาน / ฝ่ายรับผิดชอบ ({settings.departments.length})
              </h2>
            </div>

            <form onSubmit={handleAddDepartment} className="flex gap-2">
              <input
                type="text"
                value={newDepartmentLabel}
                onChange={(e) => {
                  setNewDepartmentLabel(e.target.value);
                  setSettingsError(null);
                }}
                placeholder="เพิ่มหน่วยงานใหม่ เช่น กลุ่มงานการเงินและบัญชี"
                className="flex-1 h-10 px-3.5 rounded-[2px] border border-[var(--border)] text-[14px] focus:border-[var(--primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSavingSettings || !newDepartmentLabel.trim()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่ม</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {settings.departments.map((dept) => {
                const count = assets.filter((a) => a.department === dept.label).length;
                return (
                  <div
                    key={dept.key}
                    className="py-3 flex items-center justify-between gap-3 text-[14px]"
                  >
                    <div>
                      <span className="font-medium text-[var(--foreground)]">{dept.label}</span>
                      <span className="ml-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                        ({count} รายการ)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteDepartment(dept.key, dept.label)}
                      disabled={isSavingSettings}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2] rounded-[2px] disabled:opacity-40"
                      aria-label={`ลบหน่วยงาน ${dept.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบ</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Locations Card (Add / Edit / Delete) */}
          <div className="border border-[var(--border)] p-6 space-y-5 lg:col-span-2">
            <div className="flex items-center gap-2 text-[var(--foreground)]">
              <MapPin className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-[18px] font-semibold">
                สถานที่จัดเก็บ / จุดใช้งาน ({locations.length})
              </h2>
            </div>

            <form onSubmit={handleAddLocation} className="flex gap-2">
              <input
                type="text"
                value={newLocationLabel}
                onChange={(e) => {
                  setNewLocationLabel(e.target.value);
                  setSettingsError(null);
                }}
                placeholder="เพิ่มสถานที่ใหม่ เช่น ห้องตรวจผู้ป่วยนอก ชั้น 2"
                className="flex-1 h-10 px-3.5 rounded-[2px] border border-[var(--border)] text-[14px] focus:border-[var(--primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSavingSettings || !newLocationLabel.trim()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มสถานที่</span>
              </button>
            </form>

            <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {locations.map((loc) => {
                const count = assets.filter((a) => a.location === loc.label).length;
                const isEditing = editingLocationKey === loc.key;
                return (
                  <div
                    key={loc.key}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2 min-w-[220px]">
                        <input
                          type="text"
                          value={editingLocationValue}
                          onChange={(e) => setEditingLocationValue(e.target.value)}
                          className="flex-1 h-9 px-3 rounded-[2px] border border-[var(--primary)] text-[13px] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEditLocation(loc.key)}
                          disabled={isSavingSettings || !editingLocationValue.trim()}
                          className="inline-flex items-center gap-1 h-9 px-3 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>บันทึก</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLocationKey(null);
                            setEditingLocationValue('');
                          }}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-[2px] border border-[var(--border)] text-[var(--muted-foreground)]"
                          aria-label="ยกเลิกการแก้ไข"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-medium text-[var(--foreground)]">{loc.label}</span>
                          <span className="ml-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                            ({count} รายการ)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLocationKey(loc.key);
                              setEditingLocationValue(loc.label);
                              setSettingsError(null);
                            }}
                            disabled={isSavingSettings}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] text-[var(--foreground)] hover:bg-[var(--card)] rounded-[2px] disabled:opacity-40"
                            aria-label={`แก้ไขสถานที่ ${loc.label}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLocation(loc.key, loc.label)}
                            disabled={isSavingSettings}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2] rounded-[2px] disabled:opacity-40"
                            aria-label={`ลบสถานที่ ${loc.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Users Management Section (Google Sheets Users Tab) */}
        <div className="border border-[var(--border)] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--primary)]" />
              <h2 className="text-[18px] font-semibold text-[var(--foreground)]">
                จัดการบัญชีผู้ใช้งาน (แท็บ Users บน Google Sheets)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
              สิทธิ์ Admin สามารถลบครุภัณฑ์และจัดการตั้งค่าได้ · Staff ใช้บันทึกและตรวจนับ
            </span>
          </div>

          {usersError && (
            <div
              role="alert"
              className="p-3.5 border border-[#fecaca] bg-[#fef2f2] text-[13px] text-[#b91c1c]"
            >
              {usersError}
            </div>
          )}

          {/* Add User Form */}
          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-4 bg-[var(--card)] border border-[var(--border)]"
          >
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="ชื่อ-นามสกุล *"
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
            />
            <input
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="อีเมลเข้าสู่ระบบ *"
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
            />
            <input
              type="password"
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
              placeholder="รหัสผ่าน (อย่างน้อย 6 ตัว) *"
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
            />
            <select
              value={newUserDept}
              onChange={(e) => setNewUserDept(e.target.value)}
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
              aria-label="เลือกหน่วยงานของผู้ใช้"
            >
              {settings.departments.map((d) => (
                <option key={d.key} value={d.label}>
                  {d.label}
                </option>
              ))}
            </select>
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="h-10 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
              aria-label="เลือกสิทธิ์ผู้ใช้งาน"
            >
              <option value="staff">เจ้าหน้าที่ (Staff)</option>
              <option value="admin">ผู้ดูแลระบบ (Admin)</option>
            </select>
            <button
              type="submit"
              disabled={creatingUser}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[13px] font-medium hover:bg-[#122a52] disabled:opacity-50 whitespace-nowrap"
            >
              {creatingUser ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>เพิ่มผู้ใช้</span>
            </button>
          </form>

          {/* Users Table */}
          {loadingUsers ? (
            <div className="py-8 flex items-center justify-center gap-2 text-[13px] text-[var(--muted-foreground)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>กำลังโหลดรายชื่อผู้ใช้งานจาก Google Sheets...</span>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[var(--foreground)]">
                        {u.name}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded-full ${
                          u.role === 'admin'
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)]'
                        }`}
                      >
                        {u.role}
                      </span>
                      {u.id === currentUser.id && (
                        <span className="text-[11px] text-[#15803d] font-medium">(บัญชีของคุณ)</span>
                      )}
                    </div>
                    <div className="text-[12px] text-[var(--muted-foreground)] mt-0.5">
                      <span className="font-mono">{u.email}</span> · {u.department}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTargetUser(u);
                        setResetPasswordValue('');
                      }}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--card)]"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>รีเซ็ตรหัส</span>
                    </button>
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px] font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบ</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {resetTargetUser && (
            <form
              onSubmit={handleConfirmResetPassword}
              className="p-4 border border-[var(--primary)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center gap-3"
            >
              <div className="text-[13px] font-medium text-[var(--foreground)]">
                ตั้งรหัสผ่านใหม่ให้ <span className="font-mono">{resetTargetUser.email}</span>:
              </div>
              <input
                type="password"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="รหัสผ่านใหม่อย่างน้อย 6 ตัว"
                className="flex-1 h-9 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[13px]"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-4 rounded-[2px] bg-[var(--primary)] text-white text-[12px] font-medium"
                >
                  บันทึกรหัสใหม่
                </button>
                <button
                  type="button"
                  onClick={() => setResetTargetUser(null)}
                  className="h-9 px-3 rounded-[2px] border border-[var(--border)] bg-white text-[12px]"
                >
                  ยกเลิก
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
