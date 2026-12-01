import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { AuthUser, ManagedUser, UserRole } from '../src/types/asset.js';
import { getServerGoogleConfig, getServiceAccountAccessToken } from './_googleServerAuth.js';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const USERS_TAB = 'Users';
const USERS_HEADERS = [
  'ID',
  'Email',
  'Name',
  'Role',
  'Department',
  'PasswordHash',
  'Active',
  'CreatedAt',
];

interface StoredUserRow extends ManagedUser {
  passwordHash: string;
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

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 32);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

function getSigningSecret(privateKey: string): string {
  if (process.env.AUTH_SECRET?.trim()) {
    return process.env.AUTH_SECRET.trim();
  }
  return createHmac('sha256', 'klang-asset-session-key-v2').update(privateKey).digest('hex');
}

function signSessionToken(user: AuthUser, secret: string, rememberMe: boolean): string {
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 12; // 30 days vs 12 hours
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string, secret: string): AuthUser | null {
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      sub?: string;
      email?: string;
      name?: string;
      role?: UserRole;
      department?: string;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.sub || !parsed.email || !parsed.role) return null;
    return {
      id: parsed.sub,
      email: parsed.email,
      name: parsed.name || parsed.email,
      role: parsed.role === 'admin' ? 'admin' : 'staff',
      department: parsed.department || 'หน่วยงาน',
    };
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') || '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Google API error (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) message = errBody.error.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

async function ensureUsersTabAndRead(
  spreadsheetId: string,
  accessToken: string
): Promise<StoredUserRow[]> {
  const meta = await fetchJson<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  const hasUsersTab = (meta.sheets ?? []).some((s) => s.properties?.title === USERS_TAB);
  if (!hasUsersTab) {
    await fetchJson(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: { title: USERS_TAB, gridProperties: { frozenRowCount: 1 } },
            },
          },
        ],
      }),
    });
  }

  const range = encodeURIComponent(`'${USERS_TAB}'!A1:H500`);
  const data = await fetchJson<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  const rows = data.values ?? [];
  if (rows.length < 2) {
    // Seed default admin account on first initialization
    const defaultEmail = (process.env.ADMIN_EMAIL || 'admin@klang.local').trim().toLowerCase();
    const defaultPass = (process.env.ADMIN_PASSWORD || 'admin1234').trim();
    const now = new Date().toISOString();
    const defaultAdmin: StoredUserRow = {
      id: 'user-admin-01',
      email: defaultEmail,
      name: 'ผู้ดูแลระบบ (Admin)',
      role: 'admin',
      department: 'ฝ่ายเทคโนโลยีสารสนเทศ',
      passwordHash: hashPassword(defaultPass),
      active: true,
      createdAt: now,
    };
    await writeUsersTab(spreadsheetId, accessToken, [defaultAdmin], rows.length);
    return [defaultAdmin];
  }

  const users: StoredUserRow[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    if (!r || !r[1]?.trim()) continue;
    users.push({
      id: (r[0] || `user-${i}`).trim(),
      email: (r[1] || '').trim().toLowerCase(),
      name: (r[2] || r[1] || '').trim(),
      role: (r[3] || '').trim().toLowerCase() === 'admin' ? 'admin' : 'staff',
      department: (r[4] || 'หน่วยงาน').trim(),
      passwordHash: (r[5] || '').trim(),
      active: (r[6] || 'true').trim().toLowerCase() !== 'false',
      createdAt: (r[7] || '').trim(),
    });
  }
  return users;
}

async function writeUsersTab(
  spreadsheetId: string,
  accessToken: string,
  users: StoredUserRow[],
  previousRowCount: number
): Promise<void> {
  const rows: string[][] = [
    USERS_HEADERS,
    ...users.map((u) => [
      u.id,
      u.email,
      u.name,
      u.role,
      u.department,
      u.passwordHash,
      u.active ? 'true' : 'false',
      u.createdAt,
    ]),
  ];

  await fetchJson(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [{ range: `'${USERS_TAB}'!A1`, values: rows }],
      }),
    }
  );

  if (previousRowCount > rows.length) {
    await fetchJson(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ranges: [`'${USERS_TAB}'!A${rows.length + 1}:H${previousRowCount}`],
        }),
      }
    );
  }
}

function toPublicUser(u: StoredUserRow): ManagedUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    department: u.department,
    active: u.active,
    createdAt: u.createdAt,
  };
}

