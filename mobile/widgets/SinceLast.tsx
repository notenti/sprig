import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  containerBackground,
  controlSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

// SPIKE: the small "Since last" widget written in TypeScript with expo-widgets, next to the
// SwiftUI copy in targets/widget. The function below is serialized to a string at build time and
// runs in JavaScriptCore inside the widget extension: no imports, hooks or module constants.

export type Side = 'left' | 'right';

export type SinceLastProps = {
  nextSide: Side;
  /** ms since 1970. Left out, not null: props are stored in UserDefaults, which rejects null. */
  lastFeedStart?: number;
  lastFeedRuns: { side: Side; seconds: number }[];
  todayPee: number;
  /** Outbox: pees logged on the widget (ms since 1970) that the app hasn't imported yet. */
  pendingPee: number[];
};

const SinceLast = (props: SinceLastProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const pine = dark ? '#7DBDAB' : '#2F6B5D';
  const amber = dark ? '#E2A45C' : '#C07A2B';
  const rain = dark ? '#82B2D8' : '#3F7BAA';
  const ink = dark ? '#ECE9E1' : '#2F2D29';
  const paper = dark ? '#151515' : '#FFFFFF';
  const secondary = dark ? '#98989F' : '#8A8A8E';
  const sideName = (side: Side) => (side === 'left' ? 'Left' : 'Right');
  const sideColor = (side: Side) => (side === 'left' ? pine : amber);
  const duration = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`);
  const allo = (cut: string, size: number, textStyle: 'headline' | 'caption') =>
    font({ family: `AlloVariable-${cut}`, size, textStyle });

  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }),
        containerBackground(paper, 'widget'),
      ]}>
      <Text modifiers={[allo('SemiBold', 17, 'headline')]}>
        <Text modifiers={[foregroundStyle(secondary)]}>Start </Text>
        <Text modifiers={[foregroundStyle(sideColor(props.nextSide))]}>{sideName(props.nextSide)}</Text>
      </Text>
      {props.lastFeedRuns.length > 0 ? (
        <Text modifiers={[allo('Medium', 12, 'caption'), lineLimit(1), minimumScaleFactor(0.7)]}>
          {props.lastFeedRuns.map((run, i) => (
            <Text key={i}>
              <Text modifiers={[foregroundStyle(secondary)]}>{i === 0 ? '' : i === 1 ? ', then ' : ', '}</Text>
              <Text modifiers={[foregroundStyle(sideColor(run.side))]}>
                {`${sideName(run.side)} ${duration(run.seconds)}`}
              </Text>
            </Text>
          ))}
        </Text>
      ) : null}
      {props.lastFeedStart != null ? (
        <Text modifiers={[allo('Regular', 12, 'caption'), foregroundStyle(secondary), lineLimit(1)]}>
          <Text>Fed </Text>
          <Text date={new Date(props.lastFeedStart)} dateStyle="relative" />
          <Text> ago</Text>
        </Text>
      ) : (
        <Text modifiers={[allo('Regular', 12, 'caption'), foregroundStyle(secondary)]}>No feeds yet</Text>
      )}
      <Spacer />
      <HStack spacing={8}>
        <Button
          label="Log pee"
          systemImage="drop.fill"
          target="logPee"
          modifiers={[buttonStyle('bordered'), controlSize('small'), tint(rain), allo('Medium', 12, 'caption')]}
          onPress={() => ({
            pendingPee: [...props.pendingPee, Date.now()],
            todayPee: props.todayPee + 1,
          })}
        />
        <Text modifiers={[allo('Regular', 12, 'caption'), foregroundStyle(ink)]}>{`${props.todayPee}`}</Text>
      </HStack>
    </VStack>
  );
};

export const emptySinceLast: SinceLastProps = {
  nextSide: 'left',
  lastFeedRuns: [],
  todayPee: 0,
  pendingPee: [],
};

export default createWidget('SinceLast', SinceLast, emptySinceLast);
