// Settings › Assistants: connect an AI assistant (Claude, or any MCP client) to the household. The parent adds Sprig's
// address to the assistant; its sign-in page shows a code; they type it here, see what's asking, and allow it, with
// Log entries on or off. Connected assistants are listed with Disconnect. An assistant acts as the parent who allowed
// it: what it logs is theirs; it can fix an entry's times and amounts but never delete anyone's (only undo its own).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MenuView } from '@react-native-menu/menu';
import { Alert, AppState, Share, View } from 'react-native';
import { useBabies } from '../../data/babies';
import { TextField } from '../../features/editor/Form';
import { SettingsPage } from '../../features/settings/Page';
import {
  allowAssistant,
  assistants,
  checkAssistant,
  disconnectAssistant,
  mcpUrl,
  type Assistant,
  type AssistantRequest,
} from '../../sync/assistants';
import { SharingError, useSharing } from '../../sync/session';
import { ButtonLabel, Hairline, LineButton, Section, Segmented } from '../../ui/components';
import { Icon, solid, Text, usePalette, SPACE } from '../../ui/theme';
import { confirm } from '../../ui/confirm';

const day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

const MESSAGES: Record<string, string> = {
  network: 'Couldn’t reach the server. Try again when you’re online.',
  code_not_found:
    'That code didn’t match. Check it, or start connecting again in your assistant: codes last 10 minutes.',
  too_many_attempts: 'Too many wrong codes. Wait an hour, then try again.',
  no_household: 'Start sharing first, in Settings › Sharing.',
  too_many_requests: 'Too many tries. Wait a few minutes, then try again.',
};

function complain(e: unknown) {
  const code = e instanceof SharingError ? e.code : '';
  Alert.alert(MESSAGES[code] ?? 'Something went wrong. Try again.', __DEV__ ? String(code || e) : undefined);
}

type Access = 'log' | 'read';
const SCOPES = { log: ['sprig:read', 'sprig:log'], read: ['sprig:read'] } as const;
const accessOf = (a: Assistant) => (a.scopes.includes('sprig:log') ? 'Sees and logs' : 'Sees only');