export async function GET(request: Request): Promise<Response> {
  try {
    const config = getServerGoogleConfig();
    if (!config) {
      return jsonResponse({ configured: false });
    }

    const token = extractBearerToken(request);
    if (!token) {
      return jsonResponse({ error: 'กรุณาเข้าสู่ระบบ' }, 401);
    }

    const secret = getSigningSecret(config.privateKey);
    const sessionUser = verifySessionToken(token, secret);
    if (!sessionUser) {
      return jsonResponse({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, 401);
    }

    const url = new URL(request.url);
    const action = url.searchParams.get('action') || 'me';
    const googleToken = await getServiceAccountAccessToken(config);
    const users = await ensureUsersTabAndRead(config.spreadsheetId, googleToken);

    const liveUser = users.find((u) => u.id === sessionUser.id && u.active);
    if (!liveUser) {
      return jsonResponse({ error: 'บัญชีผู้ใช้นี้ถูกปิดใช้งานหรือถูกลบแล้ว' }, 401);
    }

    if (action === 'listUsers') {
      if (liveUser.role !== 'admin') {
        return jsonResponse({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น' }, 403);
      }
      return jsonResponse({ users: users.map(toPublicUser) });
    }

    return jsonResponse({
      configured: true,
      user: {
        id: liveUser.id,
        email: liveUser.email,
        name: liveUser.name,
        role: liveUser.role,
        department: liveUser.department,
      },
    });
  } catch (err) {
    console.error('[api/auth GET] Error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์' },
      500
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const config = getServerGoogleConfig();
    if (!config) {
      return jsonResponse(
        { error: 'ระบบยังไม่ได้เชื่อมต่อ Google Sheets Service Account' },
        400
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || 'login');
    const secret = getSigningSecret(config.privateKey);
    const googleToken = await getServiceAccountAccessToken(config);
    const users = await ensureUsersTabAndRead(config.spreadsheetId, googleToken);
    const prevRowCount = users.length + 1;

    if (action === 'login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const rememberMe = Boolean(body.rememberMe);

      if (!email || !password) {
        return jsonResponse({ error: 'กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน' }, 400);
      }

      const found = users.find((u) => u.email === email && u.active);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        return jsonResponse({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }, 401);
      }

      const authUser: AuthUser = {
        id: found.id,
        email: found.email,
        name: found.name,
        role: found.role,
        department: found.department,
      };
      const sessionToken = signSessionToken(authUser, secret, rememberMe);
      return jsonResponse({ token: sessionToken, user: authUser });
    }

    // All user management actions below require Admin Bearer token
    const bearer = extractBearerToken(request);
    const sessionUser = bearer ? verifySessionToken(bearer, secret) : null;
    const caller = sessionUser ? users.find((u) => u.id === sessionUser.id && u.active) : null;
    if (!caller || caller.role !== 'admin') {
      return jsonResponse({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถจัดการผู้ใช้งานได้' }, 403);
    }

    if (action === 'createUser') {
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const role: UserRole = body.role === 'admin' ? 'admin' : 'staff';
      const department = String(body.department || '').trim() || 'หน่วยงาน';

      if (!email || !name || password.length < 6) {
        return jsonResponse(
          { error: 'กรุณากรอกอีเมล ชื่อ และรหัสผ่านอย่างน้อย 6 ตัวอักษร' },
          400
        );
      }
      if (users.some((u) => u.email === email)) {
        return jsonResponse({ error: `อีเมล "${email}" มีอยู่ในระบบแล้ว` }, 409);
      }

      const newUser: StoredUserRow = {
        id: `user-${Date.now()}`,
        email,
        name,
        role,
        department,
        passwordHash: hashPassword(password),
        active: true,
        createdAt: new Date().toISOString(),
      };
      const nextUsers = [...users, newUser];
      await writeUsersTab(config.spreadsheetId, googleToken, nextUsers, prevRowCount);
      return jsonResponse({ ok: true, users: nextUsers.map(toPublicUser) });
    }

    if (action === 'deleteUser') {
      const userId = String(body.userId || '').trim();
      if (!userId) return jsonResponse({ error: 'ไม่พบรหัสผู้ใช้' }, 400);
      if (userId === caller.id) {
        return jsonResponse({ error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' }, 400);
      }
      const nextUsers = users.filter((u) => u.id !== userId);
      if (nextUsers.length === users.length) {
        return jsonResponse({ error: 'ไม่พบบัญชีผู้ใช้ที่ต้องการลบ' }, 404);
      }
      await writeUsersTab(config.spreadsheetId, googleToken, nextUsers, prevRowCount);
      return jsonResponse({ ok: true, users: nextUsers.map(toPublicUser) });
    }

    if (action === 'resetPassword') {
      const userId = String(body.userId || '').trim();
      const newPassword = String(body.newPassword || '');
      if (!userId || newPassword.length < 6) {
        return jsonResponse({ error: 'กรุณาระบุรหัสผ่านใหม่อย่างน้อย 6 ตัวอักษร' }, 400);
      }
      const nextUsers = users.map((u) =>
        u.id === userId ? { ...u, passwordHash: hashPassword(newPassword) } : u
      );
      await writeUsersTab(config.spreadsheetId, googleToken, nextUsers, prevRowCount);
      return jsonResponse({ ok: true, users: nextUsers.map(toPublicUser) });
    }

    return jsonResponse({ error: 'ไม่รองรับคำสั่งนี้' }, 400);
  } catch (err) {
    console.error('[api/auth POST] Error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการดำเนินการ' },
      500
    );
  }
}
