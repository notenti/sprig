import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  controlSize,
  font,
  foregroundStyle,
  monospacedDigit,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

// SPIKE: the nursing Live Activity with side buttons. Buttons in a Live Activity only send an
// event to the app (ExpoWidgets' LiveActivityUserInteraction); the app must update the activity.

export type NursingProps = {
  side: 'left' | 'right';
  /** ms since 1970 when the current side started. */
  sideStartedAt: number;
};

const NursingActivity = (props: NursingProps, env: LiveActivityEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const pine = dark ? '#7DBDAB' : '#2F6B5D';
  const amber = dark ? '#E2A45C' : '#C07A2B';
  const moss = dark ? '#93B285' : '#4E6B43';
  const color = props.side === 'left' ? pine : amber;
  const name = props.side === 'left' ? 'Left' : 'Right';
  const other = props.side === 'left' ? 'Right' : 'Left';
  const timer = (size: number) => (
    <Text
      timerInterval={{ lower: new Date(props.sideStartedAt), upper: new Date(props.sideStartedAt + 8 * 3600 * 1000) }}
      countsDown={false}
      modifiers={[font({ family: 'AlloVariable-DisplaySemiBold', size }), monospacedDigit(), foregroundStyle(color)]}
    />
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 })]}>
        <HStack>
          <Text modifiers={[font({ family: 'AlloVariable-SemiBold', size: 15 }), foregroundStyle(color)]}>{`On ${name}`}</Text>
          <Spacer />
          {timer(28)}
        </HStack>
        <HStack spacing={8}>
          <Button
            label={`Switch to ${other}`}
            target="switch"
            modifiers={[buttonStyle('bordered'), controlSize('regular'), tint(color)]}
          />
          <Button label="Done" target="done" modifiers={[buttonStyle('bordered'), controlSize('regular'), tint(moss)]} />
        </HStack>
      </VStack>
    ),
    compactLeading: <Text modifiers={[foregroundStyle(color)]}>{name}</Text>,
    compactTrailing: timer(14),
    minimal: <Text modifiers={[foregroundStyle(color)]}>{name.slice(0, 1)}</Text>,
    expandedLeading: <Text modifiers={[foregroundStyle(color)]}>{`On ${name}`}</Text>,
    expandedTrailing: timer(20),
    expandedBottom: (
      <HStack spacing={8}>
        <Button label={`Switch to ${other}`} target="switch" modifiers={[buttonStyle('bordered'), tint(color)]} />
        <Button label="Done" target="done" modifiers={[buttonStyle('bordered'), tint(moss)]} />
      </HStack>
    ),
  };
};

export default createLiveActivity('NursingActivity', NursingActivity);
