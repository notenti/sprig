// Settings › Sharing: share with a partner (how it works, sign in, start or join a household, invite), leave or
// delete it, delete the account. Sharing is optional: every step here can be skipped and the log works the same.
// An invite link (`/join/ABC-234`, src/app/join/[code].tsx) arrives here with its code; Welcome's Join with `join`.
import { formatInviteCode, parseInviteCode, type InviteCode } from '@sprig/shared';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Platform, Share, Switch, useColorScheme, View } from 'react-native';
import { canSignInWithGoogle } from '../../../modules/google-sign-in';
import { dateTime } from '../../data/format';
import { SERVER_URL } from '../../sync/config';
import { SITE_URL } from '../settings/about';
import { QrCode } from './QrCode';
import { ScanInvite } from './ScanInvite';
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
import { CORNER, Icon, solid, switchColors, Text, usePalette, SPACE, GLYPH_ROW_TEXT } from '../../ui/theme';
import { updateSettings, useSettings } from '../../data/settings';
import { TextField } from '../editor/Form';
import { GoogleSignInButton } from './GoogleSignInButton';

/** The state in a word or two (the heading), and what it means (the line under it). */
const STATUS = {
  off: ['Not shared', 'Everything stays on this phone. To share, you each sign in.'],
  connecting: ['Connecting', 'Reaching the household…'],
  synced: ['Shared', 'Up to date with everyone in the household.'],
  offline: ['Offline', 'Changes sync when the connection is back.'],
  removed: ['Not shared', 'No longer in this household. Everything stays on this phone.'],
} as const;

const MESSAGES: Record<string, string> = {
  network: 'Couldn’t reach the server. Try again when you’re online.',
  sign_in_failed: 'Sign-in didn’t work. Try again.',
  provider_disabled: 'This sign-in isn’t turned on yet.',
  invite_not_found: 'That code doesn’t work. Check it, or ask for a new one.',
  invite_expired: 'That code has expired. Ask for a new one.',
  too_many_attempts: 'Too many tries. Wait an hour, then try again.',
  too_many_requests: 'Too many tries. Wait a few minutes, then try again.',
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

type Invite = { code: InviteCode; expiresAt: number };

/** `code`: from an invite link, ready to join with. `join`: the person came to join, not to start. */
export function Sharing({ code, join }: { code?: InviteCode; join?: boolean }) {
  const s = useSharing();
  // Held here, so starting to share can go straight on to the invite.
  const [invite, setInvite] = useState<Invite | null>(null);
  // A link's code is only in the way if the phone was already sharing when it arrived, not once it has joined.
  const [sharingBefore] = useState(() => !!s.household);
  const joining = join || !!code;
  if (!s.user) return <SignIn code={code} joining={joining} />;
  const [title, sub] = !s.household
    ? [
        'Signed in',
        code
          ? 'Join your partner with their code.'
          : joining
            ? 'Scan the QR code on your partner’s phone, or enter its code.'
            : 'Start sharing, or join your partner.',
      ]
    : s.status === 'offline' && s.syncedAt
      ? ['Offline', `Last synced ${dateTime(s.syncedAt)}. Changes sync when the connection is back.`]
      : STATUS[s.status];
  return (
    <View style={{ paddingTop: SPACE.inset }}>
      <SectionHead title={title} sub={sub} />
      {s.household ? (
        <Household invite={invite} setInvite={setInvite} linkIgnored={!!code && sharingBefore} />
      ) : (
        <NoHousehold replacesLog={s.logFromAnotherHousehold} code={code} joining={joining} onStarted={setInvite} />
      )}
      {s.user && (
        <View style={{ paddingTop: SPACE.inset }}>
          <Hairline />
          {s.household && (
            <>
              <SettingsRow
                glyph="share"
                title="Caregivers"
                value="Links, no app needed"
                onPress={() => router.push('/settings/caregivers')}
              />
              <SettingsRow
                glyph="globe"
                title="Assistants"
                value="Claude and other AI"
                onPress={() => router.push('/settings/assistants')}
              />
              <WhoDidWhatRow />
              <SettingsRow glyph="back" title="Leave household" onPress={confirmLeave} action />
              <SettingsRow
                glyph="trash"
                title="Stop sharing"
                value="For everyone"
                onPress={() => confirmDelete()}
                action
              />
            </>
          )}
          <SettingsRow
            glyph="close"
            title="Sign out"
            value={s.label ?? undefined}
            onPress={() => attempt(signOut)}
            action
          />
          <SettingsRow
            glyph="trash"
            title="Delete account"
            onPress={() => confirmDeleteAccount(!!s.household)}
            action
            last
          />
        </View>
      )}
    </View>
  );
}

/** Turns on Who did what in History's Range: night feeds and diaper changes by who logged them. Off by default. */
function WhoDidWhatRow() {
  const c = usePalette();
  const { whoDidWhat } = useSettings();
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 56,
          paddingVertical: SPACE.near,
        }}
      >
        <Icon name="history" role="lead" color={c.ink} />
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={500}>
            Who did what
          </Text>
          <Text variant="footnote" tone="secondary">
            Night feeds and diapers, in History
          </Text>
        </View>
        <Switch
          accessibilityLabel="Who did what in History"
          value={whoDidWhat}
          onValueChange={(on) => updateSettings({ whoDidWhat: on })}
          {...switchColors(c, whoDidWhat)}
        />
      </View>
      <Hairline inset={GLYPH_ROW_TEXT} />
    </>
  );
}

