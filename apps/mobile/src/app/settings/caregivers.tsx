// Settings › Sharing › Caregivers: links for someone who looks after the baby without the app or an account (a
// grandparent, a sitter). Each opens a page with the last two days and Log feed and Log diaper; what they log carries
// their name. Make one (it goes straight to the share sheet), send it again, renew it, or turn it off.
import { MAX_CAREGIVER_NAME } from '@sprig/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { MenuView } from '@react-native-menu/menu';
import { Alert, Share, View } from 'react-native';
import { useBabies, type Baby } from '../../data/babies';
import { SettingsPage } from '../../features/settings/Page';
import { TextField } from '../../features/editor/Form';
import {
  addCaregiver,
  caregivers,
  caregiverUrl,
  renewCaregiver,
  revokeCaregiver,
  type Caregiver,
} from '../../sync/caregivers';
import { SharingError, useSharing } from '../../sync/session';
import { ButtonLabel, Hairline, LineButton, Section, Segmented, useNow } from '../../ui/components';
import { Icon, solid, Text, usePalette, SPACE } from '../../ui/theme';
import { confirm } from '../../ui/confirm';

const day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

const MESSAGES: Record<string, string> = {
  network: 'Couldn’t reach the server. Try again when you’re online.',
  too_many_links: 'That’s as many links as a household can have. Turn one off first.',
  no_household: 'Start sharing first, in Settings › Sharing.',
  too_many_requests: 'Too many tries. Wait a few minutes, then try again.',
};

function complain(e: unknown) {
  const code = e instanceof SharingError ? e.code : '';
  Alert.alert(MESSAGES[code] ?? 'Something went wrong. Try again.', __DEV__ ? String(code || e) : undefined);
}

const babyName = (babies: Baby[], id: string | null) => babies.find((b) => b.id === id)?.name || 'the baby';

function send(link: Caregiver, babies: Baby[]) {
  if (!link.token) return;
  const name = babyName(babies, link.baby);
  void Share.share({
    message: `To log ${name}’s feeds and diapers in Sprig, no app needed: ${caregiverUrl(link.token)}\nIt works until ${day(link.expiresAt)}.`,
  });
}

export default function Caregivers() {
  const c = usePalette();
  const sharing = useSharing();
  const { babies, current } = useBabies();
  const [links, setLinks] = useState<Caregiver[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  const [baby, setBaby] = useState<string | null>(current.id);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!sharing.household) return;
    caregivers()
      .then((l) => {
        setLinks(l);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [sharing.household]);
  useFocusEffect(load);

  const make = async () => {
    setBusy(true);
    try {
      const link = await addCaregiver(name.trim(), baby);
      setName('');
      setLinks((l) => [link, ...(l ?? [])]);
      send(link, babies);
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  const act = async (step: () => Promise<unknown>) => {
    try {
      await step();
    } catch (e) {
      complain(e);
    }
    load();
  };

  const choose = (link: Caregiver, action: string) => {
    if (action === 'send') send(link, babies);
    if (action === 'renew') void act(() => renewCaregiver(link.id));
    if (action === 'revoke') confirmRevoke(link, () => act(() => revokeCaregiver(link.id)));
  };

  if (!sharing.household)
    return (
      <SettingsPage title="Caregivers">
        <Section>
          <Text variant="subheadline" tone="secondary">
            Start sharing first, in Settings › Sharing. A caregiver’s link reaches the household’s shared copy.
          </Text>
        </Section>
      </SettingsPage>
    );

  return (
    <SettingsPage
      title="Caregivers"
      intro="A link for someone who looks after the baby, like a grandparent or a sitter. They see the last two days and log feeds and diapers, with no app or account. Each link works for 30 days."
    >
      <Section title="New link">
        <View style={{ gap: SPACE.near }}>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="Their name, like Grandma"
            maxLength={MAX_CAREGIVER_NAME}
            autoCapitalize="words"
            accessibilityLabel="Caregiver’s name"
            returnKeyType="done"
          />
          {babies.length > 1 && (
            <Segmented
              label="Baby"
              value={baby ?? ''}
              onChange={(v) => setBaby(v === '' ? null : v)}
              options={babies.map((b) => ({
                value: b.id ?? '',
                title: b.name || 'Baby',
              }))}
            />
          )}
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            disabled={!name.trim() || busy}
            onPress={make}
            accessibilityHint="Then opens the share sheet to send it"
          >
            <ButtonLabel title="Make a link" glyph="share" color={solid(c, c.ink).ink} center />
          </LineButton>
          <Text variant="footnote" tone="secondary">
            What they log shows their name, in History and on the entry.
          </Text>
        </View>
      </Section>
      {(links?.length ?? 0) > 0 && (
        <Section title="Links" sub={`${links!.length} ${links!.length === 1 ? 'link' : 'links'}`}>
          {links!.map((link, i) => (
            <View key={link.id}>
              {i > 0 && <Hairline />}
              <LinkRow
                link={link}
                baby={babies.length > 1 ? babyName(babies, link.baby) : null}
                onChoose={(action) => choose(link, action)}
              />
            </View>
          ))}
        </Section>
      )}
      {failed && (
        <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.inset }}>
          Couldn’t load the links. Check the connection.
        </Text>
      )}
    </SettingsPage>
  );
}

/** A link, and its menu: Send (from the phone that made it), Renew, Turn off. */
function LinkRow({
  link,
  baby,
  onChoose,
}: {
  link: Caregiver;
  baby: string | null;
  onChoose: (action: string) => void;
}) {
  const c = usePalette();
  const live = link.expiresAt > useNow(60_000);
  const status = [
    live ? `Until ${day(link.expiresAt)}` : `Ended ${day(link.expiresAt)}`,
    baby,
    !link.token && live ? 'Made on another phone' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const actions = [
    ...(live && link.token ? [{ id: 'send', title: 'Send link' }] : []),
    { id: 'renew', title: live ? 'Renew for 30 days' : 'Turn back on for 30 days' },
    { id: 'revoke', title: 'Turn off', attributes: { destructive: true } },
  ];
  return (
    <MenuView title={link.name} actions={actions} onPressAction={({ nativeEvent }) => onChoose(nativeEvent.event)}>
      {/* A plain view: the menu takes the touch itself. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${link.name}, ${status}`}
        accessibilityHint={live && link.token ? 'Send, renew or turn off' : 'Renew or turn off'}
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
            {link.name}
          </Text>
          <Text variant="footnote" tone={live ? 'secondary' : 'tertiary'} figures>
            {status}
          </Text>
        </View>
        <Icon name="more" color={c.tertiary} />
      </View>
    </MenuView>
  );
}

function confirmRevoke(link: Caregiver, then: () => void) {
  confirm({
    title: `Turn off ${link.name}’s link?`,
    message: 'It stops working at once. What they logged stays.',
    action: 'Turn off link',
    onConfirm: then,
  });
}
