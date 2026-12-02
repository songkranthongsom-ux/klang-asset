import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_ASSETS, SEED_TRANSACTIONS, FISCAL_AUDIT_YEAR } from '../data/seedAssets';
import {
  applyAnnualAuditDecision,
  applyCheckInOutTransaction,
  computeAssetMetrics,
  computeSyncFingerprint,
  extractAssetIdFromQr,
  filterAssets,
  filterAuditAssets,
  generateAuditCsv,
  generateNextAssetCode,
  getCurrentThaiFiscalYear,
  hasSameAssetConflict,
  mergeAssetDatasets,
  normalizeCategoriesAndAssets,
  parseSheetRowsToAssets,
  parseSheetRowsToSettings,
  parseSheetRowsToTransactions,
  parseSpreadsheetId,
  serializeAssetsToSheetRows,
  serializeSettingsToSheetRows,
  serializeTransactionsToSheetRows,
  validateAssetInput,
} from './assetLogic';

test('computeAssetMetrics returns accurate status and audit percentages', () => {
  const metrics = computeAssetMetrics(SEED_ASSETS);
  assert.equal(metrics.total, 10);
  assert.equal(metrics.available, 4);
  assert.equal(metrics.checkedOut, 4);
  assert.equal(metrics.maintenance, 1);
  assert.equal(metrics.damaged, 1);
  assert.equal(metrics.auditedCount, 7);
  assert.equal(metrics.auditPendingCount, 3);
  assert.equal(metrics.auditPercent, 70);
});

test('filterAssets filters by status, category, and free-text query', () => {
  const checkedOut = filterAssets(SEED_ASSETS, { query: '', status: 'checked_out', category: 'all' });
  assert.equal(checkedOut.length, 4);

  const macbook = filterAssets(SEED_ASSETS, { query: 'macbook', status: 'all', category: 'it' });
  assert.equal(macbook.length, 1);
  assert.equal(macbook[0].code, 'AST-2026-001');

  const noMatch = filterAssets(SEED_ASSETS, { query: 'non-existent-item', status: 'all', category: 'all' });
  assert.equal(noMatch.length, 0);
});

test('validateAssetInput rejects empty required fields and duplicate asset codes', () => {
  const emptyRes = validateAssetInput(
    {
      code: '',
      name: '',
      category: 'it',
      serialNumber: '',
      location: '',
      department: '',
      holder: '',
      status: 'available',
      condition: 'excellent',
      purchaseYear: '2569',
      purchaseValue: -5,
      photoUrl: '',
      notes: '',
    },
    SEED_ASSETS
  );

  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.code);
  assert.ok(emptyRes.errors.name);
  assert.equal(emptyRes.errors.serialNumber, undefined);
  assert.ok(emptyRes.errors.location);
  assert.ok(emptyRes.errors.department);
  assert.ok(emptyRes.errors.purchaseValue);

  const dupRes = validateAssetInput(
    {
      code: 'AST-2026-001',
      name: 'รายการทดสอบ',
      category: 'it',
      serialNumber: 'SN-TEST-99',
      location: 'ห้อง 101',
      department: 'ฝ่ายไอที',
      holder: 'คลังกลาง',
      status: 'available',
      condition: 'good',
      purchaseYear: '2569',
      purchaseValue: 10000,
      photoUrl: '',
      notes: '',
    },
    SEED_ASSETS
  );

  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.code);
});

test('applyCheckInOutTransaction checks in a borrowed asset and appends a log entry', () => {
  const result = applyCheckInOutTransaction(SEED_ASSETS, SEED_TRANSACTIONS, {
    assetId: 'asset-002',
    action: 'check_in',
    actorName: 'กิตติศักดิ์ ประเสริฐ',
    department: 'ฝ่ายโสตทัศนูปกรณ์',
    location: 'คลังกลาง ชั้น 2',
    condition: 'excellent',
    note: 'คืนหลังเสร็จสิ้นการประชุม สภาพสมบูรณ์',
    fiscalYear: FISCAL_AUDIT_YEAR,
    timestamp: '2026-11-26T12:00:00.000Z',
  });

  assert.ok(result.updatedAsset);
  assert.equal(result.updatedAsset.status, 'available');
  assert.equal(result.updatedAsset.holder, 'จัดเก็บภายในหน่วยงาน');
  assert.equal(result.transactions.length, SEED_TRANSACTIONS.length + 1);
  assert.equal(result.transactions[0].action, 'check_in');
  assert.equal(result.transactions[0].assetCode, 'AST-2026-002');
});

