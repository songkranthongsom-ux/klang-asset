import {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetFormInput,
  AssetStatus,
  AssetTransaction,
  AuditStatus,
  CategoryOption,
  DepartmentOption,
  LocationOption,
  OrganizationSettings,
  TransactionAction,
} from '../types/asset';

export const STATUS_LABELS: Record<AssetStatus, string> = {
  available: 'พร้อมใช้งาน',
  checked_out: 'กำลังใช้งาน',
  maintenance: 'ส่งซ่อมบำรุง',
  damaged: 'ชำรุด / รอจำหน่าย',
};

export const DEFAULT_CATEGORIES: CategoryOption[] = [
  { key: 'it', label: 'คอมพิวเตอร์ / ไอที' },
  { key: 'office', label: 'อุปกรณ์สำนักงาน' },
  { key: 'av', label: 'โสตทัศนูปกรณ์' },
  { key: 'field', label: 'เครื่องมือภาคสนาม' },
];

export const DEFAULT_DEPARTMENTS: DepartmentOption[] = [
  { key: 'dept-it', label: 'ฝ่ายเทคโนโลยีสารสนเทศ' },
  { key: 'dept-admin', label: 'ฝ่ายธุรการและพัสดุ' },
  { key: 'dept-av', label: 'ฝ่ายโสตทัศนูปกรณ์' },
  { key: 'dept-pr', label: 'ฝ่ายประชาสัมพันธ์' },
  { key: 'dept-plan', label: 'ฝ่ายแผนงานและงบประมาณ' },
  { key: 'dept-exec', label: 'ฝ่ายอำนวยการ' },
  { key: 'dept-facility', label: 'ฝ่ายอาคารและสถานที่' },
];

export const DEFAULT_LOCATIONS: LocationOption[] = [
  { key: 'loc-office-1', label: 'ห้องสำนักงาน ชั้น 1' },
  { key: 'loc-meeting-201', label: 'ห้องประชุม 201 ชั้น 2' },
  { key: 'loc-it-3', label: 'ห้องปฏิบัติการเทคโนโลยี ชั้น 3' },
  { key: 'loc-admin-1', label: 'โถงธุรการ ชั้น 1' },
];

export const DEFAULT_ORG_SETTINGS: OrganizationSettings = {
  categories: DEFAULT_CATEGORIES,
  departments: DEFAULT_DEPARTMENTS,
  locations: DEFAULT_LOCATIONS,
};

export const CATEGORY_LABELS: Record<string, string> = {
  it: 'คอมพิวเตอร์ / ไอที',
  office: 'อุปกรณ์สำนักงาน',
  av: 'โสตทัศนูปกรณ์',
  field: 'เครื่องมือภาคสนาม',
};

export function getCategoryLabel(
  categoryKey: string,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): string {
  const normalized = (categoryKey || '').trim().toLowerCase();
  if (!normalized) return 'ไม่ระบุหมวดหมู่';

  // Prefer exact key match first so legacy keys (e.g. cat-1796..., it, office) map unambiguously
  const byKey = categories.find((c) => c.key.trim().toLowerCase() === normalized);
  if (byKey) return byKey.label;

  const byLabel = categories.find((c) => c.label.trim().toLowerCase() === normalized);
  if (byLabel) return byLabel.label;

  return CATEGORY_LABELS[normalized] || categoryKey;
}

/**
 * Matches an asset's category value against a selected category key OR its display label
 * (case-insensitive), resolving each asset's canonical label first to avoid key/label collisions.
 */
export function matchesCategory(
  assetCategory: string,
  targetKeyOrLabel: string,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): boolean {
  const targetNorm = (targetKeyOrLabel || '').trim().toLowerCase();
  if (!targetNorm || targetNorm === 'all') return true;

  const assetNorm = (assetCategory || '').trim().toLowerCase();
  if (!assetNorm) return false;

  const assetCanonical = getCategoryLabel(assetCategory, categories).trim().toLowerCase();
  const targetCanonical = getCategoryLabel(targetKeyOrLabel, categories).trim().toLowerCase();

  return assetCanonical === targetCanonical || assetNorm === targetNorm;
}

