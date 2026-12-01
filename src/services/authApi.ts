import { AuthUser, ManagedUser, UserRole } from '../types/asset';

const AUTH_TOKEN_KEY = 'klang_auth_token_v2';

export function getStoredAuthToken(): string | null {
  try {
    return (
      window.localStorage.getItem(AUTH_TOKEN_KEY) ||
      window.sessionStorage.getItem(AUTH_TOKEN_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function storeAuthToken(token: string, rememberMe: boolean): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
    if (rememberMe) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function loginWithEmailPassword(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action: 'login', email, password, rememberMe }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    // Local Vite dev fallback when /api/auth serverless route isn't running
    if (email.trim().toLowerCase() === 'admin@klang.local' && password === 'admin1234') {
      const localUser: AuthUser = {
        id: 'local-admin',
        email: 'admin@klang.local',
        name: 'ผู้ดูแลระบบ (Local Dev)',
        role: 'admin',
        department: 'ฝ่ายเทคโนโลยีสารสนเทศ',
      };
      return { token: 'local-dev-token', user: localUser };
    }
    throw new Error('ไม่สามารถเชื่อมต่อ /api/auth ได้ (หากรันในเครื่องใช้ admin@klang.local / admin1234)');
  }

  const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
  }
  return { token: data.token, user: data.user };
}

export async function verifyStoredSession(): Promise<AuthUser | null> {
  const token = getStoredAuthToken();
  if (!token) return null;

  if (token === 'local-dev-token') {
    return {
      id: 'local-admin',
      email: 'admin@klang.local',
      name: 'ผู้ดูแลระบบ (Local Dev)',
      role: 'admin',
      department: 'ฝ่ายเทคโนโลยีสารสนเทศ',
    };
  }

  const res = await fetch('/api/auth', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;

  if (!res.ok) {
    clearAuthToken();
    return null;
  }

  const data = (await res.json()) as { user?: AuthUser };
  return data.user ?? null;
}

export async function fetchManagedUsers(): Promise<ManagedUser[]> {
  const token = getStoredAuthToken();
  if (!token) throw new Error('กรุณาเข้าสู่ระบบ');

  const res = await fetch('/api/auth?action=listUsers', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = (await res.json()) as { users?: ManagedUser[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้');
  return data.users ?? [];
}

export async function createManagedUser(payload: {
  email: string;
  name: string;
  password: string;
  role: UserRole;
  department: string;
}): Promise<ManagedUser[]> {
  const token = getStoredAuthToken();
  if (!token) throw new Error('กรุณาเข้าสู่ระบบ');

  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: JSON.stringify({ action: 'createUser', ...payload }),
  });
  const data = (await res.json()) as { users?: ManagedUser[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'ไม่สามารถเพิ่มผู้ใช้งานได้');
  return data.users ?? [];
}

export async function deleteManagedUser(userId: string): Promise<ManagedUser[]> {
  const token = getStoredAuthToken();
  if (!token) throw new Error('กรุณาเข้าสู่ระบบ');

  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: JSON.stringify({ action: 'deleteUser', userId }),
  });
  const data = (await res.json()) as { users?: ManagedUser[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'ไม่สามารถลบผู้ใช้งานได้');
  return data.users ?? [];
}

export async function resetManagedUserPassword(
  userId: string,
  newPassword: string
): Promise<ManagedUser[]> {
  const token = getStoredAuthToken();
  if (!token) throw new Error('กรุณาเข้าสู่ระบบ');

  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: JSON.stringify({ action: 'resetPassword', userId, newPassword }),
  });
  const data = (await res.json()) as { users?: ManagedUser[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'ไม่สามารถรีเซ็ตรหัสผ่านได้');
  return data.users ?? [];
}
