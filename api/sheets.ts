import {
  ASSET_SHEET_HEADERS,
  AUDIT_SHEET_HEADERS,
  DEFAULT_ORG_SETTINGS,
  SETTINGS_SHEET_HEADERS,
  TRANSACTION_SHEET_HEADERS,
  computeSyncFingerprint,
  getCurrentThaiFiscalYear,
  hasSameAssetConflict,
  mergeAssetDatasets,
  parseSheetRowsToAssets,
  parseSheetRowsToSettings,
  parseSheetRowsToTransactions,
  serializeAssetsToSheetRows,
  serializeAuditToSheetRows,
  serializeSettingsToSheetRows,
  serializeTransactionsToSheetRows,
} from '../src/utils/assetLogic.js';
import type {
  Asset,
  AssetTransaction,
  OrganizationSettings,
  SheetTabMapping,
} from '../src/types/asset.js';
import { getServerGoogleConfig, getServiceAccountAccessToken } from './_googleServerAuth.js';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const SYNC_META_TAB = '_SyncMeta';
const SETTINGS_TAB = 'Settings';

interface SheetInfo {
  sheetId: number;
  title: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Google API error (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

async function fetchSpreadsheetInfo(spreadsheetId: string, token: string): Promise<{
  title: string;
  sheets: SheetInfo[];
}> {
  const data = await fetchJson<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(sheetId,title)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  const sheets: SheetInfo[] = (data.sheets ?? [])
    .filter((s) => typeof s.properties?.sheetId === 'number' && Boolean(s.properties?.title))
    .map((s) => ({
      sheetId: s.properties!.sheetId!,
      title: s.properties!.title!,
    }));

  return {
    title: data.properties?.title || 'Google Spreadsheet',
    sheets,
  };
}

/**
 * Ensures required tables/tabs exist in the Google Sheet, writes column headers
 * to any empty tab, freezes row 1, and applies clean navy header formatting.
 */
async function ensureTablesAndHeaders(
  spreadsheetId: string,
  existingSheets: SheetInfo[],
  tabMapping: SheetTabMapping,
  token: string
): Promise<{ sheets: SheetInfo[]; createdTabs: string[] }> {
  const requiredTabs = [
    tabMapping.assetsTab,
    tabMapping.transactionsTab,
    tabMapping.auditTab,
    SETTINGS_TAB,
    SYNC_META_TAB,
  ];
  const existingTitles = new Set(existingSheets.map((s) => s.title));
  const missingTabs = requiredTabs.filter((title) => !existingTitles.has(title));

  let sheets = [...existingSheets];

  if (missingTabs.length > 0) {
    const batchRes = await fetchJson<{
      replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
    }>(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: missingTabs.map((title) => ({
          addSheet: {
            properties:
              title === SYNC_META_TAB
                ? { title, hidden: true }
                : { title, gridProperties: { frozenRowCount: 1 } },
          },
        })),
      }),
    });

