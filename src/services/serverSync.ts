import {
  Asset,
  AssetTransaction,
  OrganizationSettings,
  SheetTabMapping,
  SyncConflictInfo,
} from '../types/asset';

export interface ServerSheetsInitResponse {
  configured: boolean;
  error?: string;
  spreadsheetId?: string;
  spreadsheetTitle?: string;
  availableTabs?: string[];
  tabMapping?: SheetTabMapping;
  createdTabs?: string[];
  assets?: Asset[];
  transactions?: AssetTransaction[];
  settings?: OrganizationSettings;
  revision?: number;
  updatedBy?: string;
  updatedAt?: string;
  fingerprint?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
}

export interface ServerSheetsPushSuccess {
  ok: true;
  conflict?: false;
  autoMerged?: boolean;
  mergeSummary?: { addedFromRemote: number; updatedFromRemote: number };
  revision: number;
  updatedAt: string;
  fingerprint: string;
  availableTabs: string[];
  assets: Asset[];
  transactions: AssetTransaction[];
  uploadedPhotoCount: number;
  driveFolderId?: string;
  driveFolderUrl?: string;
  driveWarning?: string;
}

export interface ServerSheetsPushConflict {
  ok?: false;
  conflict: true;
  info: SyncConflictInfo;
}

export async function fetchServerSheetsState(
  fiscalYear: string
): Promise<ServerSheetsInitResponse> {
  const res = await fetch(`/api/sheets?fiscalYear=${encodeURIComponent(fiscalYear)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  // On local Vite dev without Vercel CLI, /api/sheets may return 404 HTML
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return { configured: false };
  }

  const data = (await res.json()) as ServerSheetsInitResponse;
  if (!res.ok) {
    throw new Error(data.error || `เชื่อมต่อ Server API ไม่สำเร็จ (${res.status})`);
  }
  return data;
}

export async function pushToServerSheets(params: {
  assets: Asset[];
  transactions: AssetTransaction[];
  settings?: OrganizationSettings;
  fiscalYear: string;
  tabMapping: SheetTabMapping;
  baseRevision?: number;
  baseFingerprint?: string;
  baseSyncedAt?: string | null;
  updatedBy?: string;
  forceOverwrite?: boolean;
  autoMerge?: boolean;
  mutatedAssetIds?: string[];
  deletedAssetIds?: string[];
}): Promise<ServerSheetsPushSuccess | ServerSheetsPushConflict> {
  const res = await fetch('/api/sheets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as Record<string, unknown>;

  if (res.status === 409 && data.conflict === true) {
    return {
      conflict: true,
      info: {
        remoteRevision: Number(data.remoteRevision ?? 0),
        localBaseRevision: Number(data.localBaseRevision ?? 0),
        remoteUpdatedBy: String(data.remoteUpdatedBy ?? ''),
        remoteUpdatedAt: String(data.remoteUpdatedAt ?? ''),
        remoteAssetCount: Number(data.remoteAssetCount ?? 0),
        remoteTransactionCount: Number(data.remoteTransactionCount ?? 0),
        localAssetCount: params.assets.length,
        localTransactionCount: params.transactions.length,
        remoteAssets: (data.remoteAssets as Asset[]) || [],
        remoteTransactions: (data.remoteTransactions as AssetTransaction[]) || [],
        remoteFingerprint: String(data.remoteFingerprint ?? ''),
      },
    };
  }

  if (!res.ok) {
    throw new Error(String(data.error || `ซิงค์ข้อมูลไม่สำเร็จ (${res.status})`));
  }

  return data as unknown as ServerSheetsPushSuccess;
}

export async function saveSettingsToServerSheets(
  settings: OrganizationSettings,
  fiscalYear: string
): Promise<OrganizationSettings> {
  const res = await fetch('/api/sheets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      action: 'saveSettings',
      settings,
      fiscalYear,
    }),
  });

  const data = (await res.json()) as { settings?: OrganizationSettings; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'ไม่สามารถบันทึกการตั้งค่าลง Google Sheets ได้');
  }
  return data.settings || settings;
}
