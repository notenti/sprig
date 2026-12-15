// Sign in with Google on Android through Credential Manager (android/…/GoogleSignInModule.kt).
// Android only: iPhone signs in with Apple (expo-apple-authentication, src/sync/session.ts).
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

export type GoogleAccount = { idToken: string; email: string; name: string | null };

type Native = {
  signIn(serverClientId: string): Promise<GoogleAccount>;
  signOut(): Promise<null>;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('SprigGoogleSignIn') : null;

/** Whether this build can sign in with Google. */
export const canSignInWithGoogle = native != null;

/** Rejects with code CANCELLED, NO_ACCOUNT or FAILED. */
export function signInWithGoogle(serverClientId: string): Promise<GoogleAccount> {
  if (!native)
    return Promise.reject(Object.assign(new Error('Google sign-in is not available here'), { code: 'FAILED' }));
  return native.signIn(serverClientId);
}

export async function signOutOfGoogle() {
  await native?.signOut().catch(() => null);
}
