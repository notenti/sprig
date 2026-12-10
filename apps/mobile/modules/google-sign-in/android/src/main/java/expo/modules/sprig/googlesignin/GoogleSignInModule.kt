package expo.modules.sprig.googlesignin

import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Sign in with Google through Credential Manager. Returns the ID token for the server to verify; nothing else is kept. */
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SprigGoogleSignIn")

    // The "Sign in with Google" sheet: every Google account on the phone, and a way to add one.
    AsyncFunction("signIn") Coroutine { serverClientId: String ->
      val activity = appContext.currentActivity ?: throw CodedException("NO_ACTIVITY", "No activity to show sign-in from", null)
      val option = GetSignInWithGoogleOption.Builder(serverClientId).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      val credential = try {
        CredentialManager.create(activity).getCredential(activity, request).credential
      } catch (e: GetCredentialCancellationException) {
        throw CodedException("CANCELLED", "Sign-in was cancelled", e)
      } catch (e: NoCredentialException) {
        throw CodedException("NO_ACCOUNT", "No Google account to sign in with", e)
      } catch (e: GetCredentialException) {
        throw CodedException("FAILED", e.message ?: e.type, e)
      }
      if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        throw CodedException("FAILED", "Unexpected credential ${credential.type}", null)
      }
      val google = GoogleIdTokenCredential.createFrom(credential.data)
      mapOf("idToken" to google.idToken, "email" to google.id, "name" to google.displayName)
    }

    // Forgets the account choice, so the next sign-in asks again.
    AsyncFunction("signOut") Coroutine { ->
      val context = appContext.reactContext ?: return@Coroutine null
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
      null
    }
  }
}
