import * as SecureStore from 'expo-secure-store';

const KEYS = {
  accessToken: 'auth0_access_token',
  refreshToken: 'auth0_refresh_token',
  user: 'auth0_user',
};

export interface AuthUser {
  id: string;
  email: string;
  accessToken: string;
}

export async function storeSession(user: AuthUser, refreshToken: string) {
  await Promise.all([
    SecureStore.setItemAsync(KEYS.accessToken, user.accessToken),
    SecureStore.setItemAsync(KEYS.refreshToken, refreshToken),
    SecureStore.setItemAsync(KEYS.user, JSON.stringify({ id: user.id, email: user.email })),
  ]);
}

export async function restoreSession(): Promise<AuthUser | null> {
  try {
    const [accessToken, userJson] = await Promise.all([
      SecureStore.getItemAsync(KEYS.accessToken),
      SecureStore.getItemAsync(KEYS.user),
    ]);
    if (!accessToken || !userJson) return null;
    const { id, email } = JSON.parse(userJson);
    return { id, email, accessToken };
  } catch {
    return null;
  }
}

export async function signOut() {
  await Promise.all([
    SecureStore.deleteItemAsync(KEYS.accessToken),
    SecureStore.deleteItemAsync(KEYS.refreshToken),
    SecureStore.deleteItemAsync(KEYS.user),
  ]);
}
