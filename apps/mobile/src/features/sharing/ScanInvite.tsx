// Scanning a partner's invite QR code inside Sprig: the camera unfolds in place under its button, and the first invite
// it sees joins. The code is the invite link (QrCode.tsx); a bare code like ABC-234 works too.
import { parseInviteCode, type InviteCode } from '@sprig/shared';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { ButtonLabel, LineButton } from '../../ui/components';
import { CORNER, solid, SPACE, Text, usePalette } from '../../ui/theme';
import { Roll, Unfold } from '../../ui/unfold';

/** The invite code in a scanned QR code: the last part of an invite link (`…/join/ABC-234`), or the code alone. */
export function scannedInvite(data: string): InviteCode | undefined {
  const match = /\/join\/([^/?#]+)\/?(?:[?#].*)?$/.exec(data.trim());
  return parseInviteCode(match ? decodeURIComponent(match[1]) : data);
}

/** `solid`: scanning is the screen's main tap (came to join, no code typed yet). */
export function ScanInvite({ onCode, solid: main }: { onCode: (code: InviteCode) => void; solid?: boolean }) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const [permission, ask] = useCameraPermissions();
  const [wrong, setWrong] = useState(false);
  // The camera reports the same code many times a second: hand on the first.
  const done = useRef(false);
  const toggle = async () => {
    if (open) return setOpen(false);
    done.current = false;
    setWrong(false);
    if (!permission?.granted) {
      const now = await ask();
      if (!now.granted) return now.canAskAgain ? undefined : setOpen(true);
    }
    setOpen(true);
  };
  const denied = permission && !permission.granted && !permission.canAskAgain;
  return (
    <View>
      <LineButton
        look={main && !open ? { kind: 'solid', color: c.ink } : undefined}
        onPress={toggle}
        accessibilityLabel={open ? 'Stop scanning' : 'Scan QR code'}
        accessibilityState={{ expanded: open }}
        accessibilityHint="Scans the code on your partner’s phone"
      >
        <Roll
          index={open ? 1 : 0}
          items={[
            <ButtonLabel
              key="scan"
              title="Scan QR code"
              center
              color={main && !open ? solid(c, c.ink).ink : undefined}
            />,
            <ButtonLabel key="stop" title="Stop scanning" center />,
          ]}
        />
      </LineButton>
      <Unfold open={open}>
        <View style={{ paddingTop: SPACE.near, gap: SPACE.near }}>
          {denied ? (
            <>
              <Text variant="footnote" tone="secondary">
                Sprig can’t use the camera. Turn it on in the phone’s Settings, or enter the code instead.
              </Text>
              <LineButton onPress={() => Linking.openSettings()}>
                <ButtonLabel title="Open Settings" center />
              </LineButton>
            </>
          ) : (
            open &&
            permission?.granted && (
              <>
                <View style={{ aspectRatio: 1, borderRadius: CORNER, overflow: 'hidden' }}>
                  <CameraView
                    style={{ flex: 1 }}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={({ data }) => {
                      if (done.current) return;
                      const code = scannedInvite(data);
                      if (!code) return setWrong(true);
                      done.current = true;
                      setOpen(false);
                      onCode(code);
                    }}
                  />
                </View>
                <Text variant="footnote" tone="secondary">
                  {wrong
                    ? 'That isn’t a Sprig invite. Scan the code on your partner’s phone.'
                    : 'Point the camera at the code on your partner’s phone.'}
                </Text>
              </>
            )
          )}
        </View>
      </Unfold>
    </View>
  );
}