export default function Assistants() {
  const c = usePalette();
  const sharing = useSharing();
  const { current } = useBabies();
  const baby = current.name || 'the baby';
  const [list, setList] = useState<Assistant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState('');
  const [asking, setAsking] = useState<AssistantRequest | null>(null);
  const [access, setAccess] = useState<Access>('log');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!sharing.household) return;
    assistants()
      .then((l) => {
        setList(l);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [sharing.household]);
  useFocusEffect(load);
  // Coming back from the assistant (another app or the browser) shows what it finished connecting meanwhile.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => sub.remove();
  }, [load]);
  const later = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => later.current.forEach(clearTimeout), []);

  const run = async (step: () => Promise<void>) => {
    setBusy(true);
    try {
      await step();
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  const check = () =>
    run(async () => {
      const found = await checkAssistant(code);
      setAccess(found.scopes.includes('sprig:log') ? 'log' : 'read');
      setAsking(found);
    });

  const allow = () =>
    run(async () => {
      await allowAssistant(code, [...SCOPES[access]]);
      setAsking(null);
      setCode('');
      Alert.alert('Allowed', 'Go back to your assistant: it finishes connecting by itself.');
      // The assistant finishes on its own page a little later: look again a few times, and on coming back to the app.
      later.current.forEach(clearTimeout);
      later.current = [4, 10, 20, 40].map((s) => setTimeout(load, s * 1000));
    });

  if (!sharing.household)
    return (
      <SettingsPage title="Assistants">
        <Section>
          <Text variant="subheadline" tone="secondary">
            Start sharing first, in Settings › Sharing. An assistant reaches the household’s shared copy.
          </Text>
        </Section>
      </SettingsPage>
    );

  return (
    <SettingsPage
      title="Assistants"
      intro={`Let an AI assistant, like Claude, answer questions about ${baby} and log entries for you. It acts as you, in this household.`}
    >
      {asking ? (
        <Section title={`Connect ${asking.name}?`}>
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              {asking.domain
                ? `From ${asking.domain}. Access goes to ${asking.redirectHost}.`
                : `It named itself, so the name isn’t verified. Access goes to ${asking.redirectHost}.`}
            </Text>
            {asking.local && (
              <Text variant="subheadline" weight={600}>
                This is an app on a computer. Allow it only if you just started connecting from it.
              </Text>
            )}
            <Segmented
              label="What it can do"
              value={access}
              onChange={setAccess}
              options={[
                { value: 'log', title: 'See and log' },
                { value: 'read', title: 'See only' },
              ]}
            />
            <LineButton look={{ kind: 'solid', color: c.ink }} disabled={busy} onPress={allow}>
              <ButtonLabel title="Allow" glyph="check" color={solid(c, c.ink).ink} center />
            </LineButton>
            <LineButton onPress={() => setAsking(null)}>
              <ButtonLabel title="Cancel" center />
            </LineButton>
            <Text variant="footnote" tone="secondary">
              What it reads goes to the company behind the assistant. It can fix a time or amount, but never delete what
              anyone logged.
            </Text>
          </View>
        </Section>
      ) : (
        <Section title="Connect an assistant">
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              In your assistant, add a custom connector with this address. Its sign-in page shows a code.
            </Text>
            <Text variant="subheadline" weight={600} selectable>
              {mcpUrl()}
            </Text>
            <LineButton onPress={() => void Share.share({ message: mcpUrl() })}>
              <ButtonLabel title="Send address" glyph="share" center />
            </LineButton>
            <TextField
              value={code}
              onChangeText={setCode}
              placeholder="Code, like ABC-234"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={9}
              accessibilityLabel="Code from your assistant"
              returnKeyType="done"
              onSubmitEditing={() => code.trim() && void check()}
            />
            <LineButton look={{ kind: 'solid', color: c.ink }} disabled={!code.trim() || busy} onPress={check}>
              <ButtonLabel title="Continue" color={solid(c, c.ink).ink} center />
            </LineButton>
          </View>
        </Section>
      )}
      {(list?.length ?? 0) > 0 && (
        <Section title="Connected" sub={`${list!.length} ${list!.length === 1 ? 'assistant' : 'assistants'}`}>
          {list!.map((a, i) => (
            <View key={a.id}>
              {i > 0 && <Hairline />}
              <AssistantRow
                assistant={a}
                onDisconnect={() =>
                  confirmDisconnect(a, () =>
                    run(async () => {
                      await disconnectAssistant(a.id);
                      load();
                    }),
                  )
                }
              />
            </View>
          ))}
        </Section>
      )}
      {failed && (
        <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.inset }}>
          Couldn’t load your assistants. Check the connection.
        </Text>
      )}
    </SettingsPage>
  );
}

function AssistantRow({ assistant, onDisconnect }: { assistant: Assistant; onDisconnect: () => void }) {
  const c = usePalette();
  const status = [accessOf(assistant), `Since ${day(assistant.connectedAt)}`, assistant.domain]
    .filter(Boolean)
    .join(' · ');
  return (
    <MenuView
      title={assistant.name}
      actions={[{ id: 'disconnect', title: 'Disconnect', attributes: { destructive: true } }]}
      onPressAction={({ nativeEvent }) => nativeEvent.event === 'disconnect' && onDisconnect()}
    >
      {/* A plain view: the menu takes the touch itself. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${assistant.name}, ${status}`}
        accessibilityHint="Disconnect"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 56,
          paddingVertical: SPACE.inset,
        }}
      >
        <View style={{ flex: 1, gap: SPACE.part }}>
          <Text variant="subheadline" weight={600}>
            {assistant.name}
          </Text>
          <Text variant="footnote" tone="secondary" figures>
            {status}
          </Text>
        </View>
        <Icon name="more" color={c.tertiary} />
      </View>
    </MenuView>
  );
}

function confirmDisconnect(a: Assistant, then: () => void) {
  confirm({
    title: `Disconnect ${a.name}?`,
    message: 'It stops working at once. What it logged stays.',
    action: `Disconnect ${a.name}`,
    onConfirm: then,
  });
}
