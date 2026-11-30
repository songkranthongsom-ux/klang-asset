import { Asset, AssetTransaction, SheetTabMapping } from '../types/asset';
import {
  computeSyncFingerprint,
  parseSheetRowsToAssets,
  parseSheetRowsToTransactions,
  serializeAssetsToSheetRows,
  serializeAuditToSheetRows,
  serializeTransactionsToSheetRows,
} from '../utils/assetLogic';
import { GoogleAuthExpiredError, clearAccessToken } from './googleAuth';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
export const SYNC_META_TAB = '_SyncMeta';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
}

export interface PullSheetsResult {
  assets: Asset[];
  transactions: AssetTransaction[];
  revision: number;
  updatedBy: string;
  updatedAt: string;
  fingerprint: string;
  driveFolderId?: string;
  remoteAssetRowCount: number;
  remoteTxRowCount: number;
  remoteAuditRowCount: number;
}

export interface PushSheetsResult {
  revision: number;
  updatedAt: string;
  fingerprint: string;
}

async function handleSheetsResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    clearAccessToken();
    throw new GoogleAuthExpiredError();
  }
  if (!res.ok) {
    let message = `Google Sheets API error (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // ignore JSON parse failure
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties.title`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleSheetsResponse<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(res);

  const sheetTitles = (data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Google Spreadsheet',
    sheetTitles,
  };
}

export async function createAssetSpreadsheet(
  title: string,
  fiscalYear: string,
  accessToken: string
): Promise<{ metadata: SpreadsheetMetadata; tabMapping: SheetTabMapping }> {
  const assetsTab = 'Assets';
  const transactionsTab = 'Transactions';
  const auditTab = `AnnualAudit_${fiscalYear}`;

  const res = await fetch(SHEETS_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: assetsTab, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: transactionsTab, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: auditTab, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: SYNC_META_TAB, hidden: true } },
      ],
    }),
  });

  const data = await handleSheetsResponse<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(res);

  const sheetTitles = (data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  return {
    metadata: {
      spreadsheetId: data.spreadsheetId,
      title: data.properties?.title || title,
      sheetTitles,
    },
    tabMapping: {
      assetsTab,
      transactionsTab,
      auditTab,
    },
  };
}

export async function ensureRequiredTabs(
  spreadsheetId: string,
  existingTabs: string[],
  desiredMapping: SheetTabMapping,
  accessToken: string
): Promise<string[]> {
  const required = [
    desiredMapping.assetsTab,
    desiredMapping.transactionsTab,
    desiredMapping.auditTab,
    SYNC_META_TAB,
  ];
  const missing = required.filter((name) => !existingTabs.includes(name));
  if (missing.length === 0) {
    return existingTabs;
  }

  const res = await fetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: missing.map((title) => ({
        addSheet: {
          properties:
            title === SYNC_META_TAB
              ? { title, hidden: true }
              : { title, gridProperties: { frozenRowCount: 1 } },
        },
      })),
    }),
  });

  await handleSheetsResponse(res);
  return [...existingTabs, ...missing];
}

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export async function pullFromGoogleSheets(
  spreadsheetId: string,
  tabMapping: SheetTabMapping,
  fiscalYear: string,
  accessToken: string,
  availableTabs?: string[]
): Promise<PullSheetsResult> {
  const hasMetaTab = !availableTabs || availableTabs.includes(SYNC_META_TAB);
  const ranges = [
    `${quoteSheetName(tabMapping.assetsTab)}!A1:T5000`,
    `${quoteSheetName(tabMapping.transactionsTab)}!A1:L5000`,
    `${quoteSheetName(tabMapping.auditTab)}!A1:M5000`,
  ];
  if (hasMetaTab) {
    ranges.push(`${quoteSheetName(SYNC_META_TAB)}!A1:B10`);
  }

  const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  let res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  // If _SyncMeta or auditTab does not exist yet on an older sheet, fall back to reading core tabs only
  if (res.status === 400 && hasMetaTab) {
    const coreRanges = [
      `${quoteSheetName(tabMapping.assetsTab)}!A1:T5000`,
      `${quoteSheetName(tabMapping.transactionsTab)}!A1:L5000`,
    ];
    const coreQuery = coreRanges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
    res = await fetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${coreQuery}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
  }

  const data = await handleSheetsResponse<{
    valueRanges?: Array<{ values?: string[][] }>;
  }>(res);

  const assetRows = data.valueRanges?.[0]?.values ?? [];
  const txRows = data.valueRanges?.[1]?.values ?? [];
  const auditRows = data.valueRanges?.[2]?.values ?? [];
  const metaRows = data.valueRanges?.[3]?.values ?? [];

  const metaMap = new Map<string, string>();
  for (const row of metaRows) {
    if (row[0]) {
      metaMap.set(row[0].trim(), (row[1] || '').trim());
    }
  }

  const assets = parseSheetRowsToAssets(assetRows, fiscalYear);
  const transactions = parseSheetRowsToTransactions(txRows);
  const computedFingerprint = computeSyncFingerprint(assets, transactions);
  const parsedRev = Number.parseInt(metaMap.get('revision') || '0', 10);

  return {
    assets,
    transactions,
    revision: Number.isFinite(parsedRev) ? parsedRev : 0,
    updatedBy: metaMap.get('updatedBy') || '',
    updatedAt: metaMap.get('updatedAt') || '',
    fingerprint: computedFingerprint,
    driveFolderId: metaMap.get('driveFolderId') || undefined,
    remoteAssetRowCount: assetRows.length,
    remoteTxRowCount: txRows.length,
    remoteAuditRowCount: auditRows.length,
  };
}

