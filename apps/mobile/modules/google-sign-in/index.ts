// Sign in with Google on Android through Credential Manager (android/…/GoogleSignInModule.kt).
// iOS has no module yet: Apple sign-in comes with the iPhone app (phase 6).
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
  if (!native) return Promise.reject(Object.assign(new Error('Google sign-in is not available here'), { code: 'FAILED' }));
  return native.signIn(serverClientId);
}

export async function signOutOfGoogle() {
  await native?.signOut().catch(() => null);
}
