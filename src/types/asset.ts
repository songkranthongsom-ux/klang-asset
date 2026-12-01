export type AssetStatus = 'available' | 'checked_out' | 'maintenance' | 'damaged';

// Dynamic category key (supports built-in defaults + admin-defined categories)
export type AssetCategory = string;

export type AssetCondition = 'excellent' | 'good' | 'fair' | 'needs_repair';

export type AuditStatus = 'pending' | 'verified' | 'issue' | 'missing';

export type TransactionAction = 'check_out' | 'check_in' | 'audit' | 'register' | 'update';

export type AppView = 'dashboard' | 'registry' | 'scanner' | 'audit' | 'settings' | 'sheets';

export type UserRole = 'admin' | 'staff';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
}

export interface ManagedUser extends AuthUser {
  createdAt: string;
  active: boolean;
}

export interface CategoryOption {
  key: string;
  label: string;
}

export interface DepartmentOption {
  key: string;
  label: string;
}

export interface LocationOption {
  key: string;
  label: string;
}

export interface OrganizationSettings {
  categories: CategoryOption[];
  departments: DepartmentOption[];
  locations: LocationOption[];
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  category: AssetCategory;
  serialNumber: string;
  location: string;
  department: string;
  holder: string;
  status: AssetStatus;
  condition: AssetCondition;
  purchaseYear: string;
  purchaseValue: number;
  photoUrl: string;
  notes: string;
  lastUpdated: string;
  auditYear: string;
  auditStatus: AuditStatus;
  auditDate: string;
  auditBy: string;
  auditNote: string;
}

export interface AssetTransaction {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  action: TransactionAction;
  actorName: string;
  department: string;
  location: string;
  condition: AssetCondition;
  note: string;
  photoUrl?: string;
  timestamp: string;
}

export interface AssetFormInput {
  code: string;
  name: string;
  category: AssetCategory;
  serialNumber: string;
  location: string;
  department: string;
  holder: string;
  status: AssetStatus;
  condition: AssetCondition;
  purchaseYear: string;
  purchaseValue: number;
  photoUrl: string;
  notes: string;
}

export interface SheetTabMapping {
  assetsTab: string;
  transactionsTab: string;
  auditTab: string;
}

export interface SpreadsheetConnection {
  spreadsheetId: string;
  spreadsheetTitle: string;
  availableTabs: string[];
  tabMapping: SheetTabMapping;
  lastSyncedAt: string | null;
  lastSyncedRevision?: number;
  lastSyncedFingerprint?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
}

export interface SyncConflictInfo {
  remoteRevision: number;
  localBaseRevision: number;
  remoteUpdatedBy: string;
  remoteUpdatedAt: string;
  remoteAssetCount: number;
  remoteTransactionCount: number;
  localAssetCount: number;
  localTransactionCount: number;
  remoteAssets: Asset[];
  remoteTransactions: AssetTransaction[];
  remoteFingerprint: string;
}

export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  variant?: 'navy' | 'danger' | 'highlight';
  /** When set, user must type this exact string (e.g. asset code) to unlock confirm button */
  requireConfirmText?: string;
  requireConfirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}
