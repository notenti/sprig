// The pumping session's Live Activity: how long it has run, and Done, which opens the session in the app
// to log how much. The app starts and ends it (modules/live-activity, LiveActivities.syncPumping).

import ActivityKit
import WidgetKit
import SwiftUI

struct PumpingLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PumpingActivityAttributes.self) { context in
            let midnight = Midnight.isOn()
            PumpingLockScreenView(attributes: context.attributes)
                .padding(Space.group)
                .font(.allo(.body))
                .midnight(midnight)
                .activityBackgroundTint(midnight ? Theme.midnightPaper : nil)
                .activitySystemActionForegroundColor(Theme.ink)
                .widgetURL(context.attributes.doneURL)
        } dynamicIsland: { context in
            let midnight = Midnight.isOn()
            return DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 0) {
                        PumpingHeading()
                        FeedTimeText(since: context.attributes.startedAt).font(.allo(.title3, .semibold))
                    }
                    .midnight(midnight)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    PumpingDoneButton(attributes: context.attributes).frame(height: 44).padding(.top, Space.near).midnight(midnight)
                }
            } compactLeading: {
                Glyph("pump", size: 16)
                    .foregroundStyle(Theme.pump)
                    .accessibilityLabel("Pumping")
            } compactTrailing: {
                FeedTimeText(since: context.attributes.startedAt, detail: .minutes)
                    .font(.allo(.caption, .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .foregroundStyle(Theme.pump)
                    .multilineTextAlignment(.trailing)
                    .frame(width: 52, alignment: .trailing)
            } minimal: {
                Glyph("pump", size: 14)
                    .foregroundStyle(Theme.pump)
                    .accessibilityLabel("Pumping")
            }
            .widgetURL(context.attributes.doneURL)
            .keylineTint(Theme.live)
        }
    }
}

extension PumpingActivityAttributes {
    /// Opens this session's sheet in the app, where Done asks how much.
    var doneURL: URL? { URL(string: "sprig://event?id=\(entryId)") }
}

struct PumpingHeading: View {
    var body: some View {
        HStack(spacing: Space.part) {
            Glyph("pump", size: 13)
            Text("Pumping")
        }
        .font(.allo(.caption, .semibold))
        .foregroundStyle(Theme.pump)
        .lineLimit(1)
    }
}

/// Done opens the app on the session, since it still needs how much was pumped.
struct PumpingDoneButton: View {
    let attributes: PumpingActivityAttributes
    @Environment(\.midnight) private var midnight

    var body: some View {
        if let url = attributes.doneURL {
            Link(destination: url) {
                ActionTile(title: "Done", look: Theme.tile(Theme.ink, filled: true, midnight: midnight)) {
                    Glyph("check", size: Theme.tileGlyph)
                }
            }
            .accessibilityLabel("Done pumping")
        }
    }
}

struct PumpingLockScreenView: View {
    let attributes: PumpingActivityAttributes

    var body: some View {
        HStack(alignment: .center, spacing: Space.near) {
            VStack(alignment: .leading, spacing: 0) {
                PumpingHeading()
                FeedTimeText(since: attributes.startedAt)
                    .font(Theme.figure(34))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            Spacer()
            PumpingDoneButton(attributes: attributes).frame(width: 84, height: 58)
        }
    }
}

#Preview("Pumping", as: .content, using: PumpingActivityAttributes(startedAt: .now.addingTimeInterval(-600), entryId: "preview")) {
    PumpingLiveActivity()
} contentStates: {
    PumpingActivityAttributes.ContentState()
}
