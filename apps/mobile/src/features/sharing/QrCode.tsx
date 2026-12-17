// A QR code of the invite link, for a partner standing next to you: their phone's own camera opens the link, and the
// website hands it to Sprig (src/app/join/[code].tsx), as if they'd tapped it. Always dark on white, in every theme,
// with the white margin around it that cameras need.
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { light } from '../../ui/palette';

/** The quiet zone around the code, in modules: four, as the standard asks. */
const MARGIN = 4;

export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < count; r++)
      for (let col = 0; col < count; col++) if (qr.isDark(r, col)) path += `M${col + MARGIN} ${r + MARGIN}h1v1h-1z`;
    return { d: path, n: count + 2 * MARGIN };
  }, [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
        <Rect width={n} height={n} rx={2} fill={light.paper} />
        <Path d={d} fill={light.ink} />
      </Svg>
    </View>
  );
}