    for (const reply of batchRes.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props && typeof props.sheetId === 'number' && props.title) {
        sheets.push({ sheetId: props.sheetId, title: props.title });
      }
    }
  }

  // Check header row (row 1) of each required tab so we initialize empty tables without overwriting data
  const headerSpecs: Array<{
    tab: string;
    headers: string[];
    isMeta?: boolean;
    isSettings?: boolean;
  }> = [
    { tab: tabMapping.assetsTab, headers: ASSET_SHEET_HEADERS },
    { tab: tabMapping.transactionsTab, headers: TRANSACTION_SHEET_HEADERS },
    { tab: tabMapping.auditTab, headers: AUDIT_SHEET_HEADERS },
    { tab: SETTINGS_TAB, headers: SETTINGS_SHEET_HEADERS, isSettings: true },
    { tab: SYNC_META_TAB, headers: ['Key', 'Value'], isMeta: true },
  ];

  const checkRanges = headerSpecs.map((spec) => `${quoteSheetName(spec.tab)}!A1:Z1`);
  const query = checkRanges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const existingHeadersData = await fetchJson<{
    valueRanges?: Array<{ values?: string[][] }>;
  }>(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const headerUpdates: Array<{ range: string; values: string[][] }> = [];
  const tabsToFormat: Array<{ sheetId: number; colCount: number }> = [];

  headerSpecs.forEach((spec, idx) => {
    const firstRow = existingHeadersData.valueRanges?.[idx]?.values?.[0] ?? [];
    if (firstRow.length === 0) {
      headerUpdates.push({
        range: `${quoteSheetName(spec.tab)}!A1`,
        values: spec.isMeta
          ? [
              ['Key', 'Value'],
              ['revision', '0'],
              ['updatedAt', new Date().toISOString()],
              ['updatedBy', 'System Auto-Init'],
              ['fingerprint', ''],
              ['driveFolderId', ''],
            ]
          : spec.isSettings
            ? serializeSettingsToSheetRows(DEFAULT_ORG_SETTINGS)
            : [spec.headers],
      });
      if (!spec.isMeta) {
        const sheetInfo = sheets.find((s) => s.title === spec.tab);
        if (sheetInfo) {
          tabsToFormat.push({ sheetId: sheetInfo.sheetId, colCount: spec.headers.length });
        }
      }
    }
  });

  if (headerUpdates.length > 0) {
    await fetchJson(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: headerUpdates,
      }),
    });
  }

  // Format newly initialized table headers (navy background, white bold text, frozen row 1)
  if (tabsToFormat.length > 0) {
    try {
      await fetchJson(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: tabsToFormat.flatMap(({ sheetId, colCount }) => [
            {
              repeatCell: {
                range: {
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: colCount,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.098, green: 0.224, blue: 0.42 },
                    textFormat: {
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                      bold: true,
                    },
                  },
                },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            {
              updateSheetProperties: {
                properties: {
                  sheetId,
                  gridProperties: { frozenRowCount: 1 },
                },
                fields: 'gridProperties.frozenRowCount',
              },
            },
          ]),
        }),
      });
    } catch (err) {
      console.error('[api/sheets] Non-fatal header formatting error:', err);
    }
  }

  return { sheets, createdTabs: missingTabs };
}

async function pullRemoteData(
  spreadsheetId: string,
  tabMapping: SheetTabMapping,
  fiscalYear: string,
  token: string
) {
  const ranges = [
    `${quoteSheetName(tabMapping.assetsTab)}!A1:T5000`,
    `${quoteSheetName(tabMapping.transactionsTab)}!A1:L5000`,
    `${quoteSheetName(tabMapping.auditTab)}!A1:M5000`,
    `${quoteSheetName(SYNC_META_TAB)}!A1:B10`,
    `${quoteSheetName(SETTINGS_TAB)}!A1:C500`,
  ];
  const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const data = await fetchJson<{
    valueRanges?: Array<{ values?: string[][] }>;
  }>(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const assetRows = data.valueRanges?.[0]?.values ?? [];
  const txRows = data.valueRanges?.[1]?.values ?? [];
  const auditRows = data.valueRanges?.[2]?.values ?? [];
  const metaRows = data.valueRanges?.[3]?.values ?? [];
  const settingsRows = data.valueRanges?.[4]?.values ?? [];

  const metaMap = new Map<string, string>();
  for (const row of metaRows) {
    if (row[0]) metaMap.set(row[0].trim(), (row[1] || '').trim());
  }

  const assets = parseSheetRowsToAssets(assetRows, fiscalYear);
  const transactions = parseSheetRowsToTransactions(txRows);
  const settings = parseSheetRowsToSettings(settingsRows);
  const fingerprint = computeSyncFingerprint(assets, transactions);
  const parsedRev = Number.parseInt(metaMap.get('revision') || '0', 10);

  return {
    assets,
    transactions,
    settings,
    revision: Number.isFinite(parsedRev) ? parsedRev : 0,
    updatedBy: metaMap.get('updatedBy') || '',
    updatedAt: metaMap.get('updatedAt') || '',
    fingerprint,
    driveFolderId: metaMap.get('driveFolderId') || undefined,
    rowCounts: {
      assets: assetRows.length,
      transactions: txRows.length,
      audit: auditRows.length,
      settings: settingsRows.length,
    },
  };
}

function isDataImageUrl(url: string | undefined): boolean {
  return Boolean(url && url.startsWith('data:image/'));
}

function extractDriveFileId(url: string | undefined): string | null {
  if (!url) return null;
  const thumbMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (thumbMatch?.[1]) return thumbMatch[1];
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];
  return null;
}