/**
 * Standardizes all categories to clean human-readable names (`key === label`),
 * deduplicates Settings categories, and migrates legacy asset category codes
 * (e.g. `cat-1796...`, `it`, `office`) to their clean labels.
 */
export function normalizeCategoriesAndAssets(
  assets: Asset[],
  settings: OrganizationSettings
): {
  assets: Asset[];
  settings: OrganizationSettings;
  updatedAssetCount: number;
} {
  const seenLabels = new Map<string, CategoryOption>();
  for (const cat of settings.categories) {
    const cleanLabel = cat.label.trim();
    if (!cleanLabel) continue;
    const norm = cleanLabel.toLowerCase();
    if (!seenLabels.has(norm)) {
      seenLabels.set(norm, { key: cleanLabel, label: cleanLabel });
    }
  }

  let updatedAssetCount = 0;
  const now = new Date().toISOString();
  const normalizedAssets = assets.map((asset) => {
    const resolvedLabel = getCategoryLabel(asset.category, settings.categories).trim();
    if (resolvedLabel && resolvedLabel !== 'ไม่ระบุหมวดหมู่') {
      const norm = resolvedLabel.toLowerCase();
      if (!seenLabels.has(norm)) {
        seenLabels.set(norm, { key: resolvedLabel, label: resolvedLabel });
      }
      if (asset.category !== resolvedLabel) {
        updatedAssetCount += 1;
        return { ...asset, category: resolvedLabel, lastUpdated: now };
      }
    }
    return asset;
  });

  return {
    assets: normalizedAssets,
    settings: {
      ...settings,
      categories: Array.from(seenLabels.values()),
    },
    updatedAssetCount,
  };
}

export const SETTINGS_SHEET_HEADERS = ['Type', 'Key', 'Label'];

export function serializeSettingsToSheetRows(settings: OrganizationSettings): string[][] {
  return [
    SETTINGS_SHEET_HEADERS,
    ...settings.categories.map((c) => ['category', c.key, c.label]),
    ...settings.departments.map((d) => ['department', d.key, d.label]),
    ...(settings.locations ?? []).map((l) => ['location', l.key, l.label]),
  ];
}

export function parseSheetRowsToSettings(rows: string[][]): OrganizationSettings {
  if (!rows || rows.length < 2) {
    return {
      categories: [...DEFAULT_CATEGORIES],
      departments: [...DEFAULT_DEPARTMENTS],
      locations: [...DEFAULT_LOCATIONS],
    };
  }

  const categories: CategoryOption[] = [];
  const departments: DepartmentOption[] = [];
  const locations: LocationOption[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) continue;
    const type = (row[0] || '').trim().toLowerCase();
    const key = (row[1] || '').trim();
    const label = (row[2] || '').trim();
    if (!key || !label) continue;

    if (type === 'category') {
      categories.push({ key, label });
    } else if (type === 'department') {
      departments.push({ key, label });
    } else if (type === 'location') {
      locations.push({ key, label });
    }
  }

  return {
    categories: categories.length > 0 ? categories : [...DEFAULT_CATEGORIES],
    departments: departments.length > 0 ? departments : [...DEFAULT_DEPARTMENTS],
    locations: locations.length > 0 ? locations : [...DEFAULT_LOCATIONS],
  };
}

/**
 * Extracts a clean ID Asset string from raw QR code payloads:
 * - Plain ID (e.g. "002300005195", "AST-2026-001")
 * - Labeled text (e.g. "ID: 002300005195\nMain: Notebook")
 * - URL with id/asset/code query parameter
 */
export function extractAssetIdFromQr(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  // 1. Check for explicit ID: / Asset ID: / Code: prefix (common on hospital & org tags)
  const labelMatch = trimmed.match(/(?:^|[\s\r\n,;])(?:asset[\s_-]*id|id|code)\s*[:=]\s*([a-zA-Z0-9._/-]+)/i);
  if (labelMatch?.[1]) {
    return labelMatch[1].trim();
  }

  // 2. Check URL query parameter (?id=... or ?asset=...)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsedUrl = new URL(trimmed);
      const paramId =
        parsedUrl.searchParams.get('id') ||
        parsedUrl.searchParams.get('assetId') ||
        parsedUrl.searchParams.get('code');
      if (paramId?.trim()) return paramId.trim();
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      const lastSegment = segments[segments.length - 1];
      if (lastSegment) return decodeURIComponent(lastSegment).trim();
    } catch {
      // fall through
    }
  }

  // 3. Multi-line QR payload: take the first non-empty token/line
  const firstLine = trimmed.split(/[\r\n]+/)[0]?.trim() || trimmed;
  return firstLine;
}