test('applyAnnualAuditDecision marks pending asset as verified and increases audit percent', () => {
  const before = computeAssetMetrics(SEED_ASSETS);
  const { assets } = applyAnnualAuditDecision(SEED_ASSETS, SEED_TRANSACTIONS, {
    assetId: 'asset-005',
    auditStatus: 'verified',
    inspectorName: 'สุภาพร เจริญกิจ',
    note: 'พบเครื่องในตู้เก็บคลังไอที',
    fiscalYear: FISCAL_AUDIT_YEAR,
    timestamp: '2026-11-26T13:00:00.000Z',
  });

  const after = computeAssetMetrics(assets);
  assert.equal(after.auditedCount, before.auditedCount + 1);
  assert.equal(after.auditPendingCount, before.auditPendingCount - 1);
  assert.equal(after.auditPercent, 80);

  const pendingList = filterAuditAssets(assets, 'pending', '');
  assert.equal(pendingList.length, 2);
});

test('parseSpreadsheetId extracts ID from full Google Sheets URL and raw ID', () => {
  const fromUrl = parseSpreadsheetId(
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
  );
  assert.equal(fromUrl, '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');

  const fromRaw = parseSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(fromRaw, '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');

  assert.equal(parseSpreadsheetId('invalid-short'), null);
});

test('Google Sheets serialization round-trips assets cleanly and generates CSV with BOM', () => {
  const rows = serializeAssetsToSheetRows(SEED_ASSETS);
  assert.equal(rows.length, SEED_ASSETS.length + 1);

  const parsed = parseSheetRowsToAssets(rows, FISCAL_AUDIT_YEAR);
  assert.equal(parsed.length, SEED_ASSETS.length);
  assert.equal(parsed[0].code, SEED_ASSETS[0].code);
  assert.equal(parsed[0].purchaseValue, SEED_ASSETS[0].purchaseValue);
  assert.equal(parsed[6].status, 'maintenance');

  const csv = generateAuditCsv(SEED_ASSETS, FISCAL_AUDIT_YEAR);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('AST-2026-001'));
});

test('generateNextAssetCode increments highest matching asset code', () => {
  assert.equal(generateNextAssetCode(SEED_ASSETS, '2026'), 'AST-2026-011');
});

test('getCurrentThaiFiscalYear transitions to next Buddhist Era year on October 1', () => {
  assert.equal(getCurrentThaiFiscalYear(new Date('2026-09-30T12:00:00Z')), '2569');
  assert.equal(getCurrentThaiFiscalYear(new Date('2026-10-01T12:00:00Z')), '2570');
});

test('generateAuditCsv neutralizes spreadsheet formula injection', () => {
  const malicious = [
    {
      ...SEED_ASSETS[0],
      name: '=CMD("calc")',
      auditNote: '+1+1',
    },
  ];
  const csv = generateAuditCsv(malicious, FISCAL_AUDIT_YEAR);
  assert.ok(csv.includes("'=CMD"));
  assert.ok(csv.includes("'+1+1"));
});

test('transactions serialization round-trips assetId and photoUrl', () => {
  const txWithPhoto = [
    {
      ...SEED_TRANSACTIONS[0],
      photoUrl: 'https://drive.google.com/thumbnail?id=abc123&sz=w1000',
    },
  ];
  const rows = serializeTransactionsToSheetRows(txWithPhoto);
  const parsed = parseSheetRowsToTransactions(rows);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].assetId, txWithPhoto[0].assetId);
  assert.equal(parsed[0].photoUrl, txWithPhoto[0].photoUrl);
});

test('computeSyncFingerprint detects changes and mergeAssetDatasets preserves newest updates', () => {
  const fp1 = computeSyncFingerprint(SEED_ASSETS, SEED_TRANSACTIONS);
  const remoteUpdated = SEED_ASSETS.map((a) =>
    a.id === 'asset-001'
      ? { ...a, holder: 'ผู้ถือครองใหม่จากเครื่องอื่น', lastUpdated: '2026-12-01T10:00:00.000Z' }
      : a
  );
  const fp2 = computeSyncFingerprint(remoteUpdated, SEED_TRANSACTIONS);
  assert.notEqual(fp1, fp2);

  const localAdded = [
    ...SEED_ASSETS,
    {
      ...SEED_ASSETS[0],
      id: 'asset-999',
      code: 'AST-2026-999',
      name: 'รายการใหม่ในเครื่อง',
      lastUpdated: '2026-12-01T09:00:00.000Z',
    },
  ];

  const merged = mergeAssetDatasets(
    localAdded,
    SEED_TRANSACTIONS,
    remoteUpdated,
    SEED_TRANSACTIONS
  );
  assert.equal(merged.assets.length, SEED_ASSETS.length + 1);
  assert.equal(merged.updatedFromRemote, 1);
  const asset1 = merged.assets.find((a) => a.id === 'asset-001');
  assert.equal(asset1?.holder, 'ผู้ถือครองใหม่จากเครื่องอื่น');
  assert.ok(merged.assets.some((a) => a.id === 'asset-999'));
});