async function trashDriveFileServer(fileId: string, token: string): Promise<void> {
  const webhookUrl = process.env.GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', fileId }),
      });
      return;
    } catch (err) {
      console.error('[api/sheets] Non-fatal webhook delete error:', err);
      return;
    }
  }

  try {
    await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (err) {
    console.error('[api/sheets] Non-fatal Drive trash error:', err);
  }
}

async function uploadViaAppsScriptWebhook(
  webhookUrl: string,
  fileName: string,
  mimeType: string,
  base64Data: string,
  folderId: string | undefined
): Promise<{ fileId: string; photoUrl: string }> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName, mimeType, base64: base64Data, folderId }),
  });
  const text = await res.text();
  let parsed: { fileId?: string; photoUrl?: string; error?: string } = {};
  try {
    parsed = JSON.parse(text) as { fileId?: string; photoUrl?: string; error?: string };
  } catch {
    throw new Error(`Apps Script webhook returned non-JSON (${res.status})`);
  }
  if (!res.ok || parsed.error || !parsed.fileId) {
    throw new Error(parsed.error || `Apps Script webhook failed (${res.status})`);
  }
  return {
    fileId: parsed.fileId,
    photoUrl:
      parsed.photoUrl ||
      `https://drive.google.com/thumbnail?id=${encodeURIComponent(parsed.fileId)}&sz=w1000`,
  };
}

async function uploadDataUrlToDriveServer(
  dataUrl: string,
  baseName: string,
  folderId: string | undefined,
  token: string
): Promise<{ fileId: string; photoUrl: string }> {
  const [header, base64Data] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/);
  const mimeType = mimeMatch?.[1] || 'image/jpeg';
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const safeName = baseName.replace(/[^a-zA-Z0-9ก-๙._-]/g, '_').slice(0, 60) || 'asset-photo';
  const fileName = `${safeName}_${Date.now()}.${ext}`;

  // Option A: If Apps Script Drive upload webhook is configured, use it (works with personal Gmail My Drive quota!)
  const webhookUrl = process.env.GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    return uploadViaAppsScriptWebhook(webhookUrl, fileName, mimeType, base64Data || '', folderId);
  }

  // Option B: Direct Google Drive API v3 multipart upload using raw binary bytes (official spec)
  const metadata: Record<string, unknown> = { name: fileName, mimeType };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = `klang_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metaPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf-8'
  );
  const binaryImagePart = Buffer.from(base64Data || '', 'base64');
  const closingPart = Buffer.from(`\r\n--${boundary}--`, 'utf-8');
  const multipartBody = Buffer.concat([metaPart, binaryImagePart, closingPart]);

  const uploaded = await fetchJson<{ id: string }>(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&supportsAllDrives=true&fields=id`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  // Best-effort public read permission so staff browsers can render <img>
  try {
    await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(uploaded.id)}/permissions?supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      }
    );
  } catch (err) {
    console.error('[api/sheets] Non-fatal Drive permission warning:', err);
  }

  return {
    fileId: uploaded.id,
    photoUrl: `https://drive.google.com/thumbnail?id=${encodeURIComponent(uploaded.id)}&sz=w1000`,
  };
}