export const CONDITION_LABELS: Record<AssetCondition, string> = {
  excellent: 'สมบูรณ์ 100%',
  good: 'ใช้งานได้ดี',
  fair: 'มีร่องรอยใช้งาน',
  needs_repair: 'ต้องซ่อมบำรุง',
};

export const AUDIT_STATUS_LABELS: Record<AuditStatus, string> = {
  pending: 'ยังไม่ตรวจเช็ค',
  verified: 'ตรวจพบปกติ',
  issue: 'พบชำรุด / ต้องซ่อม',
  missing: 'ไม่พบ / สูญหาย',
};

export const ACTION_LABELS: Record<TransactionAction, string> = {
  check_out: 'เบิกใช้งาน',
  check_in: 'ส่งคืนหน่วยงาน',
  audit: 'ตรวจเช็คประจำปี',
  register: 'ลงทะเบียนใหม่',
  update: 'แก้ไขข้อมูล',
};

export interface AssetMetrics {
  total: number;
  available: number;
  checkedOut: number;
  maintenance: number;
  damaged: number;
  auditedCount: number;
  auditVerifiedCount: number;
  auditPendingCount: number;
  auditIssueCount: number;
  auditPercent: number;
  totalValue: number;
}

export function computeAssetMetrics(assets: Asset[]): AssetMetrics {
  const total = assets.length;
  let available = 0;
  let checkedOut = 0;
  let maintenance = 0;
  let damaged = 0;
  let auditedCount = 0;
  let auditVerifiedCount = 0;
  let auditPendingCount = 0;
  let auditIssueCount = 0;
  let totalValue = 0;

  for (const item of assets) {
    if (item.status === 'available') available += 1;
    else if (item.status === 'checked_out') checkedOut += 1;
    else if (item.status === 'maintenance') maintenance += 1;
    else if (item.status === 'damaged') damaged += 1;

    if (item.auditStatus === 'pending') {
      auditPendingCount += 1;
    } else {
      auditedCount += 1;
      if (item.auditStatus === 'verified') auditVerifiedCount += 1;
      else auditIssueCount += 1;
    }

    totalValue += Number.isFinite(item.purchaseValue) ? item.purchaseValue : 0;
  }

  const auditPercent = total === 0 ? 0 : Math.round((auditedCount / total) * 100);

  return {
    total,
    available,
    checkedOut,
    maintenance,
    damaged,
    auditedCount,
    auditVerifiedCount,
    auditPendingCount,
    auditIssueCount,
    auditPercent,
    totalValue,
  };
}

export interface AssetFilterCriteria {
  query: string;
  status: AssetStatus | 'all';
  category: AssetCategory | 'all';
}

