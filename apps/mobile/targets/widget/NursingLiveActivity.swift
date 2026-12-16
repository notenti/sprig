// The nursing Live Activity. The app starts, updates and ends the activity
// (modules/live-activity); its buttons are LiveActivityIntents that run in the app
// (plugins/app-intents/LiveActivityIntents.swift).

import ActivityKit
import WidgetKit
import SwiftUI
import AppIntents

struct NursingLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NursingActivityAttributes.self) { context in
            // Midnight as of each update (a tap, a pause): the activity isn't redrawn on the hour.
            let midnight = Midnight.isOn()
            NursingLockScreenView(state: context.state)
                .padding(Space.group)
                .font(.allo(.body))
                .midnight(midnight)
                .activityBackgroundTint(midnight ? Theme.midnightPaper : nil)
                .activitySystemActionForegroundColor(Theme.ink)
        } dynamicIsland: { context in
            let state = context.state
            let midnight = Midnight.isOn()
            let current = state.runningSide ?? state.lastSide ?? .left
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    NursingSideButton(side: .left, state: state).frame(width: 84, height: 54).midnight(midnight)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    NursingSideButton(side: .right, state: state).frame(width: 84, height: 54).midnight(midnight)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 0) {
                        FeedingHeading(state: state).midnight(midnight)
                        TotalTimerText(state: state).font(.allo(.title3, .semibold)).multilineTextAlignment(.center)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    DoneTileButton().frame(height: 44).padding(.top, Space.near).midnight(midnight)
                }
            } compactLeading: {
                // The side in use, by name and color; its own time sits across the island.
                HStack(spacing: Space.part) {
                    SideDot(side: current, size: 20)
                    Text(current.name).font(.allo(.caption, .semibold))
                }
                .foregroundStyle(Theme.color(current))
                .opacity(state.isPaused ? 0.5 : 1)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(state.feedingLabel)
            } compactTrailing: {
                // A timer Text claims all the width it's offered: a fixed frame keeps the island
                // snug and still fits an hour or more ("1:02:03").
                SideTimerText(side: current, state: state, detail: .minutes)
                    .font(.allo(.caption, .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .foregroundStyle(state.isPaused ? Color.secondary : Theme.color(current))
                    .multilineTextAlignment(.trailing)
                    .frame(width: 52, alignment: .trailing)
            } minimal: {
                // Shown when another app's Live Activity shares the island: still the side's time.
                SideTimerText(side: current, state: state, detail: .minutes)
                    .font(.allo(size: 11, .semibold))
                    .minimumScaleFactor(0.7)
                    .foregroundStyle(state.isPaused ? Color.secondary : Theme.color(current))
                    .multilineTextAlignment(.center)
            }
            .keylineTint(Theme.live)
        }
    }
}

struct NursingLockScreenView: View {
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        VStack(spacing: Space.inset) {
            HStack(alignment: .center) {
                // 0, a step under the app's `part`: the Lock Screen gives a Live Activity at most 160 pt, and with
                // `part` the banner came to 162, so iOS would cut its tiles.
                VStack(alignment: .leading, spacing: 0) {
                    FeedingHeading(state: state)
                    TotalTimerText(state: state)
                        .font(Theme.figure(34))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                Spacer()
            }
            HStack(spacing: Space.near) {
                NursingSideButton(side: .left, state: state)
                NursingSideButton(side: .right, state: state)
                DoneTileButton()
            }
            .frame(height: 58)
        }
    }
}

#Preview("Live Activity", as: .content, using: NursingActivityAttributes(startedAt: .now)) {
    NursingLiveActivity()
} contentStates: {
    NursingActivityAttributes.ContentState(runningSide: .left, runningSince: .now.addingTimeInterval(-300), leftBefore: 120, rightBefore: 400, lastSide: .left)
    NursingActivityAttributes.ContentState(runningSide: nil, runningSince: nil, leftBefore: 420, rightBefore: 400, lastSide: .left)
}