export interface PushOptions {
  nextRevision: number;
  updatedBy: string;
  driveFolderId?: string;
  previousRowCounts?: {
    assets: number;
    transactions: number;
    audit: number;
  };
}

/**
 * Safely writes to Google Sheets using RAW input (preventing formula injection)
 * and writes new rows BEFORE clearing only leftover trailing rows, so network
 * interruptions never wipe the spreadsheet blank.
 */
export async function pushToGoogleSheets(
  spreadsheetId: string,
  tabMapping: SheetTabMapping,
  assets: Asset[],
  transactions: AssetTransaction[],
  fiscalYear: string,
  accessToken: string,
  options: PushOptions
): Promise<PushSheetsResult> {
  const assetRows = serializeAssetsToSheetRows(assets);
  const txRows = serializeTransactionsToSheetRows(transactions);
  const auditRows = serializeAuditToSheetRows(assets, fiscalYear);

  const now = new Date().toISOString();
  const fingerprint = computeSyncFingerprint(assets, transactions);
  const metaRows = [
    ['Key', 'Value'],
    ['revision', String(options.nextRevision)],
    ['updatedAt', now],
    ['updatedBy', options.updatedBy || 'เจ้าหน้าที่คลังกลาง'],
    ['fingerprint', fingerprint],
    ['driveFolderId', options.driveFolderId || ''],
  ];

  // Step 1: Write new data FIRST with valueInputOption='RAW'
  const updateRes = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          {
            range: `${quoteSheetName(tabMapping.assetsTab)}!A1`,
            values: assetRows,
          },
          {
            range: `${quoteSheetName(tabMapping.transactionsTab)}!A1`,
            values: txRows,
          },
          {
            range: `${quoteSheetName(tabMapping.auditTab)}!A1`,
            values: auditRows,
          },
          {
            range: `${quoteSheetName(SYNC_META_TAB)}!A1`,
            values: metaRows,
          },
        ],
      }),
    }
  );
  await handleSheetsResponse(updateRes);

  // Step 2: Clear ONLY trailing rows left over from previous larger datasets
  const trailingClearRanges: string[] = [];
  const prevAssets = options.previousRowCounts?.assets ?? 0;
  const prevTx = options.previousRowCounts?.transactions ?? 0;
  const prevAudit = options.previousRowCounts?.audit ?? 0;

  if (prevAssets > assetRows.length) {
    trailingClearRanges.push(
      `${quoteSheetName(tabMapping.assetsTab)}!A${assetRows.length + 1}:T${prevAssets}`
    );
  }
  if (prevTx > txRows.length) {
    trailingClearRanges.push(
      `${quoteSheetName(tabMapping.transactionsTab)}!A${txRows.length + 1}:L${prevTx}`
    );
  }
  if (prevAudit > auditRows.length) {
    trailingClearRanges.push(
      `${quoteSheetName(tabMapping.auditTab)}!A${auditRows.length + 1}:M${prevAudit}`
    );
  }

  if (trailingClearRanges.length > 0) {
    const clearRes = await fetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ranges: trailingClearRanges }),
      }
    );
    await handleSheetsResponse(clearRes);
  }

  return {
    revision: options.nextRevision,
    updatedAt: now,
    fingerprint,
  };
}