export function filterAssets(
  assets: Asset[],
  criteria: AssetFilterCriteria,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): Asset[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();

  return assets.filter((asset) => {
    if (criteria.status !== 'all' && asset.status !== criteria.status) {
      return false;
    }
    if (
      criteria.category !== 'all' &&
      !matchesCategory(asset.category, criteria.category, categories)
    ) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const searchable = [
      asset.code,
      asset.name,
      asset.serialNumber,
      asset.location,
      asset.department,
      asset.holder,
      asset.notes,
      asset.category,
      getCategoryLabel(asset.category, categories),
      STATUS_LABELS[asset.status],
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export function filterAuditAssets(
  assets: Asset[],
  auditFilter: AuditStatus | 'all',
  query: string
): Asset[] {
  const normalizedQuery = query.trim().toLowerCase();

  return assets.filter((asset) => {
    if (auditFilter !== 'all' && asset.auditStatus !== auditFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const searchable = [
      asset.code,
      asset.name,
      asset.serialNumber,
      asset.location,
      asset.department,
      asset.holder,
      asset.auditNote,
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof AssetFormInput, string>>;
}

export function validateAssetInput(
  input: AssetFormInput,
  existingAssets: Asset[],
  editingId?: string
): ValidationResult {
  const errors: Partial<Record<keyof AssetFormInput, string>> = {};
  const trimmedCode = input.code.trim();
  const trimmedName = input.name.trim();
  const trimmedLocation = input.location.trim();
  const trimmedDept = input.department.trim();

  if (!trimmedCode) {
    errors.code = 'กรุณาระบุ ID Asset (หรือสแกน QR Code จากป้ายครุภัณฑ์)';
  } else {
    const duplicate = existingAssets.find(
      (a) => a.code.trim().toLowerCase() === trimmedCode.toLowerCase() && a.id !== editingId
    );
    if (duplicate) {
      errors.code = `ID Asset "${trimmedCode}" มีอยู่ในระบบแล้ว`;
    }
  }

  if (!trimmedName) {
    errors.name = 'กรุณาระบุชื่อรายการครุภัณฑ์';
  }

  if (!trimmedLocation) {
    errors.location = 'กรุณาระบุสถานที่จัดเก็บหรือจุดใช้งาน';
  }

  if (!trimmedDept) {
    errors.department = 'กรุณาระบุฝ่ายหรือหน่วยงานที่รับผิดชอบ';
  }

  if (Number.isNaN(input.purchaseValue) || input.purchaseValue < 0) {
    errors.purchaseValue = 'มูลค่าครุภัณฑ์ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface CheckInOutPayload {
  assetId: string;
  action: 'check_out' | 'check_in' | 'audit';
  actorName: string;
  department: string;
  location: string;
  condition: AssetCondition;
  note: string;
  photoUrl?: string;
  fiscalYear: string;
  timestamp?: string;
}

export function applyCheckInOutTransaction(
  assets: Asset[],
  transactions: AssetTransaction[],
  payload: CheckInOutPayload
): { assets: Asset[]; transactions: AssetTransaction[]; updatedAsset: Asset | null } {
  const target = assets.find((a) => a.id === payload.assetId);
  if (!target) {
    return { assets, transactions, updatedAsset: null };
  }

  const now = payload.timestamp ?? new Date().toISOString();
  const actor = payload.actorName.trim() || 'เจ้าหน้าที่ผู้ดูแลครุภัณฑ์';
  const nextLocation = payload.location.trim() || target.location;
  const nextDept = payload.department.trim() || target.department;

  let nextStatus: AssetStatus = target.status;
  let nextHolder = target.holder;
  let nextAuditStatus: AuditStatus = target.auditStatus;
  let nextAuditDate = target.auditDate;
  let nextAuditBy = target.auditBy;
  let nextAuditNote = target.auditNote;

  if (payload.action === 'check_out') {
    nextStatus = payload.condition === 'needs_repair' ? 'maintenance' : 'checked_out';
    nextHolder = actor;
  } else if (payload.action === 'check_in') {
    nextStatus = payload.condition === 'needs_repair' ? 'maintenance' : 'available';
    nextHolder = 'จัดเก็บภายในหน่วยงาน';
  } else if (payload.action === 'audit') {
    nextAuditStatus = payload.condition === 'needs_repair' ? 'issue' : 'verified';
    nextAuditDate = now;
    nextAuditBy = actor;
    nextAuditNote = payload.note.trim() || `ตรวจผ่าน QR (${CONDITION_LABELS[payload.condition]})`;
    if (payload.condition === 'needs_repair') {
      nextStatus = 'maintenance';
    }
  }

  const updatedAsset: Asset = {
    ...target,
    status: nextStatus,
    holder: nextHolder,
    department: nextDept,
    location: nextLocation,
    condition: payload.condition,
    photoUrl: payload.photoUrl ? payload.photoUrl : target.photoUrl,
    notes: payload.note.trim() ? payload.note.trim() : target.notes,
    lastUpdated: now,
    auditYear: payload.fiscalYear,
    auditStatus: nextAuditStatus,
    auditDate: nextAuditDate,
    auditBy: nextAuditBy,
    auditNote: nextAuditNote,
  };

  const nextAssets = assets.map((a) => (a.id === target.id ? updatedAsset : a));

  const newTx: AssetTransaction = {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assetId: target.id,
    assetCode: target.code,
    assetName: target.name,
    action: payload.action,
    actorName: actor,
    department: nextDept,
    location: nextLocation,
    condition: payload.condition,
    note: payload.note.trim() || ACTION_LABELS[payload.action],
    photoUrl: payload.photoUrl,
    timestamp: now,
  };

  return {
    assets: nextAssets,
    transactions: [newTx, ...transactions],
    updatedAsset,
  };
}

export interface AnnualAuditDecisionPayload {
  assetId: string;
  auditStatus: AuditStatus;
  inspectorName: string;
  note: string;
  photoUrl?: string;
  fiscalYear: string;
  timestamp?: string;
}

export function applyAnnualAuditDecision(
  assets: Asset[],
  transactions: AssetTransaction[],
  payload: AnnualAuditDecisionPayload
): { assets: Asset[]; transactions: AssetTransaction[] } {
  const target = assets.find((a) => a.id === payload.assetId);
  if (!target) {
    return { assets, transactions };
  }

  const now = payload.timestamp ?? new Date().toISOString();
  const inspector = payload.inspectorName.trim() || 'คณะกรรมการตรวจนับพัสดุ';

  let nextStatus = target.status;
  let nextCondition = target.condition;

  if (payload.auditStatus === 'issue') {
    nextCondition = 'needs_repair';
    if (nextStatus === 'available') {
      nextStatus = 'maintenance';
    }
  } else if (payload.auditStatus === 'missing') {
    nextStatus = 'damaged';
  }

  const updatedAsset: Asset = {
    ...target,
    status: nextStatus,
    condition: nextCondition,
    photoUrl: payload.photoUrl ? payload.photoUrl : target.photoUrl,
    lastUpdated: now,
    auditYear: payload.fiscalYear,
    auditStatus: payload.auditStatus,
    auditDate: payload.auditStatus === 'pending' ? '' : now,
    auditBy: payload.auditStatus === 'pending' ? '' : inspector,
    auditNote: payload.note.trim(),
  };

  const nextAssets = assets.map((a) => (a.id === target.id ? updatedAsset : a));

  if (payload.auditStatus === 'pending') {
    return { assets: nextAssets, transactions };
  }

  const newTx: AssetTransaction = {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assetId: target.id,
    assetCode: target.code,
    assetName: target.name,
    action: 'audit',
    actorName: inspector,
    department: target.department,
    location: target.location,
    condition: nextCondition,
    note: payload.note.trim() || `ตรวจเช็คประจำปี ${payload.fiscalYear}: ${AUDIT_STATUS_LABELS[payload.auditStatus]}`,
    photoUrl: payload.photoUrl,
    timestamp: now,
  };

  return {
    assets: nextAssets,
    transactions: [newTx, ...transactions],
  };
}

export function getCurrentThaiFiscalYear(date = new Date()): string {
  const gregorianYear = date.getFullYear();
  const fiscalGregorian = date.getMonth() >= 9 ? gregorianYear + 1 : gregorianYear;
  return String(fiscalGregorian + 543);
}

export function generateNextAssetCode(
  assets: Asset[],
  year = String(new Date().getFullYear())
): string {
  const prefix = `AST-${year}-`;
  let maxNum = 0;

  for (const item of assets) {
    if (item.code.toUpperCase().startsWith(prefix)) {
      const tail = item.code.slice(prefix.length);
      const parsed = Number.parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export const ASSET_SHEET_HEADERS = [
  'ID',
  'AssetCode',
  'Name',
  'Category',
  'SerialNumber',
  'Location',
  'Department',
  'Holder',
  'Status',
  'Condition',
  'PurchaseYear',
  'PurchaseValue',
  'PhotoRef',
  'Notes',
  'LastUpdated',
  'AuditYear',
  'AuditStatus',
  'AuditDate',
  'AuditBy',
  'AuditNote',
];

export const TRANSACTION_SHEET_HEADERS = [
  'TransactionID',
  'AssetCode',
  'AssetName',
  'Action',
  'ActorName',
  'Department',
  'Location',
  'Condition',
  'Note',
  'Timestamp',
  'AssetID',
  'PhotoRef',
];

export const AUDIT_SHEET_HEADERS = [
  'FiscalYear',
  'AssetCode',
  'Name',
  'Category',
  'SerialNumber',
  'Department',
  'Location',
  'CurrentHolder',
  'AssetStatus',
  'AuditStatus',
  'AuditDate',
  'Inspector',
  'AuditNote',
];

function sanitizePhotoForSheet(photoUrl: string): string {
  // Google Sheets cells have a 50,000 char limit. Keep URLs or short refs; keep small data URLs under 40,000 chars.
  if (!photoUrl) return '';
  if (photoUrl.length <= 40000) return photoUrl;
  return '';
}

export function serializeAssetsToSheetRows(assets: Asset[]): string[][] {
  return [
    ASSET_SHEET_HEADERS,
    ...assets.map((a) => [
      a.id,
      a.code,
      a.name,
      a.category,
      a.serialNumber,
      a.location,
      a.department,
      a.holder,
      a.status,
      a.condition,
      a.purchaseYear,
      String(a.purchaseValue ?? 0),
      sanitizePhotoForSheet(a.photoUrl),
      a.notes,
      a.lastUpdated,
      a.auditYear,
      a.auditStatus,
      a.auditDate,
      a.auditBy,
      a.auditNote,
    ]),
  ];
}

const VALID_STATUSES = new Set<AssetStatus>(['available', 'checked_out', 'maintenance', 'damaged']);
const VALID_CONDITIONS = new Set<AssetCondition>(['excellent', 'good', 'fair', 'needs_repair']);
const VALID_AUDITS = new Set<AuditStatus>(['pending', 'verified', 'issue', 'missing']);
const VALID_ACTIONS = new Set<TransactionAction>(['check_out', 'check_in', 'audit', 'register', 'update']);

function normalizeAssetStatus(raw: string): AssetStatus {
  const v = raw.trim().toLowerCase();
  if (VALID_STATUSES.has(v as AssetStatus)) return v as AssetStatus;
  if (v.includes('พร้อม')) return 'available';
  if (v.includes('กำลัง') || v.includes('เบิก')) return 'checked_out';
  if (v.includes('ซ่อม')) return 'maintenance';
  if (v.includes('ชำรุด') || v.includes('จำหน่าย')) return 'damaged';
  return 'available';
}

function normalizeAssetCondition(raw: string): AssetCondition {
  const v = raw.trim().toLowerCase();
  if (VALID_CONDITIONS.has(v as AssetCondition)) return v as AssetCondition;
  if (v.includes('สมบูรณ์') || v.includes('100')) return 'excellent';
  if (v.includes('ดี')) return 'good';
  if (v.includes('ร่องรอย')) return 'fair';
  if (v.includes('ซ่อม')) return 'needs_repair';
  return 'good';
}

function normalizeAuditStatus(raw: string): AuditStatus {
  const v = raw.trim().toLowerCase();
  if (VALID_AUDITS.has(v as AuditStatus)) return v as AuditStatus;
  if (v.includes('ปกติ')) return 'verified';
  if (v.includes('ชำรุด') || v.includes('ซ่อม')) return 'issue';
  if (v.includes('ไม่พบ') || v.includes('สูญหาย')) return 'missing';
  return 'pending';
}

export function parseSheetRowsToAssets(rows: string[][], fallbackFiscalYear = '2569'): Asset[] {
  if (!rows || rows.length < 2) return [];

  const parsed: Asset[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || (!row[1]?.trim() && !row[2]?.trim())) continue;

    const categoryRaw = (row[3] || '').trim();
    const valueParsed = Number(row[11]);

    parsed.push({
      id: (row[0] || `sheet-asset-${i}`).trim(),
      code: (row[1] || `AST-2026-${String(i).padStart(3, '0')}`).trim(),
      name: (row[2] || 'ครุภัณฑ์ไม่ระบุชื่อ').trim(),
      category: categoryRaw || 'office',
      serialNumber: (row[4] || '-').trim(),
      location: (row[5] || 'ภายในหน่วยงาน').trim(),
      department: (row[6] || 'ฝ่ายธุรการ').trim(),
      holder: (row[7] || 'จัดเก็บภายในหน่วยงาน').trim(),
      status: normalizeAssetStatus(row[8] || ''),
      condition: normalizeAssetCondition(row[9] || ''),
      purchaseYear: (row[10] || fallbackFiscalYear).trim(),
      purchaseValue: Number.isFinite(valueParsed) && valueParsed >= 0 ? valueParsed : 0,
      photoUrl: (row[12] || '').trim(),
      notes: (row[13] || '').trim(),
      lastUpdated: (row[14] || new Date().toISOString()).trim(),
      auditYear: (row[15] || fallbackFiscalYear).trim(),
      auditStatus: normalizeAuditStatus(row[16] || ''),
      auditDate: (row[17] || '').trim(),
      auditBy: (row[18] || '').trim(),
      auditNote: (row[19] || '').trim(),
    });
  }

  return parsed;
}

export function serializeTransactionsToSheetRows(transactions: AssetTransaction[]): string[][] {
  return [
    TRANSACTION_SHEET_HEADERS,
    ...transactions.map((tx) => [
      tx.id,
      tx.assetCode,
      tx.assetName,
      tx.action,
      tx.actorName,
      tx.department,
      tx.location,
      tx.condition,
      tx.note,
      tx.timestamp,
      tx.assetId,
      sanitizePhotoForSheet(tx.photoUrl || ''),
    ]),
  ];
}

export function parseSheetRowsToTransactions(rows: string[][]): AssetTransaction[] {
  if (!rows || rows.length < 2) return [];

  const parsed: AssetTransaction[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || !row[1]?.trim()) continue;
    const actionRaw = (row[3] || '').trim() as TransactionAction;
    const conditionRaw = (row[7] || '').trim() as AssetCondition;
    const photoRef = (row[11] || '').trim();

    parsed.push({
      id: (row[0] || `sheet-tx-${i}`).trim(),
      assetId: (row[10] || row[1] || `sheet-tx-${i}`).trim(),
      assetCode: (row[1] || '').trim(),
      assetName: (row[2] || '').trim(),
      action: VALID_ACTIONS.has(actionRaw) ? actionRaw : 'update',
      actorName: (row[4] || 'เจ้าหน้าที่').trim(),
      department: (row[5] || '-').trim(),
      location: (row[6] || '-').trim(),
      condition: VALID_CONDITIONS.has(conditionRaw) ? conditionRaw : 'good',
      note: (row[8] || '').trim(),
      photoUrl: photoRef || undefined,
      timestamp: (row[9] || new Date().toISOString()).trim(),
    });
  }

  return parsed;
}

export function serializeAuditToSheetRows(
  assets: Asset[],
  fiscalYear: string,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): string[][] {
  return [
    AUDIT_SHEET_HEADERS,
    ...assets.map((a) => [
      fiscalYear,
      a.code,
      a.name,
      getCategoryLabel(a.category, categories),
      a.serialNumber,
      a.department,
      a.location,
      a.holder,
      STATUS_LABELS[a.status],
      AUDIT_STATUS_LABELS[a.auditStatus],
      a.auditDate,
      a.auditBy,
      a.auditNote,
    ]),
  ];
}

function escapeCsvCell(value: string): string {
  const raw = String(value ?? '');
  // Guard against spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateAuditCsv(assets: Asset[], fiscalYear: string): string {
  const rows = serializeAuditToSheetRows(assets, fiscalYear);
  const body = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}

/**
 * Computes a deterministic fingerprint of assets + transactions so we can detect
 * out-of-band edits made directly in Google Sheets or from another browser session.
 */
export function computeSyncFingerprint(
  assets: Asset[],
  transactions: AssetTransaction[]
): string {
  const sortedAssets = [...assets]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => [
      a.id,
      a.code,
      a.name,
      a.category,
      a.serialNumber,
      a.location,
      a.department,
      a.holder,
      a.status,
      a.condition,
      a.purchaseYear,
      String(a.purchaseValue ?? 0),
      sanitizePhotoForSheet(a.photoUrl),
      a.notes,
      a.lastUpdated,
      a.auditYear,
      a.auditStatus,
      a.auditDate,
      a.auditBy,
      a.auditNote,
    ]);

  const sortedTx = [...transactions]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((tx) => [
      tx.id,
      tx.assetCode,
      tx.action,
      tx.actorName,
      tx.timestamp,
      tx.note,
    ]);

  const payload = JSON.stringify({ a: sortedAssets, t: sortedTx });
  // Fast deterministic FNV-1a 64-bit-like dual-32-bit hash (works identically in browser & Node)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}-${assets.length}-${transactions.length}`;
}

export interface MergeResult {
  assets: Asset[];
  transactions: AssetTransaction[];
  addedFromRemote: number;
  updatedFromRemote: number;
  keptLocal: number;
}

export interface MergeOptions {
  deletedAssetIds?: string[];
}

/**
 * Checks whether any asset the current user just edited was ALSO modified remotely
 * after the user's last sync timestamp. If false, Auto Smart Merge is 100% safe.
 */
export function hasSameAssetConflict(
  mutatedAssetIds: string[],
  remoteAssets: Asset[],
  baseSyncedAt?: string | null
): boolean {
  if (!mutatedAssetIds.length) return false;
  const baseMs = baseSyncedAt ? Date.parse(baseSyncedAt) || 0 : 0;
  const remoteMap = new Map(remoteAssets.map((a) => [a.id, a]));

  for (const id of mutatedAssetIds) {
    const remote = remoteMap.get(id);
    if (!remote) continue;
    const remoteMs = Date.parse(remote.lastUpdated || '') || 0;
    if (baseMs > 0 && remoteMs > baseMs) {
      return true;
    }
  }
  return false;
}

/**
 * Merges local and remote datasets safely without losing updates from other users:
 * - Assets are matched by `id`; the version with the newer `lastUpdated` timestamp wins.
 * - Explicitly deleted asset IDs (`deletedAssetIds`) are kept deleted and never resurrected.
 * - Transactions are union-merged by `id` and sorted newest-first.
 */
export function mergeAssetDatasets(
  localAssets: Asset[],
  localTransactions: AssetTransaction[],
  remoteAssets: Asset[],
  remoteTransactions: AssetTransaction[],
  options?: MergeOptions
): MergeResult {
  const deletedSet = new Set(options?.deletedAssetIds ?? []);
  const mergedMap = new Map<string, Asset>();
  for (const item of localAssets) {
    if (!deletedSet.has(item.id)) {
      mergedMap.set(item.id, item);
    }
  }

  let addedFromRemote = 0;
  let updatedFromRemote = 0;
  let keptLocal = 0;

  for (const remote of remoteAssets) {
    if (deletedSet.has(remote.id)) continue;
    const local = mergedMap.get(remote.id);
    if (!local) {
      mergedMap.set(remote.id, remote);
      addedFromRemote += 1;
    } else {
      const localTime = Date.parse(local.lastUpdated || '') || 0;
      const remoteTime = Date.parse(remote.lastUpdated || '') || 0;
      if (remoteTime > localTime) {
        mergedMap.set(remote.id, remote);
        updatedFromRemote += 1;
      } else {
        keptLocal += 1;
      }
    }
  }

  const mergedAssets = Array.from(mergedMap.values()).sort((a, b) =>
    a.code.localeCompare(b.code, 'th')
  );

  const txMap = new Map<string, AssetTransaction>();
  for (const tx of remoteTransactions) {
    txMap.set(tx.id, tx);
  }
  for (const tx of localTransactions) {
    if (!txMap.has(tx.id)) {
      txMap.set(tx.id, tx);
    }
  }
  const mergedTransactions = Array.from(txMap.values()).sort(
    (a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0)
  );

  return {
    assets: mergedAssets,
    transactions: mergedTransactions,
    addedFromRemote,
    updatedFromRemote,
    keptLocal,
  };
}

export function formatThaiDateTime(isoString: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
