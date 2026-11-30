import { GoogleAuthExpiredError, clearAccessToken } from './googleAuth';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const DEFAULT_FOLDER_NAME = 'KlangAsset_Photos';

export interface DriveFolderInfo {
  folderId: string;
  folderUrl: string;
}

export interface DriveUploadedPhoto {
  fileId: string;
  photoUrl: string;
  webViewLink: string;
}

async function handleDriveResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    clearAccessToken();
    throw new GoogleAuthExpiredError();
  }
  if (!res.ok) {
    let message = `Google Drive API error (${res.status})`;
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

export function isDataImageUrl(url: string | undefined): boolean {
  return Boolean(url && url.startsWith('data:image/'));
}

export function buildDrivePhotoUrl(fileId: string): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1000`;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string; ext: string } {
  const [header, base64Data] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/);
  const mimeType = mimeMatch?.[1] || 'image/jpeg';
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';

  const binary = atob(base64Data || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    blob: new Blob([bytes], { type: mimeType }),
    mimeType,
    ext,
  };
}

/**
 * Finds or creates the dedicated Google Drive folder for asset photos.
 * Uses drive.file scope so only files/folders created by this app are touched.
 */
export async function ensureDrivePhotoFolder(
  accessToken: string,
  existingFolderId?: string,
  folderName = DEFAULT_FOLDER_NAME
): Promise<DriveFolderInfo> {
  if (existingFolderId) {
    try {
      const checkRes = await fetch(
        `${DRIVE_FILES_API}/${encodeURIComponent(existingFolderId)}?fields=id,trashed,webViewLink`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (checkRes.ok) {
        const meta = (await checkRes.json()) as {
          id?: string;
          trashed?: boolean;
          webViewLink?: string;
        };
        if (meta.id && !meta.trashed) {
          return {
            folderId: meta.id,
            folderUrl: meta.webViewLink || `https://drive.google.com/drive/folders/${meta.id}`,
          };
        }
      } else if (checkRes.status === 401) {
        clearAccessToken();
        throw new GoogleAuthExpiredError();
      }
    } catch (err) {
      if (err instanceof GoogleAuthExpiredError) throw err;
      // Fall through to search/create if old folder was deleted or inaccessible
    }
  }

  // Search for existing folder created by this app
  const escapedName = folderName.replace(/'/g, "\\'");
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escapedName}' and trashed=false`;
  const searchRes = await fetch(
    `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=files(id,name,webViewLink)&pageSize=1`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await handleDriveResponse<{
    files?: Array<{ id: string; webViewLink?: string }>;
  }>(searchRes);

  const existing = searchData.files?.[0];
  if (existing?.id) {
    return {
      folderId: existing.id,
      folderUrl: existing.webViewLink || `https://drive.google.com/drive/folders/${existing.id}`,
    };
  }

  // Create new folder
  const createRes = await fetch(`${DRIVE_FILES_API}?fields=id,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const created = await handleDriveResponse<{ id: string; webViewLink?: string }>(createRes);

  return {
    folderId: created.id,
    folderUrl: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

/**
 * Uploads a compressed image Data URL to Google Drive and makes it viewable via link
 * so all organization staff can see the photo inside the web app and Google Sheets.
 */
export async function uploadPhotoToDrive(
  dataUrl: string,
  baseName: string,
  folderId: string,
  accessToken: string
): Promise<DriveUploadedPhoto> {
  const { blob, mimeType, ext } = dataUrlToBlob(dataUrl);
  const safeName = baseName.replace(/[^a-zA-Z0-9ก-๙._-]/g, '_').slice(0, 60) || 'asset-photo';
  const fileName = `${safeName}_${Date.now()}.${ext}`;

  const metadata = {
    name: fileName,
    mimeType,
    parents: [folderId],
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, fileName);

  const uploadRes = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,webViewLink`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    }
  );
  const uploaded = await handleDriveResponse<{ id: string; webViewLink?: string }>(uploadRes);

  // Best-effort: allow anyone with link to view so <img> renders reliably across staff accounts
  try {
    const permRes = await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(uploaded.id)}/permissions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );
    if (permRes.status === 401) {
      clearAccessToken();
      throw new GoogleAuthExpiredError();
    }
  } catch (err) {
    if (err instanceof GoogleAuthExpiredError) throw err;
    // Domain policies may restrict "anyone" sharing; the file is still accessible to the signed-in org user
  }

  return {
    fileId: uploaded.id,
    photoUrl: buildDrivePhotoUrl(uploaded.id),
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}
