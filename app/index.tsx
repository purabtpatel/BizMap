import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { storeSession } from '../src/lib/auth';
import { useAuthStore } from '../src/store/useAuthStore';

WebBrowser.maybeCompleteAuthSession();

const AUTH0_DOMAIN = process.env.EXPO_PUBLIC_AUTH0_DOMAIN!;
const CLIENT_ID = process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID!;

const discovery = {
  authorizationEndpoint: `https://${AUTH0_DOMAIN}/authorize`,
  tokenEndpoint: `https://${AUTH0_DOMAIN}/oauth/token`,
  userInfoEndpoint: `https://${AUTH0_DOMAIN}/userinfo`,
};

const redirectUri = AuthSession.makeRedirectUri({ scheme: 'bizmap', path: 'callback' });

export default function Landing() {
  const router = useRouter();
  const { session, initialized, setSession } = useAuthStore();
  const [exchanging, setExchanging] = useState(false);

  useEffect(() => {
    if (__DEV__) console.log('[Auth] Redirect URI:', redirectUri);
  }, []);

  useEffect(() => {
    if (initialized && session) {
      router.replace('/(tabs)/map');
    }
  }, [initialized, session]);

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: CLIENT_ID,
      redirectUri,
      responseType: AuthSession.ResponseType.Code,
      scopes: ['openid', 'profile', 'email', 'offline_access'],
      extraParams: { connection: 'google-oauth2' },
    },
    discovery
  );

  useEffect(() => {
    if (response?.type === 'success' && request?.codeVerifier) {
      handleCode(response.params.code, request.codeVerifier);
    }
  }, [response]);

  async function handleCode(code: string, codeVerifier: string) {
    setExchanging(true);
    try {
      const tokenResult = await AuthSession.exchangeCodeAsync(
        { clientId: CLIENT_ID, code, redirectUri, extraParams: { code_verifier: codeVerifier } },
        { tokenEndpoint: discovery.tokenEndpoint }
      );

      const userInfo = await AuthSession.fetchUserInfoAsync(
        { accessToken: tokenResult.accessToken },
        { userInfoEndpoint: discovery.userInfoEndpoint }
      );

      const user = {
        id: userInfo.sub as string,
        email: userInfo.email as string,
        accessToken: tokenResult.accessToken,
      };

      await storeSession(user, tokenResult.refreshToken ?? '');
      setSession(user);
      router.replace('/(tabs)/map');
    } catch (e) {
      console.error('[Auth] Exchange failed:', e);
    } finally {
      setExchanging(false);
    }
  }

  const busy = !request || exchanging;

  return (
    <LinearGradient colors={['#0A0E1A', '#0E1629', '#101D3A']} style={styles.container}>
      <View style={styles.inner}>
        <View style={styles.hero}>
          <Text style={styles.logo}>BizMap</Text>
          <Text style={styles.tagline}>Find leads.{'\n'}Close deals.</Text>
        </View>

        <BlurView intensity={60} tint="dark" style={styles.card}>
          <View style={styles.cardOverlay}>
            <TouchableOpacity
              style={[styles.googleButton, busy && styles.buttonDisabled]}
              onPress={() => promptAsync()}
              disabled={busy}
            >
              {exchanging ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.googleButtonText}>Continue with Google</Text>
              )}
            </TouchableOpacity>
          </View>
        </BlurView>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inner: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
    paddingBottom: 56,
  },
  hero: {
    marginBottom: 40,
  },
  logo: {
    fontSize: 52,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -1.5,
  },
  tagline: {
    fontSize: 32,
    fontWeight: '300',
    color: 'rgba(255,255,255,0.55)',
    marginTop: 8,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  card: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  cardOverlay: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 20,
  },
  googleButton: {
    backgroundColor: '#4A8EF5',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: '#4A8EF5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  googleButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
