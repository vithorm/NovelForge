import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';
import { isAndroidNative } from '../../platform/platform';

// Minimal non-sensitive scope (no CASA audit required for public OAuth publishing).
// Combined with Google Picker + setAppId(projectNumber), users grant access per selected file.
export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const ANDROID_OAUTH_REDIRECT_URI = 'com.novelforge.studio://oauth2redirect';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let providerInstance: GoogleAuthProvider | null = null;

// Strictly in-memory OAuth token cache (never stored in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Pending Android deep-link OAuth callback resolver
let pendingAndroidOAuthResolve: ((url: string) => void) | null = null;
let pendingAndroidOAuthReject: ((err: Error) => void) | null = null;

function getFirebaseAuth(): Auth {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  return authInstance;
}

function getGoogleProvider(): GoogleAuthProvider {
  if (!providerInstance) {
    providerInstance = new GoogleAuthProvider();
    for (const scope of GOOGLE_WORKSPACE_SCOPES) {
      providerInstance.addScope(scope);
    }
    providerInstance.setCustomParameters({ prompt: 'select_account consent' });
  }
  return providerInstance;
}

function createRandomState(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Called by Android Capacitor App.addListener('appUrlOpen') when Google OAuth redirects
 * back to com.novelforge.studio://oauth2redirect.
 */
export function handleAndroidOAuthDeepLink(url: string): boolean {
  if (!url.startsWith(ANDROID_OAUTH_REDIRECT_URI)) return false;
  if (pendingAndroidOAuthResolve) {
    const resolve = pendingAndroidOAuthResolve;
    pendingAndroidOAuthResolve = null;
    pendingAndroidOAuthReject = null;
    resolve(url);
    return true;
  }
  return false;
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, accessToken: string) => void,
  onAuthFailure?: () => void
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

async function signInGoogleWorkspaceAndroid(): Promise<{ user: User; accessToken: string }> {
  const androidClientId = (import.meta.env?.VITE_GOOGLE_ANDROID_OAUTH_CLIENT_ID || '').trim();
  if (!androidClientId) {
    throw new Error(
      'Login Google no Android requer configurar o Client ID OAuth Android (VITE_GOOGLE_ANDROID_OAUTH_CLIENT_ID) com SHA-1/SHA-256 no Firebase/Google Cloud e deep link "com.novelforge.studio://oauth2redirect". Consulte BUILD_ANDROID.md para instruções passo a passo. A escrita e revisão continuam 100% funcionais offline.'
    );
  }

  const state = createRandomState(16);
  const nonce = createRandomState(16);
  const params = new URLSearchParams({
    client_id: androidClientId,
    redirect_uri: ANDROID_OAUTH_REDIRECT_URI,
    response_type: 'token id_token',
    scope: ['openid', 'email', 'profile', ...GOOGLE_WORKSPACE_SCOPES].join(' '),
    state,
    nonce,
    prompt: 'select_account consent',
  });
  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

  const { Browser } = await import('@capacitor/browser');

  const callbackUrl = await new Promise<string>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      pendingAndroidOAuthResolve = null;
      pendingAndroidOAuthReject = null;
      reject(new Error('Tempo limite excedido ao aguardar o retorno do login Google no Android.'));
    }, 120_000);

    pendingAndroidOAuthResolve = (url: string) => {
      window.clearTimeout(timeout);
      Browser.close().catch(() => {});
      resolve(url);
    };
    pendingAndroidOAuthReject = (err: Error) => {
      window.clearTimeout(timeout);
      reject(err);
    };

    Browser.open({ url: authUrl, presentationStyle: 'fullscreen' }).catch((err) => {
      window.clearTimeout(timeout);
      pendingAndroidOAuthResolve = null;
      pendingAndroidOAuthReject = null;
      reject(err);
    });
  });

  // Parse fragment/query strictly after validating scheme & state
  const hashIdx = callbackUrl.indexOf('#');
  const queryIdx = callbackUrl.indexOf('?');
  const rawParams =
    hashIdx >= 0 ? callbackUrl.slice(hashIdx + 1) : queryIdx >= 0 ? callbackUrl.slice(queryIdx + 1) : '';
  const returned = new URLSearchParams(rawParams);

  const errParam = returned.get('error');
  if (errParam) {
    throw new Error(`Login Google cancelado ou recusado (${errParam}).`);
  }
  if (returned.get('state') !== state) {
    throw new Error('Validação de segurança OAuth (state) falhou. Tente conectar novamente.');
  }
  const accessToken = returned.get('access_token');
  const idToken = returned.get('id_token');
  if (!accessToken) {
    throw new Error('Não foi possível obter o token de acesso do Google Workspace.');
  }

  const auth = getFirebaseAuth();
  const credential = GoogleAuthProvider.credential(idToken || null, accessToken);
  const result = await signInWithCredential(auth, credential);
  cachedAccessToken = accessToken;
  return { user: result.user, accessToken };
}

export async function signInGoogleWorkspace(): Promise<{ user: User; accessToken: string }> {
  if (isAndroidNative()) {
    try {
      isSigningIn = true;
      return await signInGoogleWorkspaceAndroid();
    } finally {
      isSigningIn = false;
    }
  }

  const auth = getFirebaseAuth();
  const provider = getGoogleProvider();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso do Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = (err as Error)?.message || '';
    if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
      const origin = typeof window !== 'undefined' ? window.location.hostname || window.location.origin : 'localhost';
      const isLocal = origin === 'localhost' || origin === '127.0.0.1';
      const projectId = firebaseConfig.projectId || 'Firebase';
      throw new Error(
        isLocal
          ? `O domínio local "${origin}" não foi aceito pelo Firebase Authentication (projeto ${projectId}). No app desktop Windows (.exe), o servidor embutido usa http://localhost (autorizado por padrão). Verifique se "localhost" está listado em Firebase Console > Authentication > Settings > Authorized domains.`
          : `Domínio "${origin}" não autorizado no Firebase Authentication (projeto ${projectId}). O NovelForge não usa banco de dados na nuvem — o Firebase apenas intermedia o login OAuth do Google Drive. No app desktop Windows (.exe), o acesso ocorre via http://localhost (já autorizado por padrão). Para usar nesta prévia web, adicione "${origin}" em Firebase Console > Authentication > Settings > Authorized domains.`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'A janela de login do Google foi bloqueada pelo navegador. Permita popups para este site e tente novamente.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Login do Google cancelado antes da conclusão.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error(
        'Não foi possível conectar aos servidores do Google. Verifique sua conexão com a internet e tente novamente.'
      );
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function getGoogleAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

/**
 * Clears the in-memory OAuth access token when a Google Drive/Docs request
 * returns HTTP 401 (expired ~1h token), prompting a clean one-click reconnect.
 */
export function invalidateCachedGoogleToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  const auth = getFirebaseAuth();
  cachedAccessToken = null;
  await auth.signOut();
}
