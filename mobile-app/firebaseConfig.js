import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyCQaySZ6uyU93eHzI3RbWTQEI7fhfzqh_Y",
  authDomain: "scholarship-5e911.firebaseapp.com",
  databaseURL: "https://scholarship-5e911-default-rtdb.firebaseio.com",
  projectId: "scholarship-5e911",
  storageBucket: "scholarship-5e911.firebasestorage.app",
  messagingSenderId: "1026249151624",
  appId: "1:1026249151624:web:b219041514eb94e47dfb3d",
  measurementId: "G-8TX8F3J1EE"
};

const SESSION_KEY = '@cebu_scholar_user';
let currentUser = null;
const authListeners = new Set();
const dbListeners = new Set();

function notifyAuth() {
  authListeners.forEach((cb) => cb(currentUser));
}

function notifyDb(changedPath) {
  dbListeners.forEach((listener) => {
    if (
      changedPath.startsWith(listener.path) ||
      listener.path.startsWith(changedPath)
    ) {
      listener.trigger();
    }
  });
}

function formatAuthError(code) {
  const map = {
    EMAIL_EXISTS: 'This email address is already registered.',
    INVALID_EMAIL: 'Please enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 6 characters.',
    EMAIL_NOT_FOUND: 'No account found with this email.',
    INVALID_PASSWORD: 'Incorrect password.',
    INVALID_LOGIN_CREDENTIALS: 'Invalid email or password.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Try again later.',
  };
  return map[code] || code || 'Authentication failed.';
}

/* ---------------- AUTHENTICATION ---------------- */

export function subscribeAuth(callback) {
  authListeners.add(callback);

  AsyncStorage.getItem(SESSION_KEY)
    .then((raw) => {
      if (raw && !currentUser) {
        currentUser = JSON.parse(raw);
      }
      callback(currentUser);
    })
    .catch(() => callback(currentUser));

  return () => authListeners.delete(callback);
}

export async function signUpWithEmail(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(formatAuthError(data?.error?.message));
  }

  currentUser = {
    uid: data.localId,
    email: data.email,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
  };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
  notifyAuth();
  return currentUser;
}

export async function signInWithEmail(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(formatAuthError(data?.error?.message));
  }

  currentUser = {
    uid: data.localId,
    email: data.email,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
  };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
  notifyAuth();
  return currentUser;
}

export async function deleteCurrentAuthUser() {
  try {
    if (currentUser?.idToken) {
      await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${firebaseConfig.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: currentUser.idToken }),
        }
      );
    }
  } finally {
    currentUser = null;
    await AsyncStorage.removeItem(SESSION_KEY);
    notifyAuth();
  }
}

export async function signOutUser() {
  currentUser = null;
  await AsyncStorage.removeItem(SESSION_KEY);
  notifyAuth();
}

/* ---------------- REALTIME DATABASE ---------------- */

async function refreshIdToken() {
  if (!currentUser?.refreshToken) return null;
  const res = await fetch(
    `https://securetoken.googleapis.com/v1/token?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${currentUser.refreshToken}`,
    }
  );
  const data = await res.json();
  if (res.ok && data.id_token) {
    currentUser = {
      ...currentUser,
      idToken: data.id_token,
      refreshToken: data.refresh_token || currentUser.refreshToken,
    };
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
    return currentUser.idToken;
  }
  return null;
}

async function dbFetch(path, options = {}, retried = false) {
  const cleanPath = path.replace(/^\/+|\/+$/g, '');
  const authParam = currentUser?.idToken ? `?auth=${currentUser.idToken}` : '';
  const url = `${firebaseConfig.databaseURL}/${cleanPath}.json${authParam}`;

  const res = await fetch(url, options);
  if (res.status === 401 && !retried && currentUser?.refreshToken) {
    const newToken = await refreshIdToken();
    if (newToken) return dbFetch(path, options, true);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Database request failed');
  }
  return data;
}

export async function dbGet(path) {
  return dbFetch(path);
}

export async function dbSet(path, data) {
  const result = await dbFetch(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  notifyDb(path);
  return result;
}

export async function dbPush(path, data) {
  const result = await dbFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  notifyDb(path);
  return result;
}

export async function dbUpdate(path, data) {
  const result = await dbFetch(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  notifyDb(path);
  return result;
}

export async function dbRemove(path) {
  const result = await dbFetch(path, {
    method: 'DELETE',
  });
  notifyDb(path);
  return result;
}

export function dbOnValue(path, callback) {
  let active = true;

  const fetchLatest = async () => {
    try {
      const val = await dbFetch(path);
      if (active) callback(val);
    } catch (_) {
      // Ignore transient network drops during polling
    }
  };

  const listener = { path, trigger: fetchLatest };
  dbListeners.add(listener);

  fetchLatest();
  const interval = setInterval(fetchLatest, 2000);

  return () => {
    active = false;
    clearInterval(interval);
    dbListeners.delete(listener);
  };
}