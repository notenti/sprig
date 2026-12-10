// Copied from Widgets/NursingLiveActivity.swift. The app starts, updates and ends the activity
// (modules/live-activity); its buttons are LiveActivityIntents that run in the app
// (plugins/app-intents/LiveActivityIntents.swift).

import ActivityKit
import WidgetKit
import SwiftUI
import AppIntents

struct NursingLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NursingActivityAttributes.self) { context in
            NursingLockScreenView(state: context.state)
                .padding(16)
                .font(.allo(.body))
                .activitySystemActionForegroundColor(Theme.ink)
        } dynamicIsland: { context in
            let state = context.state
            let current = state.runningSide ?? state.lastSide ?? .left
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    NursingSideButton(side: .left, state: state).frame(width: 84, height: 54)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    NursingSideButton(side: .right, state: state).frame(width: 84, height: 54)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 0) {
                        Text(state.isPaused ? "Paused" : "Nursing").font(.allo(.caption)).foregroundStyle(.secondary)
                        TotalTimerText(state: state).font(.allo(.title3, .semibold)).multilineTextAlignment(.center)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    NursingDoneButton().frame(height: 44).padding(.top, 6)
                }
            } compactLeading: {
                SideDot(side: current, size: 22)
                    .opacity(state.isPaused ? 0.5 : 1)
            } compactTrailing: {
                SideTimerText(side: current, state: state)
                    .font(.allo(.caption, .semibold))
                    .foregroundStyle(state.isPaused ? Color.secondary : Theme.live)
                    .frame(maxWidth: 46)
            } minimal: {
                SideDot(side: current, size: 22)
            }
            .keylineTint(Theme.live)
        }
    }
}

struct NursingLockScreenView: View {
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        VStack(spacing: 12) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.isPaused ? "Nursing, paused" : "Nursing")
                        .font(.allo(.subheadline))
                        .foregroundStyle(.secondary)
                    TotalTimerText(state: state)
                        .font(Theme.figure(34))
                }
                Spacer()
            }
            HStack(spacing: 6) {
                NursingSideButton(side: .left, state: state)
                NursingSideButton(side: .right, state: state)
                NursingDoneButton()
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