/** One numbered line of How it works. */
function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.inset }}>
      <Text weight={600} tone="tertiary" figures style={{ width: 14 }}>
        {n}
      </Text>
      <Text style={{ flex: 1 }}>{children}</Text>
    </View>
  );
}

/** Signed out: why and how to share first, then signing in as its first step. */
function SignIn({ code, joining }: { code?: InviteCode; joining: boolean }) {
  return (
    <View style={{ paddingTop: SPACE.inset, gap: SPACE.group }}>
      {code ? (
        <View style={{ marginBottom: -SPACE.inset }}>
          <SectionHead title="Join your partner" sub={`Sign in to join with code ${formatInviteCode(code)}.`} />
        </View>
      ) : (
        <View>
          <SectionHead title="How it works" />
          <View style={{ gap: SPACE.near }}>
            <Step n={1}>You each sign in with {PROVIDERS}. Sprig doesn’t keep your name or email.</Step>
            <Step n={2}>
              {joining
                ? 'Your partner starts sharing and sends you an invite.'
                : 'One of you starts sharing and sends the other an invite.'}
            </Step>
            <Step n={3}>Scan its QR code, open its link or enter its code, and you’re both in.</Step>
          </View>
        </View>
      )}
      <SignInButtons />
      <Text variant="footnote" tone="secondary">
        Everything stays on this phone too, and you can stop sharing at any time.
      </Text>
      <DebugSignIn />
    </View>
  );
}

/** The accounts this phone can sign in with, as How it works names them. */
const PROVIDERS = Platform.OS === 'ios' ? (canSignInWithGoogle ? 'Apple or Google' : 'Apple') : 'Google';

function SignInButtons() {
  const dark = useColorScheme() === 'dark';
  return (
    <View style={{ gap: SPACE.near }}>
      {Platform.OS === 'ios' && (
        // Apple's own button, as its guidelines ask: black on light, white on dark.
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={
            dark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={CORNER}
          style={{ height: 48 }}
          onPress={() => attempt(() => signInApple())}
        />
      )}
      {canSignInWithGoogle && <GoogleSignInButton onPress={() => attempt(() => signInGoogle())} />}
    </View>
  );
}

/** Debug builds: a session signed by a local Worker (README › The Expo app). */
function DebugSignIn() {
  const [url, setUrl] = useState(SERVER_URL);
  const [token, setToken] = useState('');
  if (!__DEV__) return null;
  return (
    <View style={{ gap: SPACE.part, paddingTop: SPACE.group }}>
      <Hairline />
      <Text variant="footnote" weight={600} tone="secondary" style={{ paddingTop: SPACE.inset }}>
        Debug
      </Text>
      <TextField
        value={url}
        onChangeText={setUrl}
        placeholder="Server"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Server"
      />
      <TextField
        value={token}
        onChangeText={setToken}
        placeholder="Session token"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Session token"
      />
      <LineButton disabled={!url || !token} onPress={() => attempt(() => signInWithSession(url.trim(), token.trim()))}>
        <ButtonLabel title="Sign in with a session (debug)" center />
      </LineButton>
    </View>
  );
}

/** Asks first when joining or starting a household would clear a log that came from another one. */
function confirmReplace(replacesLog: boolean, then: () => void) {
  if (!replacesLog) return then();
  Alert.alert(
    'Clear this phone?',
    'What’s on this phone came from a household you’re no longer in. The new household starts from its own entries. Export from Settings first to keep a copy.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear and continue', style: 'destructive', onPress: then },
    ],
  );
}

