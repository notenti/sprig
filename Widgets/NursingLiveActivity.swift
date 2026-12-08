import ActivityKit
import WidgetKit
import SwiftUI
import AppIntents

struct NursingLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NursingActivityAttributes.self) { context in
            NursingLockScreenView(state: context.state)
                .padding(16)
                .activityBackgroundTint(Theme.paper)
                .activitySystemActionForegroundColor(Theme.feed)
        } dynamicIsland: { context in
            let state = context.state
            let current = state.runningSide ?? state.lastSide ?? .left
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    SidePill(side: .left, state: state)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    SidePill(side: .right, state: state)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 0) {
                        Text(state.isPaused ? "Paused" : "Nursing").font(.caption).foregroundStyle(.secondary)
                        TotalTimerText(state: state).font(.title3.weight(.semibold))
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ActivityButtons(state: state).padding(.top, 6)
                }
            } compactLeading: {
                SideDot(side: current, size: 22)
                    .opacity(state.isPaused ? 0.5 : 1)
            } compactTrailing: {
                SideTimerText(side: current, state: state)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Theme.color(current))
                    .frame(maxWidth: 46)
            } minimal: {
                SideDot(side: current, size: 22)
            }
            .keylineTint(Theme.color(current))
        }
    }
}

private struct SidePill: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        VStack(spacing: 2) {
            SideDot(side: side, size: 26)
            SideTimerText(side: side, state: state)
                .font(.caption.weight(.semibold))
                .multilineTextAlignment(.center)
                .frame(maxWidth: 64)
        }
        .opacity(state.runningSide == side ? 1 : 0.6)
    }
}

private struct ActivityButtons: View {
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        let other = (state.runningSide ?? state.lastSide ?? .left).other
        HStack(spacing: 8) {
            Button(intent: NursingTapIntent(side: other)) {
                Label("Switch to \(other.letter)", systemImage: "arrow.left.arrow.right")
                    .frame(maxWidth: .infinity)
            }
            .tint(Theme.color(other))

            Button(intent: PauseResumeNursingIntent()) {
                Label(state.isPaused ? "Resume" : "Pause", systemImage: state.isPaused ? "play.fill" : "pause.fill")
                    .frame(maxWidth: .infinity)
            }
            .tint(.gray)

            Button(intent: FinishNursingIntent()) {
                Label("Done", systemImage: "checkmark")
                    .frame(maxWidth: .infinity)
            }
            .tint(Theme.feed)
        }
        .font(.caption.weight(.semibold))
        .labelStyle(.titleAndIcon)
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.capsule)
    }
}

struct NursingLockScreenView: View {
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        VStack(spacing: 12) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.isPaused ? "Nursing · paused" : "Nursing")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                    TotalTimerText(state: state)
                        .font(.system(size: 34, weight: .semibold, design: .serif))
                }
                Spacer()
                HStack(spacing: 16) {
                    SidePill(side: .left, state: state)
                    SidePill(side: .right, state: state)
                }
            }
            ActivityButtons(state: state)
        }
    }
}

#Preview("Live Activity", as: .content, using: NursingActivityAttributes(startedAt: .now)) {
    NursingLiveActivity()
} contentStates: {
    NursingActivityAttributes.ContentState(runningSide: .left, runningSince: .now.addingTimeInterval(-300), leftBefore: 120, rightBefore: 400, lastSide: .left)
    NursingActivityAttributes.ContentState(runningSide: nil, runningSince: nil, leftBefore: 420, rightBefore: 400, lastSide: .left)
}