test('organization settings serialization round-trips custom categories, departments, and locations', () => {
  const custom = {
    categories: [{ key: 'lab', label: 'ครุภัณฑ์วิทยาศาสตร์' }],
    departments: [{ key: 'dept-fin', label: 'กลุ่มงานการเงิน' }],
    locations: [{ key: 'loc-opd', label: 'ห้องตรวจผู้ป่วยนอก ชั้น 2' }],
  };
  const rows = serializeSettingsToSheetRows(custom);
  const parsed = parseSheetRowsToSettings(rows);
  assert.equal(parsed.categories[0].label, 'ครุภัณฑ์วิทยาศาสตร์');
  assert.equal(parsed.departments[0].label, 'กลุ่มงานการเงิน');
  assert.equal(parsed.locations[0].label, 'ห้องตรวจผู้ป่วยนอก ชั้น 2');
});

test('extractAssetIdFromQr preserves leading zeros and extracts labeled IDs', () => {
  assert.equal(extractAssetIdFromQr('002300005195'), '002300005195');
  assert.equal(extractAssetIdFromQr('ID: 002300005195\nMain: Notebook'), '002300005195');
  assert.equal(extractAssetIdFromQr('https://asset.org/item?id=002300005195'), '002300005195');
});

test('Auto Smart Merge respects deletedAssetIds and detects same-asset collisions', () => {
  const merged = mergeAssetDatasets(
    SEED_ASSETS.filter((a) => a.id !== 'asset-002'),
    SEED_TRANSACTIONS,
    SEED_ASSETS,
    SEED_TRANSACTIONS,
    { deletedAssetIds: ['asset-002'] }
  );
  assert.equal(merged.assets.some((a) => a.id === 'asset-002'), false);

  const remoteEditedAsset1 = SEED_ASSETS.map((a) =>
    a.id === 'asset-001' ? { ...a, lastUpdated: '2026-12-01T10:05:00.000Z' } : a
  );
  // Editing a different asset (asset-003) -> NO collision (safe to auto-merge)
  assert.equal(
    hasSameAssetConflict(['asset-003'], remoteEditedAsset1, '2026-12-01T10:00:00.000Z'),
    false
  );
  // Editing the same asset (asset-001) after baseSyncedAt -> collision detected
  assert.equal(
    hasSameAssetConflict(['asset-001'], remoteEditedAsset1, '2026-12-01T10:00:00.000Z'),
    true
  );
});

test('filterAssets matches both category keys and Thai category labels filled directly in Sheets', () => {
  const thaiSheetAssets = [
    {
      ...SEED_ASSETS[0],
      id: 'thai-1',
      category: 'อุปกรณ์สำนักงาน',
    },
    {
      ...SEED_ASSETS[1],
      id: 'thai-2',
      category: 'OFFICE',
    },
  ];
  const matched = filterAssets(thaiSheetAssets, {
    query: '',
    status: 'all',
    category: 'office',
  });
  assert.equal(matched.length, 2);
});

test('normalizeCategoriesAndAssets migrates legacy keys (cat-..., it, office) to clean single-value labels', () => {
  const messySettings = {
    categories: [
      { key: 'IT', label: 'คอมพิวเตอร์ / ไอที' },
      { key: 'OFFICE', label: 'อุปกรณ์สำนักงาน' },
      { key: 'cat-1796181890061', label: 'Notebook' },
      { key: 'cat-1796181991673', label: 'IT' },
    ],
    departments: [{ key: 'dept-1', label: 'หน่วยงานพัฒนาระบบการเงินผู้ป่วย' }],
    locations: [{ key: 'loc-1', label: 'S17FINSD' }],
  };
  const messyAssets = [
    { ...SEED_ASSETS[0], id: 'a1', category: 'cat-1796181890061' },
    { ...SEED_ASSETS[1], id: 'a2', category: 'it' },
    { ...SEED_ASSETS[2], id: 'a3', category: 'office' },
    { ...SEED_ASSETS[3], id: 'a4', category: 'cat-1796181991673' },
  ];

  const normalized = normalizeCategoriesAndAssets(messyAssets, messySettings);
  assert.equal(normalized.updatedAssetCount, 4);
  assert.equal(normalized.assets[0].category, 'Notebook');
  assert.equal(normalized.assets[1].category, 'คอมพิวเตอร์ / ไอที');
  assert.equal(normalized.assets[2].category, 'อุปกรณ์สำนักงาน');
  assert.equal(normalized.assets[3].category, 'IT');
  assert.ok(normalized.settings.categories.every((c) => c.key === c.label));
});
