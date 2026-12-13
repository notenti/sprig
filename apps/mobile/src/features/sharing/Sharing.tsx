// Settings › Sharing: sign in, start or join a household, invite a partner, leave or delete it, delete the account.
// Sharing is optional: every step here can be skipped and the log works the same on its own.
import { formatInviteCode, parseInviteCode, type InviteCode } from '@sprig/shared';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { Alert, Platform, Share, useColorScheme, View } from 'react-native';
import { canSignInWithGoogle } from '../../../modules/google-sign-in';
import { dateTime } from '../../data/format';
import { SERVER_URL } from '../../sync/config';
import {
  createHousehold,
  createInvite,
  deleteAccount,
  deleteHousehold,
  joinHousehold,
  leaveHousehold,
  SharingError,
  signInApple,
  signInGoogle,
  signInWithSession,
  signOut,
  useSharing,
} from '../../sync/session';
import { ButtonLabel, Hairline, LineButton, SectionHead } from '../../ui/components';
import { SettingsRow } from '../settings/Page';
import { CORNER, solid, Text, usePalette } from '../../ui/theme';
import { TextField } from '../editor/Form';

/** The state in a word or two (the heading), and what it means (the line under it). */
const STATUS = {
  off: ['Not shared', 'Everything stays on this phone. To share, you each sign in.'],
  connecting: ['Connecting', 'Reaching the household…'],
  synced: ['Shared', 'Up to date with everyone on this log.'],
  offline: ['Offline', 'Changes sync when the connection is back.'],
  removed: ['Not shared', 'No longer in this household. The log stays on this phone.'],
} as const;

const MESSAGES: Record<string, string> = {
  network: 'Couldn’t reach the server. Try again when you’re online.',
  sign_in_failed: 'Sign-in didn’t work. Try again.',
  provider_disabled: 'This sign-in isn’t turned on yet.',
  invite_not_found: 'That code doesn’t work. Check it, or ask for a new one.',
  invite_expired: 'That code has expired. Ask for a new one.',
  too_many_attempts: 'Too many tries. Wait an hour, then try again.',
  already_in_household: 'Leave this household first.',
  NO_ACCOUNT: 'Add a Google account to this phone first, in the phone’s Settings.',
};

/** Runs a sharing step, telling the person what went wrong in plain words. Cancelling says nothing. */
async function attempt(step: () => Promise<unknown>) {
  try {
    await step();
  } catch (e) {
    const code = e instanceof SharingError ? e.code : (e as { code?: string }).code;
    if (code === 'CANCELLED') return;
    Alert.alert(MESSAGES[code ?? ''] ?? 'Something went wrong. Try again.', __DEV__ ? String(code ?? e) : undefined);
  }
}

export function Sharing() {
  const s = useSharing();
  const [title, sub] =
    s.user && !s.household
      ? ['Signed in', 'Start sharing, or join a partner’s log.']
      : s.status === 'offline' && s.syncedAt
        ? ['Offline', `Last synced ${dateTime(s.syncedAt)}. Changes sync when the connection is back.`]
        : STATUS[s.status];
  return (
    <View style={{ paddingTop: 10 }}>
      <SectionHead title={title} sub={sub} />
      {!s.user ? <SignIn /> : s.household ? <Household /> : <NoHousehold replacesLog={s.logFromAnotherHousehold} />}
      {s.user && (
        <View style={{ paddingTop: 12 }}>
          <Hairline />
          {s.household && (
            <>
              <SettingsRow glyph="back" title="Leave household" onPress={confirmLeave} action />
              <SettingsRow glyph="trash" title="Delete shared log" value="For everyone" onPress={() => confirmDelete()} action />
            </>
          )}
          <SettingsRow glyph="close" title="Sign out" value={s.label ?? undefined} onPress={() => attempt(signOut)} action />
          <SettingsRow glyph="trash" title="Delete account" onPress={() => confirmDeleteAccount(!!s.household)} action last />
        </View>
      )}
    </View>
  );
}

