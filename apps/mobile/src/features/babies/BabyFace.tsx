// A baby's face (src/data/face.ts), drawn round at `size` in this palette (light, dark or Midnight).
import { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { type Face } from '../../data/face';
import { usePalette } from '../../ui/theme';
import { faceSvg } from './faceArt';

export function BabyFace({ face, size }: { face: Face; size: number }) {
  const c = usePalette();
  const xml = useMemo(() => faceSvg(face, c), [face, c]);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}
    >
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
