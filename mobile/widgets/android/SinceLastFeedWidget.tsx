import React from 'react';
import { FlexWidget, TextWidget, type HexColor, type WidgetRepresentation } from 'react-native-android-widget';
import { nextSide, type FeedState } from './state';

export const WIDGET_NAME = 'SinceLastFeed';
export const LOG_DIAPER = 'LOG_DIAPER';

type Palette = Record<'paper' | 'ink' | 'stone' | 'wash' | 'moss' | 'pine' | 'amber', HexColor>;

// From Shared/Theme.swift.
const palettes: Record<'light' | 'dark', Palette> = {
  light: { paper: '#FFFFFF', ink: '#2F2D29', stone: '#B2ADA3', wash: '#F1EFE8', moss: '#4E6B43', pine: '#2F6B5D', amber: '#C07A2B' },
  dark: { paper: '#151515', ink: '#ECE9E1', stone: '#6F6B63', wash: '#292826', moss: '#93B285', pine: '#7DBDAB', amber: '#E2A45C' },
};

function elapsed(since: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - since) / 60000));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function clock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function SinceLastFeed({ state, now, c }: { state: FeedState; now: number; c: Palette }) {
  const side = nextSide(state);
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: c.paper,
        borderRadius: 20,
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text="Since last feed" style={{ fontSize: 13, color: c.stone }} />
        <TextWidget
          text={state.lastFeedAt ? elapsed(state.lastFeedAt, now) : 'No feeds yet'}
          style={{ fontSize: 30, fontWeight: '600', color: c.ink }}
        />
        <TextWidget
          text={side === 'left' ? 'Next: left' : 'Next: right'}
          style={{ fontSize: 15, fontWeight: '600', color: side === 'left' ? c.pine : c.amber }}
        />
        <TextWidget
          text={state.lastDiaperAt ? `Diaper logged ${clock(state.lastDiaperAt)}` : ' '}
          style={{ fontSize: 12, color: c.stone }}
        />
      </FlexWidget>
      <FlexWidget
        clickAction={LOG_DIAPER}
        accessibilityLabel="Log diaper"
        style={{
          width: 'match_parent',
          backgroundColor: c.wash,
          borderRadius: 12,
          paddingVertical: 10,
          alignItems: 'center',
        }}
      >
        <TextWidget text="Log diaper" style={{ fontSize: 15, fontWeight: '600', color: c.moss }} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderSinceLastFeed(state: FeedState, now = Date.now()): WidgetRepresentation {
  return {
    light: <SinceLastFeed state={state} now={now} c={palettes.light} />,
    dark: <SinceLastFeed state={state} now={now} c={palettes.dark} />,
  };
}
