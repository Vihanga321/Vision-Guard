const TOKEN_KEY = 'vision_guard_token';
const USER_KEY = 'vision_guard_user';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);

export const getStoredUser = () => {
  const value = sessionStorage.getItem(USER_KEY);
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export const storeSession = (token, user) => {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearSession = () => {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

export const migrateLegacySession = () => {
  const legacyToken = localStorage.getItem('token');
  const legacyUser = localStorage.getItem('user');

  if (legacyToken && !getToken()) {
    sessionStorage.setItem(TOKEN_KEY, legacyToken);
  }
  if (legacyUser && !sessionStorage.getItem(USER_KEY)) {
    sessionStorage.setItem(USER_KEY, legacyUser);
  }

  localStorage.removeItem('token');
  localStorage.removeItem('user');
};