function NoHousehold({
  replacesLog,
  code: linkCode,
  joining,
  onStarted,
}: {
  replacesLog: boolean;
  code?: InviteCode;
  joining: boolean;
  onStarted: (invite: Invite) => void;
}) {
  const c = usePalette();
  const [code, setCode] = useState(linkCode ? formatInviteCode(linkCode) : '');
  const parsed = parseInviteCode(code);
  const start = () =>
    confirmReplace(replacesLog, () =>
      attempt(async () => {
        await createHousehold();
        onStarted(await createInvite());
      }),
    );
  const joinWith = (typed: string) => confirmReplace(replacesLog, () => attempt(() => joinHousehold(typed)));
  const joinNow = () => joinWith(code);
  // A scanned invite joins at once: scanning it was the tap.
  const scanned = (c: InviteCode) => {
    setCode(formatInviteCode(c));
    joinWith(c);
  };
  const solidInk = { kind: 'solid', color: c.ink } as const;
  const codeField = (
    <TextField
      value={code}
      onChangeText={setCode}
      placeholder="Partner’s code, like ABC-234"
      autoCapitalize="characters"
      autoCorrect={false}
      accessibilityLabel="Invite code"
    />
  );
  // Came to join: the code and Join lead, and starting a household of one's own is the quiet way out.
  if (joining)
    return (
      <View style={{ gap: SPACE.near }}>
        <ScanInvite onCode={scanned} solid={!code} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
          <View style={{ flex: 1 }}>{codeField}</View>
          <LineButton compact look={code ? solidInk : undefined} disabled={!parsed} onPress={joinNow}>
            <ButtonLabel title="Join" color={code ? solid(c, c.ink).ink : undefined} />
          </LineButton>
        </View>
        <LineButton onPress={start} style={{ marginTop: SPACE.near }}>
          <ButtonLabel title="Start sharing instead" center />
        </LineButton>
      </View>
    );
  return (
    <View style={{ gap: SPACE.near }}>
      <LineButton look={solidInk} onPress={start} accessibilityHint="Then sends your partner an invite">
        <ButtonLabel title="Start sharing" color={solid(c, c.ink).ink} center />
      </LineButton>
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
        Or join your partner: scan the QR code on their phone, or enter its code.
      </Text>
      <ScanInvite onCode={scanned} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        <View style={{ flex: 1 }}>{codeField}</View>
        <LineButton compact disabled={!parsed} onPress={joinNow}>
          <ButtonLabel title="Join" />
        </LineButton>
      </View>
    </View>
  );
}

/** The link alone, for the QR code: null without a website to hand it over. */
const inviteLink = (code: InviteCode) => (SITE_URL ? `${SITE_URL}/join/${formatInviteCode(code)}` : null);

/** The link a partner opens to join (the website hands it to Sprig), with the code to type as well. */
function inviteMessage(code: InviteCode) {
  const typed = formatInviteCode(code);
  return SITE_URL
    ? `Join me in Sprig: ${SITE_URL}/join/${typed}\nOr enter ${typed} in Sprig › Settings › Sharing.`
    : `Join me in Sprig: enter ${typed} in Settings › Sharing.`;
}

function Household({
  invite,
  setInvite,
  linkIgnored,
}: {
  invite: Invite | null;
  setInvite: (i: Invite) => void;
  linkIgnored: boolean;
}) {
  const c = usePalette();
  const link = invite ? inviteLink(invite.code) : null;
  return (
    <View style={{ gap: SPACE.near }}>
      {linkIgnored && !invite && (
        <Text variant="footnote" tone="secondary">
          This phone is already sharing. To join another household, leave this one first.
        </Text>
      )}
      {invite ? (
        <View style={{ gap: SPACE.near, paddingVertical: SPACE.near }}>
          {link && (
            <View style={{ alignItems: 'center', paddingBottom: SPACE.near }}>
              <QrCode
                value={link}
                size={220}
                label={`QR code of the invite link, code ${formatInviteCode(invite.code)}`}
              />
            </View>
          )}
          <Text
            variant="largeTitle"
            weight={600}
            figures
            selectable
            style={{ textAlign: 'center' }}
            accessibilityLabel={`Invite code ${[...invite.code].join(' ')}`}
          >
            {formatInviteCode(invite.code)}
          </Text>
          <Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
            {link
              ? 'Your partner scans this with their phone’s camera, or you send them the link. Or they enter the code in Sprig.'
              : 'Your partner enters the code in Sprig.'}{' '}
            It works once, for 48 hours.
          </Text>
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            onPress={() => Share.share({ message: inviteMessage(invite.code) })}
          >
            <ButtonLabel title="Send link" glyph="share" color={solid(c, c.ink).ink} center />
          </LineButton>
        </View>
      ) : (
        <LineButton
          look={{ kind: 'solid', color: c.ink }}
          onPress={() => attempt(async () => setInvite(await createInvite()))}
        >
          <ButtonLabel title="Invite a partner" glyph="plus" color={solid(c, c.ink).ink} center />
        </LineButton>
      )}
    </View>
  );
}

function confirmLeave() {
  Alert.alert('Leave this household?', 'This phone stops sharing. Everything on it stays.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Leave',
      onPress: () =>
        leaveHousehold().catch((e) => {
          // The last one in can't leave: the household would be left with no one to delete it.
          if (e instanceof SharingError && e.code === 'last_member')
            confirmDelete('You’re the only one in this household. ');
          else void attempt(() => Promise.reject(e));
        }),
    },
  ]);
}

function confirmDeleteAccount(inHousehold: boolean) {
  Alert.alert(
    'Delete your account?',
    `${inHousehold ? 'You leave the household. If no one else is in it, its shared copy is deleted from the server too. ' : ''}Sprig forgets your account and signs you out. It can’t be undone. Everything on this phone stays.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete account',
        style: 'destructive',
        onPress: () => attempt(deleteAccount),
      },
    ],
  );
}

function confirmDelete(lead = '') {
  Alert.alert(
    'Stop sharing for everyone?',
    `${lead}This deletes the household and its shared copy from the server, for everyone in it. It can’t be undone. Each phone keeps everything logged so far.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop for everyone',
        style: 'destructive',
        onPress: () => attempt(deleteHousehold),
      },
    ],
  );
}
