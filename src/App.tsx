import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AppView,
  Asset,
  AssetFormInput,
  AssetTransaction,
  AuditStatus,
  ConfirmDialogState,
  SheetTabMapping,
  SpreadsheetConnection,
  SyncConflictInfo,
} from './types/asset';
import { SEED_ASSETS, SEED_TRANSACTIONS } from './data/seedAssets';
import {
  CheckInOutPayload,
  applyAnnualAuditDecision,
  applyCheckInOutTransaction,
  getCurrentThaiFiscalYear,
  mergeAssetDatasets,
} from './utils/assetLogic';
import {
  GoogleAuthExpiredError,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './services/googleAuth';
import {
  createAssetSpreadsheet,
  ensureRequiredTabs,
  getSpreadsheetMetadata,
  pullFromGoogleSheets,
  pushToGoogleSheets,
  SYNC_META_TAB,
} from './services/googleSheets';
import {
  ensureDrivePhotoFolder,
  isDataImageUrl,
  uploadPhotoToDrive,
} from './services/googleDrive';
import {
  fetchServerSheetsState,
  pushToServerSheets,
} from './services/serverSync';
import { Navbar } from './components/Navbar';
import { DashboardSection } from './components/DashboardSection';
import { AssetRegistrySection } from './components/AssetRegistrySection';
import { QrScannerSection } from './components/QrScannerSection';
import { AnnualAuditSection } from './components/AnnualAuditSection';
import { GoogleSheetsSection } from './components/GoogleSheetsSection';
import { AssetFormModal } from './components/AssetFormModal';
import { AssetDetailDrawer } from './components/AssetDetailDrawer';
import { QrLabelModal } from './components/QrLabelModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SyncConflictModal } from './components/SyncConflictModal';

const STORAGE_ASSETS_KEY = 'klang_asset_items_v1';
const STORAGE_TX_KEY = 'klang_asset_tx_v1';
const STORAGE_SHEET_CONN_KEY = 'klang_sheet_connection_v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const fiscalYear = getCurrentThaiFiscalYear();
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [assets, setAssets] = useState<Asset[]>(() =>
    loadStoredJson<Asset[]>(STORAGE_ASSETS_KEY, SEED_ASSETS)
  );
  const [transactions, setTransactions] = useState<AssetTransaction[]>(() =>
    loadStoredJson<AssetTransaction[]>(STORAGE_TX_KEY, SEED_TRANSACTIONS)
  );

  // Google Auth & Sheets/Drive state (token is NEVER stored in storage; strictly in memory)
  const [serverAutoMode, setServerAutoMode] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [connection, setConnection] = useState<SpreadsheetConnection | null>(() =>
    loadStoredJson<SpreadsheetConnection | null>(STORAGE_SHEET_CONN_KEY, null)
  );
  const [syncConflict, setSyncConflict] = useState<SyncConflictInfo | null>(null);
  const pendingRowCountsRef = useRef<{ assets: number; transactions: number; audit: number }>({
    assets: 0,
    transactions: 0,
    audit: 0,
  });
  const connectionRef = useRef<SpreadsheetConnection | null>(connection);
  const isSyncingRef = useRef(false);
  const lastFocusRefreshRef = useRef(0);

  useEffect(() => {
    connectionRef.current = connection;
  }, [connection]);

  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  // Modals / Drawers
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [scannerTargetId, setScannerTargetId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const quotaWarnedRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ASSETS_KEY, JSON.stringify(assets));
    } catch {
      if (!quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        setToastMessage(
          'พื้นที่เก็บข้อมูลในเบราว์เซอร์ใกล้เต็ม กรุณาซิงค์ขึ้น Google Sheets เพื่อย้ายรูปภาพไปเก็บใน Google Drive'
        );
      }
    }
  }, [assets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(transactions));
    } catch {
      if (!quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        setToastMessage(
          'พื้นที่เก็บข้อมูลในเบราว์เซอร์ใกล้เต็ม กรุณาซิงค์ขึ้น Google Sheets เพื่อย้ายรูปภาพไปเก็บใน Google Drive'
        );
      }
    }
  }, [transactions]);

  useEffect(() => {
    try {
      if (connection) {
        window.localStorage.setItem(STORAGE_SHEET_CONN_KEY, JSON.stringify(connection));
      } else {
        window.localStorage.removeItem(STORAGE_SHEET_CONN_KEY);
      }
    } catch {
      // ignore
    }
  }, [connection]);

  useEffect(() => {
    const unsub = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setHasAccessToken(true);
      },
      () => {
        setHasAccessToken(false);
      }
    );
    return () => unsub();
  }, []);

  // Auto-connect to Vercel Service Account API (/api/sheets) if env vars are configured
  useEffect(() => {
    let cancelled = false;
    const initServerConnection = async () => {
      try {
        const res = await fetchServerSheetsState(fiscalYear);
        if (cancelled || !res.configured || !res.spreadsheetId || !res.tabMapping) return;

        setServerAutoMode(true);
        setAssets(res.assets ?? []);
        setTransactions(res.transactions ?? []);
        setConnection({
          spreadsheetId: res.spreadsheetId,
          spreadsheetTitle: res.spreadsheetTitle || 'Google Spreadsheet',
          availableTabs: res.availableTabs ?? [],
          tabMapping: res.tabMapping,
          lastSyncedAt: new Date().toISOString(),
          lastSyncedRevision: res.revision ?? 0,
          lastSyncedFingerprint: res.fingerprint,
          driveFolderId: res.driveFolderId,
          driveFolderUrl: res.driveFolderUrl,
        });

        const createdNote =
          res.createdTabs && res.createdTabs.length > 0
            ? ` (สร้างตารางใหม่: ${res.createdTabs.filter((t) => t !== SYNC_META_TAB).join(', ')})`
            : '';
        setSyncStatusMessage(
          `เชื่อมต่ออัตโนมัติกับ "${res.spreadsheetTitle}" สำเร็จ (${(res.assets ?? []).length} ครุภัณฑ์ · Rev #${res.revision ?? 0})${createdNote}`
        );
        if (createdNote) {
          showToast(`สร้างตารางบน Google Sheets อัตโนมัติเรียบร้อยแล้ว${createdNote}`);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(
            err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Sheets อัตโนมัติได้'
          );
        }
      }
    };

    void initServerConnection();
    return () => {
      cancelled = true;
    };
  }, [fiscalYear]);

  // Auto-refresh from Google Sheets when returning to this browser tab (e.g. PC after editing on phone)
  useEffect(() => {
    if (!serverAutoMode) return;

    const handleVisibilityOrFocus = async () => {
      if (document.visibilityState === 'hidden') return;
      if (isSyncingRef.current || isFormOpen || syncConflict) return;
      const nowMs = Date.now();
      if (nowMs - lastFocusRefreshRef.current < 8000) return;
      lastFocusRefreshRef.current = nowMs;

      try {
        const res = await fetchServerSheetsState(fiscalYear);
        if (!res.configured || !res.spreadsheetId || !res.tabMapping) return;
        const current = connectionRef.current;
        const changed =
          !current ||
          res.revision !== current.lastSyncedRevision ||
          res.fingerprint !== current.lastSyncedFingerprint;
        if (changed) {
          setAssets(res.assets ?? []);
          setTransactions(res.transactions ?? []);
          setConnection((prev) =>
            prev
              ? {
                  ...prev,
                  spreadsheetTitle: res.spreadsheetTitle || prev.spreadsheetTitle,
                  availableTabs: res.availableTabs ?? prev.availableTabs,
                  tabMapping: res.tabMapping ?? prev.tabMapping,
                  lastSyncedAt: new Date().toISOString(),
                  lastSyncedRevision: res.revision ?? 0,
                  lastSyncedFingerprint: res.fingerprint,
                  driveFolderId: res.driveFolderId || prev.driveFolderId,
                  driveFolderUrl: res.driveFolderUrl || prev.driveFolderUrl,
                }
              : prev
          );
          showToast(`อัปเดตข้อมูลล่าสุดจาก Google Sheets แล้ว (${(res.assets ?? []).length} รายการ)`);
        }
      } catch {
        // silent background refresh failure
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [serverAutoMode, fiscalYear, isFormOpen, syncConflict]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => setToastMessage(msg);

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) || null;

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApiError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof GoogleAuthExpiredError) {
      setHasAccessToken(false);
      setSyncError(err.message);
      showToast(err.message);
      return;
    }
    setSyncError(err instanceof Error ? err.message : fallbackMessage);
  };

  /**
   * Uploads any local Base64 Data URL photos in assets/transactions to Google Drive
   * (`KlangAsset_Photos` folder) and replaces them with lightweight Drive URLs.
   */
  const uploadPendingPhotosToDrive = async (
    targetAssets: Asset[],
    targetTransactions: AssetTransaction[],
    token: string,
    existingFolderId?: string
  ): Promise<{
    assets: Asset[];
    transactions: AssetTransaction[];
    folderId?: string;
    folderUrl?: string;
    uploadedCount: number;
  }> => {
    const hasPendingAssetPhotos = targetAssets.some((a) => isDataImageUrl(a.photoUrl));
    const hasPendingTxPhotos = targetTransactions.some((t) => isDataImageUrl(t.photoUrl));

    if (!hasPendingAssetPhotos && !hasPendingTxPhotos) {
      return {
        assets: targetAssets,
        transactions: targetTransactions,
        folderId: existingFolderId,
        folderUrl: existingFolderId
          ? `https://drive.google.com/drive/folders/${existingFolderId}`
          : undefined,
        uploadedCount: 0,
      };
    }

    const folder = await ensureDrivePhotoFolder(token, existingFolderId);
    const uploadedCache = new Map<string, string>();
    let uploadedCount = 0;

    const uploadIfNeeded = async (dataUrl: string, namePrefix: string): Promise<string> => {
      if (!isDataImageUrl(dataUrl)) return dataUrl;
      const cached = uploadedCache.get(dataUrl);
      if (cached) return cached;

      const uploaded = await uploadPhotoToDrive(dataUrl, namePrefix, folder.folderId, token);
      uploadedCache.set(dataUrl, uploaded.photoUrl);
      uploadedCount += 1;
      return uploaded.photoUrl;
    };

    const nextAssets: Asset[] = [];
    for (const item of targetAssets) {
      if (isDataImageUrl(item.photoUrl)) {
        const driveUrl = await uploadIfNeeded(item.photoUrl, item.code || item.id);
        nextAssets.push({ ...item, photoUrl: driveUrl });
      } else {
        nextAssets.push(item);
      }
    }

    const nextTransactions: AssetTransaction[] = [];
    for (const tx of targetTransactions) {
      if (tx.photoUrl && isDataImageUrl(tx.photoUrl)) {
        const driveUrl = await uploadIfNeeded(tx.photoUrl, `${tx.assetCode}_${tx.action}`);
        nextTransactions.push({ ...tx, photoUrl: driveUrl });
      } else {
        nextTransactions.push(tx);
      }
    }

    return {
      assets: nextAssets,
      transactions: nextTransactions,
      folderId: folder.folderId,
      folderUrl: folder.folderUrl,
      uploadedCount,
    };
  };

  // --- Google Auth Handlers ---
  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setHasAccessToken(Boolean(result.accessToken));
      showToast(`ลงชื่อเข้าใช้ Google สำเร็จ (${result.user.email})`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลงชื่อเข้าใช้ Google ได้ กรุณาอนุญาตป๊อปอัปและลองใหม่อีกครั้ง';
      setAuthError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setUser(null);
    setHasAccessToken(false);
    showToast('ออกจากระบบ Google เรียบร้อยแล้ว');
  };

  // --- Clear Demo Data (Production Reset) ---
  const handleClearDemoDataRequest = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'ยืนยันการล้างข้อมูลตัวอย่างในเครื่อง',
      description:
        'ระบบจะล้างรายการครุภัณฑ์และประวัติตัวอย่างทั้งหมดในเบราว์เซอร์นี้ เพื่อให้คุณเริ่มลงทะเบียนครุภัณฑ์จริงหรือดึงข้อมูลจาก Google Sheets ได้สะอาด (ไม่กระทบข้อมูลบน Google Sheets)',
      details: [
        `ข้อมูลที่จะถูกล้างในเครื่อง: ${assets.length} ครุภัณฑ์ · ${transactions.length} ประวัติ`,
      ],
      confirmLabel: 'ยืนยันล้างข้อมูลในเครื่อง',
      variant: 'danger',
      onConfirm: () => {
        setAssets([]);
        setTransactions([]);
        setSelectedAssetId(null);
        showToast('ล้างข้อมูลตัวอย่างในเครื่องเรียบร้อยแล้ว พร้อมใช้งานจริง');
      },
    });
  };

  // --- Google Sheets + Drive Operations (ALL writes guarded by ConfirmDialog + Overwrite Protection) ---
  const handleCreateNewSheetRequest = (title: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'ยืนยันการสร้างสเปรดชีตใหม่บน Google Sheets',
      description:
        'ระบบจะสร้างไฟล์ Google Sheets ใหม่ในบัญชี Google ของคุณ พร้อมโฟลเดอร์เก็บรูปภาพ KlangAsset_Photos บน Google Drive และเปิดใช้งานระบบป้องกันการเขียนทับอัตโนมัติ',
      details: [
        `ชื่อไฟล์: ${title}`,
        `แท็บที่จะสร้าง: Assets, Transactions, AnnualAudit_${fiscalYear}, ${SYNC_META_TAB} (ซ่อน)`,
        `โฟลเดอร์รูปภาพบน Drive: KlangAsset_Photos`,
        `จำนวนข้อมูลตั้งต้น: ${assets.length} ครุภัณฑ์ · ${transactions.length} ประวัติ`,
      ],
      confirmLabel: 'ยืนยันสร้างและเขียนข้อมูล',
      variant: 'navy',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setHasAccessToken(false);
          setSyncError('กรุณาลงชื่อเข้าใช้ Google ใหม่อีกครั้งเพื่อรับสิทธิ์เข้าถึง');
          return;
        }
        setIsSyncing(true);
        setSyncError(null);
        setSyncStatusMessage(null);
        try {
          const driveFolder = await ensureDrivePhotoFolder(token, connection?.driveFolderId);
          const photoSync = await uploadPendingPhotosToDrive(
            assets,
            transactions,
            token,
            driveFolder.folderId
          );

          const { metadata, tabMapping } = await createAssetSpreadsheet(title, fiscalYear, token);
          const pushResult = await pushToGoogleSheets(
            metadata.spreadsheetId,
            tabMapping,
            photoSync.assets,
            photoSync.transactions,
            fiscalYear,
            token,
            {
              nextRevision: 1,
              updatedBy: user?.displayName || user?.email || 'ผู้ดูแลระบบคลัง',
              driveFolderId: driveFolder.folderId,
            }
          );

          if (photoSync.uploadedCount > 0) {
            setAssets(photoSync.assets);
            setTransactions(photoSync.transactions);
          }

          setConnection({
            spreadsheetId: metadata.spreadsheetId,
            spreadsheetTitle: metadata.title,
            availableTabs: metadata.sheetTitles,
            tabMapping,
            lastSyncedAt: pushResult.updatedAt,
            lastSyncedRevision: pushResult.revision,
            lastSyncedFingerprint: pushResult.fingerprint,
            driveFolderId: driveFolder.folderId,
            driveFolderUrl: driveFolder.folderUrl,
          });
          setSyncStatusMessage(
            `สร้างและซิงค์ไฟล์ "${metadata.title}" สำเร็จ (Rev #${pushResult.revision}${
              photoSync.uploadedCount > 0 ? ` · อัปโหลดรูปขึ้น Drive ${photoSync.uploadedCount} รูป` : ''
            })`
          );
        } catch (err) {
          handleApiError(err, 'เกิดข้อผิดพลาดในการสร้างสเปรดชีต');
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const handleConnectExistingSheet = async (spreadsheetId: string) => {
    const token = await getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setSyncError('กรุณาลงชื่อเข้าใช้ Google ก่อนเชื่อมต่อสเปรดชีต');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    setSyncStatusMessage(null);
    try {
      const metadata = await getSpreadsheetMetadata(spreadsheetId, token);
      const visibleTabs = metadata.sheetTitles.filter((t) => t !== SYNC_META_TAB);
      const defaultAssetsTab =
        visibleTabs.find((t) => t.toLowerCase() === 'assets') || visibleTabs[0] || 'Assets';
      const defaultTxTab =
        visibleTabs.find((t) => t.toLowerCase() === 'transactions') || 'Transactions';
      const defaultAuditTab =
        visibleTabs.find((t) => t.toLowerCase().includes('audit')) || `AnnualAudit_${fiscalYear}`;

      setConnection({
        spreadsheetId: metadata.spreadsheetId,
        spreadsheetTitle: metadata.title,
        availableTabs: metadata.sheetTitles,
        tabMapping: {
          assetsTab: defaultAssetsTab,
          transactionsTab: defaultTxTab,
          auditTab: defaultAuditTab,
        },
        lastSyncedAt: null,
        lastSyncedRevision: undefined,
        lastSyncedFingerprint: undefined,
      });
      setSyncStatusMessage(
        `เชื่อมต่อไฟล์ "${metadata.title}" สำเร็จ พบ ${visibleTabs.length} แท็บ แนะนำให้กด "ดึงข้อมูลล่าสุดจาก Sheets" ก่อนเริ่มแก้ไข`
      );
    } catch (err) {
      handleApiError(
        err,
        'ไม่สามารถอ่านข้อมูลไฟล์ Google Sheets นี้ได้ กรุณาตรวจสอบสิทธิ์การเข้าถึงและ ID'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromSheet = async () => {
    if (!connection) return;
    if (serverAutoMode) {
      setIsSyncing(true);
      setSyncError(null);
      setSyncStatusMessage(null);
      try {
        const res = await fetchServerSheetsState(fiscalYear);
        if (res.configured && res.spreadsheetId && res.tabMapping) {
          setAssets(res.assets ?? []);
          setTransactions(res.transactions ?? []);
          setConnection((prev) =>
            prev
              ? {
                  ...prev,
                  spreadsheetTitle: res.spreadsheetTitle || prev.spreadsheetTitle,
                  availableTabs: res.availableTabs ?? prev.availableTabs,
                  lastSyncedAt: new Date().toISOString(),
                  lastSyncedRevision: res.revision ?? 0,
                  lastSyncedFingerprint: res.fingerprint,
                  driveFolderId: res.driveFolderId || prev.driveFolderId,
                  driveFolderUrl: res.driveFolderUrl || prev.driveFolderUrl,
                }
              : prev
          );
          setSyncStatusMessage(
            `ดึงข้อมูลล่าสุดจาก Google Sheets สำเร็จ (${(res.assets ?? []).length} ครุภัณฑ์ · Rev #${res.revision ?? 0})`
          );
          showToast(`ดึงข้อมูลล่าสุดจาก Google Sheets เรียบร้อยแล้ว (${(res.assets ?? []).length} รายการ)`);
        }
      } catch (err) {
        handleApiError(err, 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้');
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    const token = await getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setSyncError('กรุณาลงชื่อเข้าใช้ Google ใหม่อีกครั้ง');
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    setSyncStatusMessage(null);
    try {
      const pulled = await pullFromGoogleSheets(
        connection.spreadsheetId,
        connection.tabMapping,
        fiscalYear,
        token,
        connection.availableTabs
      );

      setAssets(pulled.assets);
      setTransactions(pulled.transactions);
      setConnection((prev) =>
        prev
          ? {
              ...prev,
              lastSyncedAt: new Date().toISOString(),
              lastSyncedRevision: pulled.revision,
              lastSyncedFingerprint: pulled.fingerprint,
              driveFolderId: pulled.driveFolderId || prev.driveFolderId,
              driveFolderUrl: pulled.driveFolderId
                ? `https://drive.google.com/drive/folders/${pulled.driveFolderId}`
                : prev.driveFolderUrl,
            }
          : prev
      );
      setSyncStatusMessage(
        `ดึงข้อมูลจาก Google Sheets สำเร็จ (${pulled.assets.length} ครุภัณฑ์ · ${pulled.transactions.length} ประวัติ · Rev #${pulled.revision})`
      );
      showToast(`ดึงข้อมูลล่าสุดจาก Google Sheets เรียบร้อยแล้ว (${pulled.assets.length} รายการ)`);
    } catch (err) {
      handleApiError(err, 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้');
    } finally {
      setIsSyncing(false);
    }
  };

  const executePush = async (
    targetAssets: Asset[],
    targetTransactions: AssetTransaction[],
    nextRevision: number,
    previousRowCounts: { assets: number; transactions: number; audit: number },
    remoteDriveFolderId?: string
  ) => {
    if (!connection) return;
    const token = await getAccessToken();
    if (!token) {
      setHasAccessToken(false);
      setSyncError('กรุณาลงชื่อเข้าใช้ Google ใหม่อีกครั้ง');
      return;
    }

    setIsSyncing(true);
    setSyncError(null);
    setSyncStatusMessage(null);
    try {
      const updatedTabs = await ensureRequiredTabs(
        connection.spreadsheetId,
        connection.availableTabs,
        connection.tabMapping,
        token
      );

      const photoSync = await uploadPendingPhotosToDrive(
        targetAssets,
        targetTransactions,
        token,
        remoteDriveFolderId || connection.driveFolderId
      );

      const pushResult = await pushToGoogleSheets(
        connection.spreadsheetId,
        connection.tabMapping,
        photoSync.assets,
        photoSync.transactions,
        fiscalYear,
        token,
        {
          nextRevision,
          updatedBy: user?.displayName || user?.email || 'ผู้ดูแลระบบคลัง',
          driveFolderId: photoSync.folderId,
          previousRowCounts,
        }
      );

      setAssets(photoSync.assets);
      setTransactions(photoSync.transactions);
      setConnection((prev) =>
        prev
          ? {
              ...prev,
              availableTabs: updatedTabs,
              lastSyncedAt: pushResult.updatedAt,
              lastSyncedRevision: pushResult.revision,
              lastSyncedFingerprint: pushResult.fingerprint,
              driveFolderId: photoSync.folderId || prev.driveFolderId,
              driveFolderUrl: photoSync.folderUrl || prev.driveFolderUrl,
            }
          : prev
      );
      const photoNote =
        photoSync.uploadedCount > 0
          ? ` · อัปโหลดรูปขึ้น Drive ${photoSync.uploadedCount} รูป`
          : '';
      setSyncStatusMessage(
        `อัปเดตข้อมูลลง "${connection.spreadsheetTitle}" สำเร็จ (${photoSync.assets.length} ครุภัณฑ์ · Rev #${pushResult.revision}${photoNote})`
      );
      showToast(`ซิงค์ข้อมูลขึ้น Google Sheets สำเร็จ (Rev #${pushResult.revision}${photoNote})`);
    } catch (err) {
      handleApiError(err, 'ไม่สามารถเขียนข้อมูลลง Google Sheets ได้');
    } finally {
      setIsSyncing(false);
    }
  };

  const executeServerPush = async (
    targetAssets: Asset[],
    targetTransactions: AssetTransaction[],
    options?: { baseRevision?: number; baseFingerprint?: string; forceOverwrite?: boolean }
  ) => {
    const activeConn = connectionRef.current;
    if (!activeConn) return;
    setIsSyncing(true);
    isSyncingRef.current = true;
    setSyncError(null);
    setSyncStatusMessage(null);
    try {
      const result = await pushToServerSheets({
        assets: targetAssets,
        transactions: targetTransactions,
        fiscalYear,
        tabMapping: activeConn.tabMapping,
        baseRevision: options?.baseRevision ?? activeConn.lastSyncedRevision,
        baseFingerprint: options?.baseFingerprint ?? activeConn.lastSyncedFingerprint,
        updatedBy: user?.displayName || user?.email || 'เจ้าหน้าที่คลังกลาง',
        forceOverwrite: options?.forceOverwrite,
      });

      if (result.conflict) {
        setSyncConflict(result.info);
        return;
      }

      setAssets(result.assets);
      setTransactions(result.transactions);
      const nextConn: SpreadsheetConnection = {
        ...activeConn,
        availableTabs: result.availableTabs,
        lastSyncedAt: result.updatedAt,
        lastSyncedRevision: result.revision,
        lastSyncedFingerprint: result.fingerprint,
        driveFolderId: result.driveFolderId || activeConn.driveFolderId,
        driveFolderUrl: result.driveFolderUrl || activeConn.driveFolderUrl,
      };
      connectionRef.current = nextConn;
      setConnection(nextConn);
      const photoNote =
        result.uploadedPhotoCount > 0
          ? ` · อัปโหลดรูปขึ้น Drive ${result.uploadedPhotoCount} รูป`
          : '';
      setSyncStatusMessage(
        `อัปเดตข้อมูลลง "${activeConn.spreadsheetTitle}" สำเร็จ (${result.assets.length} ครุภัณฑ์ · Rev #${result.revision}${photoNote})`
      );
      if (result.driveWarning) {
        setSyncError(result.driveWarning);
      }
      showToast(`ซิงค์ขึ้น Google Sheets สำเร็จ (Rev #${result.revision}${photoNote})`);
    } catch (err) {
      handleApiError(err, 'ไม่สามารถเขียนข้อมูลลง Google Sheets ได้');
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  };

  const handlePushToSheetRequest = (
    targetAssets: Asset[] = assets,
    targetTransactions: AssetTransaction[] = transactions
  ) => {
    if (!connection) {
      handleNavigate('sheets');
      return;
    }

    const pendingPhotoCount =
      targetAssets.filter((a) => isDataImageUrl(a.photoUrl)).length +
      targetTransactions.filter((t) => isDataImageUrl(t.photoUrl)).length;

    setConfirmDialog({
      isOpen: true,
      title: 'ยืนยันการซิงค์ข้อมูลขึ้น Google Sheets',
      description:
        'ระบบจะตรวจสอบเวอร์ชันล่าสุดบน Google Sheets ก่อนเขียนทุกครั้งเพื่อป้องกันการเขียนทับข้อมูลของผู้อื่น และอัปโหลดรูปภาพใหม่ขึ้น Google Drive อัตโนมัติ',
      details: [
        `สเปรดชีต: ${connection.spreadsheetTitle}`,
        `แท็บเป้าหมาย: ${connection.tabMapping.assetsTab}, ${connection.tabMapping.transactionsTab}, ${connection.tabMapping.auditTab}`,
        `ข้อมูลที่จะซิงค์: ${targetAssets.length} ครุภัณฑ์ · ${targetTransactions.length} ประวัติ`,
        pendingPhotoCount > 0
          ? `รูปภาพรออัปโหลดขึ้น Google Drive: ${pendingPhotoCount} รูป`
          : 'รูปภาพทั้งหมดพร้อมใช้งานแล้ว',
      ],
      confirmLabel: 'ตรวจสอบและซิงค์ข้อมูล',
      variant: 'navy',
      onConfirm: async () => {
        if (serverAutoMode) {
          await executeServerPush(targetAssets, targetTransactions);
          return;
        }

        const token = await getAccessToken();
        if (!token) {
          setHasAccessToken(false);
          setSyncError('กรุณาลงชื่อเข้าใช้ Google ใหม่อีกครั้ง');
          return;
        }
        setIsSyncing(true);
        setSyncError(null);
        setSyncStatusMessage(null);
        try {
          // Pre-flight Overwrite Protection check
          const remote = await pullFromGoogleSheets(
            connection.spreadsheetId,
            connection.tabMapping,
            fiscalYear,
            token,
            connection.availableTabs
          );

          const rowCounts = {
            assets: remote.remoteAssetRowCount,
            transactions: remote.remoteTxRowCount,
            audit: remote.remoteAuditRowCount,
          };
          pendingRowCountsRef.current = rowCounts;

          const baseRev = connection.lastSyncedRevision;
          const baseFp = connection.lastSyncedFingerprint;
          const remoteHasData = remote.assets.length > 0 || remote.transactions.length > 0;
          const hasConflict =
            (baseRev === undefined && remoteHasData) ||
            (baseRev !== undefined && remote.revision > baseRev) ||
            (baseFp !== undefined && remote.fingerprint !== baseFp);

          if (hasConflict) {
            setIsSyncing(false);
            setSyncConflict({
              remoteRevision: remote.revision,
              localBaseRevision: baseRev ?? 0,
              remoteUpdatedBy: remote.updatedBy,
              remoteUpdatedAt: remote.updatedAt,
              remoteAssetCount: remote.assets.length,
              remoteTransactionCount: remote.transactions.length,
              localAssetCount: targetAssets.length,
              localTransactionCount: targetTransactions.length,
              remoteAssets: remote.assets,
              remoteTransactions: remote.transactions,
              remoteFingerprint: remote.fingerprint,
            });
            return;
          }

          await executePush(
            targetAssets,
            targetTransactions,
            Math.max(remote.revision, baseRev ?? 0) + 1,
            rowCounts,
            remote.driveFolderId
          );
        } catch (err) {
          handleApiError(err, 'ไม่สามารถตรวจสอบข้อมูลบน Google Sheets ได้');
          setIsSyncing(false);
        }
      },
    });
  };

  const handleResolveConflictSmartMerge = async () => {
    if (!syncConflict) return;
    const merged = mergeAssetDatasets(
      assets,
      transactions,
      syncConflict.remoteAssets,
      syncConflict.remoteTransactions
    );
    if (serverAutoMode) {
      await executeServerPush(merged.assets, merged.transactions, {
        baseRevision: syncConflict.remoteRevision,
        baseFingerprint: syncConflict.remoteFingerprint,
        forceOverwrite: true,
      });
    } else {
      await executePush(
        merged.assets,
        merged.transactions,
        Math.max(syncConflict.remoteRevision, syncConflict.localBaseRevision) + 1,
        pendingRowCountsRef.current
      );
    }
    showToast(
      `ผสานข้อมูลสำเร็จ (เพิ่มจากชีต ${merged.addedFromRemote}, อัปเดตจากชีต ${merged.updatedFromRemote} รายการ)`
    );
  };

  const handleResolveConflictPullRemote = async () => {
    if (!syncConflict) return;
    setAssets(syncConflict.remoteAssets);
    setTransactions(syncConflict.remoteTransactions);
    setConnection((prev) =>
      prev
        ? {
            ...prev,
            lastSyncedAt: new Date().toISOString(),
            lastSyncedRevision: syncConflict.remoteRevision,
            lastSyncedFingerprint: syncConflict.remoteFingerprint,
          }
        : prev
    );
    setSyncStatusMessage(
      `ดึงข้อมูลล่าสุดจาก Google Sheets เรียบร้อยแล้ว (${syncConflict.remoteAssetCount} ครุภัณฑ์ · Rev #${syncConflict.remoteRevision})`
    );
    showToast('ดึงข้อมูลชุดล่าสุดจาก Google Sheets ลงเครื่องแล้ว');
  };

  const handleResolveConflictForceOverwrite = async () => {
    if (!syncConflict) return;
    if (serverAutoMode) {
      await executeServerPush(assets, transactions, {
        baseRevision: syncConflict.remoteRevision,
        baseFingerprint: syncConflict.remoteFingerprint,
        forceOverwrite: true,
      });
      return;
    }
    await executePush(
      assets,
      transactions,
      Math.max(syncConflict.remoteRevision, syncConflict.localBaseRevision) + 1,
      pendingRowCountsRef.current
    );
  };

  // --- Local State Mutations (Create / Edit / Delete / Check-in-out / Audit + Auto-Sync) ---
  const handleSaveAsset = (input: AssetFormInput, editingId?: string) => {
    const now = new Date().toISOString();

    if (editingId) {
      const updatedAssets = assets.map((item) =>
        item.id === editingId
          ? {
              ...item,
              ...input,
              lastUpdated: now,
            }
          : item
      );
      const newTx: AssetTransaction = {
        id: `tx-${Date.now()}`,
        assetId: editingId,
        assetCode: input.code,
        assetName: input.name,
        action: 'update',
        actorName: user?.displayName || 'ผู้ดูแลระบบคลัง',
        department: input.department,
        location: input.location,
        condition: input.condition,
        note: 'แก้ไขรายละเอียดหรือภาพถ่ายสภาพอุปกรณ์',
        timestamp: now,
      };
      const updatedTransactions = [newTx, ...transactions];
      setAssets(updatedAssets);
      setTransactions(updatedTransactions);
      showToast(
        serverAutoMode
          ? `บันทึก ${input.code} แล้ว กำลังซิงค์ขึ้น Google Sheets...`
          : `บันทึกการแก้ไข ${input.code} เรียบร้อยแล้ว`
      );
      if (serverAutoMode) {
        void executeServerPush(updatedAssets, updatedTransactions);
      }
    } else {
      const newId = `asset-${Date.now()}`;
      const newAsset: Asset = {
        id: newId,
        ...input,
        lastUpdated: now,
        auditYear: fiscalYear,
        auditStatus: 'pending',
        auditDate: '',
        auditBy: '',
        auditNote: '',
      };
      const newTx: AssetTransaction = {
        id: `tx-${Date.now()}`,
        assetId: newId,
        assetCode: input.code,
        assetName: input.name,
        action: 'register',
        actorName: user?.displayName || 'ผู้ดูแลระบบคลัง',
        department: input.department,
        location: input.location,
        condition: input.condition,
        note: 'ลงทะเบียนครุภัณฑ์ใหม่เข้าคลังกลาง',
        timestamp: now,
      };
      const updatedAssets = [newAsset, ...assets];
      const updatedTransactions = [newTx, ...transactions];
      setAssets(updatedAssets);
      setTransactions(updatedTransactions);
      showToast(
        serverAutoMode
          ? `ลงทะเบียน ${input.code} แล้ว กำลังซิงค์ขึ้น Google Sheets...`
          : `ลงทะเบียนครุภัณฑ์ ${input.code} สำเร็จ`
      );
      if (serverAutoMode) {
        void executeServerPush(updatedAssets, updatedTransactions);
      }
    }

    setIsFormOpen(false);
    setEditingAsset(null);
  };

  const handleDeleteAssetRequest = (asset: Asset) => {
    setConfirmDialog({
      isOpen: true,
      title: `ยืนยันการลบครุภัณฑ์ ${asset.code}`,
      description: serverAutoMode
        ? 'รายการครุภัณฑ์นี้จะถูกลบออกจากทะเบียนและซิงค์อัปเดตลง Google Sheets อัตโนมัติทันที'
        : 'รายการครุภัณฑ์นี้จะถูกลบออกจากทะเบียนในแอปพลิเคชัน หากเชื่อมต่อ Google Sheets อยู่ กรุณากดซิงค์ข้อมูลหลังจากลบเพื่ออัปเดตบนชีตด้วย',
      details: [
        `รหัสครุภัณฑ์: ${asset.code}`,
        `ชื่อรายการ: ${asset.name}`,
        `หมายเลขซีเรียล: ${asset.serialNumber}`,
      ],
      confirmLabel: 'ยืนยันลบครุภัณฑ์',
      variant: 'danger',
      onConfirm: () => {
        const nextAssets = assets.filter((item) => item.id !== asset.id);
        setAssets(nextAssets);
        if (selectedAssetId === asset.id) {
          setSelectedAssetId(null);
        }
        showToast(
          serverAutoMode
            ? `ลบ ${asset.code} แล้ว กำลังซิงค์ลง Google Sheets...`
            : `ลบครุภัณฑ์ ${asset.code} ออกจากทะเบียนแล้ว`
        );
        if (serverAutoMode) {
          void executeServerPush(nextAssets, transactions);
        }
      },
    });
  };

  const handleCompleteCheckInOut = (payload: CheckInOutPayload) => {
    const result = applyCheckInOutTransaction(assets, transactions, payload);
    setAssets(result.assets);
    setTransactions(result.transactions);
    if (result.updatedAsset) {
      showToast(
        serverAutoMode
          ? `อัปเดต ${result.updatedAsset.code} แล้ว กำลังซิงค์ขึ้น Google Sheets...`
          : `อัปเดตสถานะ ${result.updatedAsset.code} เรียบร้อยแล้ว`
      );
      if (serverAutoMode) {
        void executeServerPush(result.assets, result.transactions);
      }
    }
  };

  const handleUpdateAnnualAudit = (
    assetId: string,
    auditStatus: AuditStatus,
    inspectorName: string,
    note: string,
    photoUrl?: string
  ) => {
    const result = applyAnnualAuditDecision(assets, transactions, {
      assetId,
      auditStatus,
      inspectorName,
      note,
      photoUrl,
      fiscalYear,
    });
    setAssets(result.assets);
    setTransactions(result.transactions);
    if (serverAutoMode) {
      void executeServerPush(result.assets, result.transactions);
    }
  };

  const handleOpenQuickCheckInOut = (asset: Asset) => {
    setSelectedAssetId(null);
    setScannerTargetId(asset.id);
    handleNavigate('scanner');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[var(--foreground)]">
      <Navbar
        activeView={activeView}
        onSelectView={handleNavigate}
        onQuickCheckIn={() => handleNavigate('scanner')}
        serverAutoMode={serverAutoMode}
        isSyncing={isSyncing}
        onRefreshSync={handlePullFromSheet}
      />

      <main className={`flex-1 pt-[64px] md:pt-[72px] ${qrAsset ? 'no-print' : ''}`}>
        {toastMessage && (
          <div className="bg-[var(--card)] border-b border-[var(--border)] no-print">
            <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-3 flex items-center justify-between gap-4">
              <span role="status" className="text-[13px] font-medium text-[var(--primary)]">
                {toastMessage}
              </span>
              {connection && !serverAutoMode && hasAccessToken && (
                <button
                  type="button"
                  onClick={() => handlePushToSheetRequest()}
                  className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--primary)] underline underline-offset-4 whitespace-nowrap"
                >
                  ซิงค์ลง Google Sheets →
                </button>
              )}
            </div>
          </div>
        )}

        {activeView === 'dashboard' && (
          <DashboardSection
            assets={assets}
            transactions={transactions}
            fiscalYear={fiscalYear}
            connection={connection}
            onNavigate={handleNavigate}
            onOpenAddAsset={() => {
              setEditingAsset(null);
              setIsFormOpen(true);
            }}
            onSelectAsset={(asset) => setSelectedAssetId(asset.id)}
            onQuickCheckInOut={handleOpenQuickCheckInOut}
          />
        )}

        {activeView === 'registry' && (
          <AssetRegistrySection
            assets={assets}
            onAddAsset={() => {
              setEditingAsset(null);
              setIsFormOpen(true);
            }}
            onSelectAsset={(asset) => setSelectedAssetId(asset.id)}
            onShowQr={(asset) => setQrAsset(asset)}
            onQuickCheckInOut={handleOpenQuickCheckInOut}
          />
        )}

        {activeView === 'scanner' && (
          <QrScannerSection
            assets={assets}
            fiscalYear={fiscalYear}
            initialAssetId={scannerTargetId}
            onCompleteAction={handleCompleteCheckInOut}
            onShowQr={(asset) => setQrAsset(asset)}
          />
        )}

        {activeView === 'audit' && (
          <AnnualAuditSection
            assets={assets}
            fiscalYear={fiscalYear}
            defaultInspectorName={user?.displayName || ''}
            onUpdateAudit={handleUpdateAnnualAudit}
            onJumpToQrAudit={handleOpenQuickCheckInOut}
            onSyncAuditToSheets={() => handlePushToSheetRequest()}
            isSheetsConnected={Boolean(connection && (serverAutoMode || hasAccessToken))}
          />
        )}

        {activeView === 'sheets' && (
          <GoogleSheetsSection
            serverAutoMode={serverAutoMode}
            user={user}
            hasAccessToken={hasAccessToken}
            isLoggingIn={isLoggingIn}
            isSyncing={isSyncing}
            authError={authError}
            syncStatusMessage={syncStatusMessage}
            syncError={syncError}
            connection={connection}
            fiscalYear={fiscalYear}
            assetCount={assets.length}
            transactionCount={transactions.length}
            onSignIn={handleGoogleSignIn}
            onSignOut={handleGoogleSignOut}
            onCreateNewSheet={handleCreateNewSheetRequest}
            onConnectExistingSheet={handleConnectExistingSheet}
            onUpdateTabMapping={(mapping: SheetTabMapping) =>
              setConnection((prev) => (prev ? { ...prev, tabMapping: mapping } : prev))
            }
            onPullFromSheet={handlePullFromSheet}
            onPushToSheet={() => handlePushToSheetRequest()}
            onClearDemoData={handleClearDemoDataRequest}
          />
        )}
      </main>

      {/* Clean Swiss Footer */}
      <footer className="border-t border-[var(--border)] bg-white no-print">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[12px] text-[var(--muted-foreground)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-[var(--foreground)]">KLANG ASSET</span>
            <span className="font-mono text-[11px]">
              ระบบจัดการครุภัณฑ์ภายในหน่วยงาน · ปีงบประมาณ {fiscalYear}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => handleNavigate('registry')}
              className="hover:text-[var(--primary)]"
            >
              ทะเบียนครุภัณฑ์
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('scanner')}
              className="hover:text-[var(--primary)]"
            >
              สแกน QR
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('audit')}
              className="hover:text-[var(--primary)]"
            >
              ตรวจประจำปี
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('sheets')}
              className="hover:text-[var(--primary)]"
            >
              Google Sheets
            </button>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <AssetFormModal
        isOpen={isFormOpen}
        editingAsset={editingAsset}
        existingAssets={assets}
        onClose={() => {
          setIsFormOpen(false);
          setEditingAsset(null);
        }}
        onSave={handleSaveAsset}
      />

      <AssetDetailDrawer
        asset={selectedAsset}
        transactions={transactions}
        onClose={() => setSelectedAssetId(null)}
        onEdit={(asset) => {
          setSelectedAssetId(null);
          setEditingAsset(asset);
          setIsFormOpen(true);
        }}
        onDelete={handleDeleteAssetRequest}
        onShowQr={(asset) => setQrAsset(asset)}
        onOpenCheckInOut={handleOpenQuickCheckInOut}
      />

      <QrLabelModal asset={qrAsset} onClose={() => setQrAsset(null)} />

      <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />

      <SyncConflictModal
        conflict={syncConflict}
        onClose={() => setSyncConflict(null)}
        onSmartMerge={handleResolveConflictSmartMerge}
        onPullRemote={handleResolveConflictPullRemote}
        onForceOverwrite={handleResolveConflictForceOverwrite}
      />
    </div>
  );
}