export async function GET(request: Request): Promise<Response> {
  try {
    const config = getServerGoogleConfig();
    if (!config) {
      return jsonResponse({ configured: false });
    }

    const url = new URL(request.url);
    const fiscalYear = url.searchParams.get('fiscalYear') || getCurrentThaiFiscalYear();
    const token = await getServiceAccountAccessToken(config);
    const info = await fetchSpreadsheetInfo(config.spreadsheetId, token);

    const visibleTabs = info.sheets.map((s) => s.title).filter((t) => t !== SYNC_META_TAB);
    const tabMapping: SheetTabMapping = {
      assetsTab:
        visibleTabs.find((t) => t.toLowerCase() === 'assets') || 'Assets',
      transactionsTab:
        visibleTabs.find((t) => t.toLowerCase() === 'transactions') || 'Transactions',
      auditTab:
        visibleTabs.find((t) => t.toLowerCase() === `annualaudit_${fiscalYear}`.toLowerCase()) ||
        `AnnualAudit_${fiscalYear}`,
    };

    const { sheets, createdTabs } = await ensureTablesAndHeaders(
      config.spreadsheetId,
      info.sheets,
      tabMapping,
      token
    );

    const remote = await pullRemoteData(config.spreadsheetId, tabMapping, fiscalYear, token);
    const resolvedFolderId = config.driveFolderId || remote.driveFolderId;

    return jsonResponse({
      configured: true,
      spreadsheetId: config.spreadsheetId,
      spreadsheetTitle: info.title,
      availableTabs: sheets.map((s) => s.title),
      tabMapping,
      createdTabs,
      assets: remote.assets,
      transactions: remote.transactions,
      settings: remote.settings,
      revision: remote.revision,
      updatedBy: remote.updatedBy,
      updatedAt: remote.updatedAt,
      fingerprint: remote.fingerprint,
      driveFolderId: resolvedFolderId,
      driveFolderUrl: resolvedFolderId
        ? `https://drive.google.com/drive/folders/${resolvedFolderId}`
        : undefined,
    });
  } catch (err) {
    console.error('[api/sheets GET] Error:', err);
    return jsonResponse(
      {
        configured: true,
        error: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Sheets ได้',
      },
      500
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const config = getServerGoogleConfig();
    if (!config) {
      return jsonResponse({ error: 'ยังไม่ได้ตั้งค่า GOOGLE_SHEET_ID / Service Account ในระบบ' }, 400);
    }

    const body = (await request.json()) as {
      action?: string;
      assets?: Asset[];
      transactions?: AssetTransaction[];
      settings?: OrganizationSettings;
      fiscalYear?: string;
      tabMapping?: SheetTabMapping;
      baseRevision?: number;
      baseFingerprint?: string;
      baseSyncedAt?: string | null;
      updatedBy?: string;
      forceOverwrite?: boolean;
      autoMerge?: boolean;
      mutatedAssetIds?: string[];
      deletedAssetIds?: string[];
    };

    const fiscalYear = body.fiscalYear || getCurrentThaiFiscalYear();
    const tabMapping: SheetTabMapping = body.tabMapping || {
      assetsTab: 'Assets',
      transactionsTab: 'Transactions',
      auditTab: `AnnualAudit_${fiscalYear}`,
    };

    const token = await getServiceAccountAccessToken(config);
    const info = await fetchSpreadsheetInfo(config.spreadsheetId, token);
    const { sheets } = await ensureTablesAndHeaders(
      config.spreadsheetId,
      info.sheets,
      tabMapping,
      token
    );

    // Handle dedicated settings save (Categories & Departments)
    if (body.action === 'saveSettings' && body.settings) {
      const remoteBefore = await pullRemoteData(config.spreadsheetId, tabMapping, fiscalYear, token);
      const settingsRows = serializeSettingsToSheetRows(body.settings);
      await fetchJson(
        `${SHEETS_API_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: [{ range: `${quoteSheetName(SETTINGS_TAB)}!A1`, values: settingsRows }],
          }),
        }
      );
      if (remoteBefore.rowCounts.settings > settingsRows.length) {
        await fetchJson(
          `${SHEETS_API_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchClear`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              ranges: [
                `${quoteSheetName(SETTINGS_TAB)}!A${settingsRows.length + 1}:C${remoteBefore.rowCounts.settings}`,
              ],
            }),
          }
        );
      }
      return jsonResponse({ ok: true, settings: body.settings });
    }

    const inputAssets = Array.isArray(body.assets) ? body.assets : [];
    const inputTransactions = Array.isArray(body.transactions) ? body.transactions : [];

    // 1. Pre-flight Overwrite Protection & Safe Auto Smart Merge
    const remote = await pullRemoteData(config.spreadsheetId, tabMapping, fiscalYear, token);
    const remoteHasData = remote.assets.length > 0 || remote.transactions.length > 0;
    const hasConflict =
      !body.forceOverwrite &&
      ((body.baseRevision === undefined && remoteHasData) ||
        (body.baseRevision !== undefined && remote.revision > body.baseRevision) ||
        (Boolean(body.baseFingerprint) && remote.fingerprint !== body.baseFingerprint));

    let workingAssets = inputAssets;
    let workingTransactions = inputTransactions;
    let autoMerged = false;
    let mergeSummary: { addedFromRemote: number; updatedFromRemote: number } | undefined;

    if (hasConflict) {
      const sameAssetCollision = hasSameAssetConflict(
        body.mutatedAssetIds ?? [],
        remote.assets,
        body.baseSyncedAt
      );

      if (body.autoMerge && !sameAssetCollision) {
        const merged = mergeAssetDatasets(
          inputAssets,
          inputTransactions,
          remote.assets,
          remote.transactions,
          { deletedAssetIds: body.deletedAssetIds }
        );
        workingAssets = merged.assets;
        workingTransactions = merged.transactions;
        autoMerged = true;
        mergeSummary = {
          addedFromRemote: merged.addedFromRemote,
          updatedFromRemote: merged.updatedFromRemote,
        };
      } else {
        return jsonResponse(
          {
            conflict: true,
            remoteRevision: remote.revision,
            localBaseRevision: body.baseRevision ?? 0,
            remoteUpdatedBy: remote.updatedBy,
            remoteUpdatedAt: remote.updatedAt,
            remoteAssetCount: remote.assets.length,
            remoteTransactionCount: remote.transactions.length,
            remoteAssets: remote.assets,
            remoteTransactions: remote.transactions,
            remoteFingerprint: remote.fingerprint,
          },
          409
        );
      }
    }

    // 2. Upload any pending Base64 photos to Google Drive
    const driveFolderId = config.driveFolderId || remote.driveFolderId;
    let uploadedPhotoCount = 0;
    let driveWarning: string | undefined;
    const photoCache = new Map<string, string>();

    const uploadPhotoIfNeeded = async (dataUrl: string, prefix: string): Promise<string> => {
      if (!isDataImageUrl(dataUrl)) return dataUrl;
      const cached = photoCache.get(dataUrl);
      if (cached) return cached;
      const res = await uploadDataUrlToDriveServer(dataUrl, prefix, driveFolderId, token);
      photoCache.set(dataUrl, res.photoUrl);
      uploadedPhotoCount += 1;
      return res.photoUrl;
    };

    const syncedAssets: Asset[] = [];
    for (const item of workingAssets) {
      if (isDataImageUrl(item.photoUrl)) {
        try {
          const url = await uploadPhotoIfNeeded(item.photoUrl, item.code || item.id);
          syncedAssets.push({ ...item, photoUrl: url });
        } catch (err) {
          console.error('[api/sheets POST] Drive upload failed:', err);
          const rawMsg = err instanceof Error ? err.message : String(err);
          if (rawMsg.toLowerCase().includes('storage quota')) {
            driveWarning =
              'อัปโหลดรูปเข้า Google Drive ไม่ได้: Service Account ไม่มีพื้นที่เก็บไฟล์ใน My Drive ส่วนตัว (ต้องใช้ Shared Drive หรือตั้งค่า GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL ผ่าน Apps Script)';
          } else {
            driveWarning = `อัปโหลดรูปขึ้น Google Drive ไม่สำเร็จ: ${rawMsg}`;
          }
          syncedAssets.push(item);
        }
      } else {
        syncedAssets.push(item);
      }
    }

    const syncedTransactions: AssetTransaction[] = [];
    for (const tx of workingTransactions) {
      if (tx.photoUrl && isDataImageUrl(tx.photoUrl)) {
        try {
          const url = await uploadPhotoIfNeeded(tx.photoUrl, `${tx.assetCode}_${tx.action}`);
          syncedTransactions.push({ ...tx, photoUrl: url });
        } catch (err) {
          console.error('[api/sheets POST] Drive tx photo upload failed:', err);
          syncedTransactions.push(tx);
        }
      } else {
        syncedTransactions.push(tx);
      }
    }

    // 3. Atomic-safe RAW write (write new rows FIRST, then clear only leftover trailing rows)
    const assetRows = serializeAssetsToSheetRows(syncedAssets);
    const txRows = serializeTransactionsToSheetRows(syncedTransactions);
    const auditRows = serializeAuditToSheetRows(
      syncedAssets,
      fiscalYear,
      body.settings?.categories || remote.settings.categories
    );
    const nextRevision = Math.max(remote.revision, body.baseRevision ?? 0) + 1;
    const now = new Date().toISOString();
    const fingerprint = computeSyncFingerprint(syncedAssets, syncedTransactions);

    const metaRows = [
      ['Key', 'Value'],
      ['revision', String(nextRevision)],
      ['updatedAt', now],
      ['updatedBy', body.updatedBy || 'เจ้าหน้าที่คลังกลาง'],
      ['fingerprint', fingerprint],
      ['driveFolderId', driveFolderId || ''],
    ];

    await fetchJson(`${SHEETS_API_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          { range: `${quoteSheetName(tabMapping.assetsTab)}!A1`, values: assetRows },
          { range: `${quoteSheetName(tabMapping.transactionsTab)}!A1`, values: txRows },
          { range: `${quoteSheetName(tabMapping.auditTab)}!A1`, values: auditRows },
          { range: `${quoteSheetName(SYNC_META_TAB)}!A1`, values: metaRows },
        ],
      }),
    });

    const trailingClearRanges: string[] = [];
    if (remote.rowCounts.assets > assetRows.length) {
      trailingClearRanges.push(
        `${quoteSheetName(tabMapping.assetsTab)}!A${assetRows.length + 1}:T${remote.rowCounts.assets}`
      );
    }
    if (remote.rowCounts.transactions > txRows.length) {
      trailingClearRanges.push(
        `${quoteSheetName(tabMapping.transactionsTab)}!A${txRows.length + 1}:L${remote.rowCounts.transactions}`
      );
    }
    if (remote.rowCounts.audit > auditRows.length) {
      trailingClearRanges.push(
        `${quoteSheetName(tabMapping.auditTab)}!A${auditRows.length + 1}:M${remote.rowCounts.audit}`
      );
    }

    if (trailingClearRanges.length > 0) {
      await fetchJson(
        `${SHEETS_API_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchClear`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ranges: trailingClearRanges }),
        }
      );
    }

    // 4. Clean up orphaned/replaced Google Drive photos (move old replaced/deleted photos to Trash)
    const activeDriveIds = new Set<string>();
    for (const a of syncedAssets) {
      const id = extractDriveFileId(a.photoUrl);
      if (id) activeDriveIds.add(id);
    }
    for (const tx of syncedTransactions) {
      const id = extractDriveFileId(tx.photoUrl);
      if (id) activeDriveIds.add(id);
    }

    const oldDriveIds = new Set<string>();
    for (const oldAsset of remote.assets) {
      const oldId = extractDriveFileId(oldAsset.photoUrl);
      if (oldId && !activeDriveIds.has(oldId)) {
        oldDriveIds.add(oldId);
      }
    }
    for (const oldId of oldDriveIds) {
      await trashDriveFileServer(oldId, token);
    }

    return jsonResponse({
      ok: true,
      autoMerged,
      mergeSummary,
      revision: nextRevision,
      updatedAt: now,
      fingerprint,
      availableTabs: sheets.map((s) => s.title),
      assets: syncedAssets,
      transactions: syncedTransactions,
      uploadedPhotoCount,
      driveFolderId,
      driveFolderUrl: driveFolderId
        ? `https://drive.google.com/drive/folders/${driveFolderId}`
        : undefined,
      driveWarning,
    });
  } catch (err) {
    console.error('[api/sheets POST] Error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลลง Google Sheets ได้' },
      500
    );
  }
}