function SignIn() {
  const dark = useColorScheme() === 'dark';
  const [url, setUrl] = useState(SERVER_URL);
  const [token, setToken] = useState('');
  return (
    <View style={{ gap: 8 }}>
      {Platform.OS === 'ios' && (
        // Apple's own button, as its guidelines ask: black on light, white on dark.
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={CORNER}
          style={{ height: 48 }}
          onPress={() => attempt(() => signInApple())}
        />
      )}
      {canSignInWithGoogle && (
        <LineButton onPress={() => attempt(() => signInGoogle())}>
          <ButtonLabel title="Sign in with Google" center />
        </LineButton>
      )}
      {__DEV__ && (
        // Debug builds: a session signed by a local Worker (README › The Expo app).
        <View style={{ gap: 4, paddingTop: 16 }}>
          <Hairline />
          <Text variant="footnote" weight={600} tone="secondary" style={{ paddingTop: 12 }}>
            Debug
          </Text>
          <TextField value={url} onChangeText={setUrl} placeholder="Server" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Server" />
          <TextField value={token} onChangeText={setToken} placeholder="Session token" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Session token" />
          <LineButton disabled={!url || !token} onPress={() => attempt(() => signInWithSession(url.trim(), token.trim()))}>
            <ButtonLabel title="Sign in with a session (debug)" center />
          </LineButton>
        </View>
      )}
    </View>
  );
}

/** Asks first when joining or starting a household would clear a log that came from another one. */
function confirmReplace(replacesLog: boolean, then: () => void) {
  if (!replacesLog) return then();
  Alert.alert(
    'Clear this phone’s log?',
    'This log came from a household you’re no longer in. The new household starts from its own log. Export it from Settings first to keep a copy.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear and continue', style: 'destructive', onPress: then },
    ],
  );
}

function NoHousehold({ replacesLog }: { replacesLog: boolean }) {
  const c = usePalette();
  const [code, setCode] = useState('');
  const parsed = parseInviteCode(code);
  return (
    <View style={{ gap: 8 }}>
      <LineButton look={{ kind: 'solid', color: c.ink }} onPress={() => confirmReplace(replacesLog, () => attempt(createHousehold))}>
        <ButtonLabel title="Start sharing this log" color={solid(c, c.ink).ink} center />
      </LineButton>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <TextField
            value={code}
            onChangeText={setCode}
            placeholder="Partner’s code, like ABC-234"
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel="Invite code"
          />
        </View>
        <LineButton compact disabled={!parsed} onPress={() => confirmReplace(replacesLog, () => attempt(() => joinHousehold(code)))}>
          <ButtonLabel title="Join" />
        </LineButton>
      </View>
    </View>
  );
}

function Household() {
  const c = usePalette();
  const [invite, setInvite] = useState<{ code: InviteCode; expiresAt: number } | null>(null);
  return (
    <View style={{ gap: 8 }}>
      {invite ? (
        <View style={{ gap: 6, paddingVertical: 8 }}>
          <Text variant="largeTitle" weight={600} figures selectable accessibilityLabel={`Invite code ${[...invite.code].join(' ')}`}>
            {formatInviteCode(invite.code)}
          </Text>
          <Text variant="footnote" tone="secondary">
            Your partner enters this in Sprig › Settings › Sharing. It works once, for 48 hours.
          </Text>
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            onPress={() => Share.share({ message: `Join our baby log in Sprig: Settings › Sharing, code ${formatInviteCode(invite.code)}` })}
          >
            <ButtonLabel title="Send code" glyph="share" color={solid(c, c.ink).ink} center />
          </LineButton>
        </View>
      ) : (
        <LineButton look={{ kind: 'solid', color: c.ink }} onPress={() => attempt(async () => setInvite(await createInvite()))}>
          <ButtonLabel title="Invite a partner" glyph="plus" color={solid(c, c.ink).ink} center />
        </LineButton>
      )}
    </View>
  );
}

function confirmLeave() {
  Alert.alert('Leave this household?', 'This phone stops sharing. Its log stays here.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Leave',
      onPress: () =>
        leaveHousehold().catch((e) => {
          // The last one in can't leave: the household would be left with no one to delete it.
          if (e instanceof SharingError && e.code === 'last_member') confirmDelete('You’re the only one in this household. ');
          else attempt(() => Promise.reject(e));
        }),
    },
  ]);
}

function confirmDeleteAccount(inHousehold: boolean) {
  Alert.alert(
    'Delete your account?',
    `${inHousehold ? 'You leave the household. If no one else is in it, its shared log is deleted from the server too. ' : ''}Sprig forgets your account and signs you out. It can’t be undone. The log on this phone stays.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => attempt(deleteAccount) },
    ],
  );
}

function confirmDelete(lead = '') {
  Alert.alert(
    'Delete the shared log?',
    `${lead}This deletes the household and its log from the server, for everyone in it. It can’t be undone. Each phone keeps its own copy until it’s deleted there.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete for everyone', style: 'destructive', onPress: () => attempt(deleteHousehold) },
    ],
  );
}
