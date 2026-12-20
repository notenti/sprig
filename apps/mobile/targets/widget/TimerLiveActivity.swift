// The Lock Screen's other timer: a timed bottle, a sleep or tummy time counting up from its start, or between feeds
// the Next feed card counting up from the last feed. Its button ends a sleep or tummy time (StopTimerIntent), opens a
// bottle in the app (it needs an amount), or starts the next side. The app starts and ends it
// (modules/live-activity, LiveActivities.syncTimer).

import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

struct TimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerActivityAttributes.self) { context in
            let midnight = Midnight.isOn()
            TimerLockScreenView(attributes: context.attributes)
                .padding(Space.group)
                .font(.allo(.body))
                .midnight(midnight)
                .activityBackgroundTint(midnight ? Theme.midnightPaper : nil)
                .activitySystemActionForegroundColor(Theme.ink)
                .widgetURL(context.attributes.openURL)
        } dynamicIsland: { context in
            let midnight = Midnight.isOn()
            let a = context.attributes
            return DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 0) {
                        TimerHeading(attributes: a)
                        FeedTimeText(since: a.startedAt).font(.allo(.title3, .semibold))
                    }
                    .midnight(midnight)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    TimerButton(attributes: a).frame(height: 44).padding(.top, Space.near).midnight(midnight)
                }
            } compactLeading: {
                Glyph(a.glyph, size: 16)
                    .foregroundStyle(a.color)
                    .accessibilityLabel(a.title)
            } compactTrailing: {
                FeedTimeText(since: a.startedAt, detail: .minutes)
                    .font(.allo(.caption, .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .foregroundStyle(a.color)
                    .multilineTextAlignment(.trailing)
                    .frame(width: 52, alignment: .trailing)
            } minimal: {
                Glyph(a.glyph, size: 14)
                    .foregroundStyle(a.color)
                    .accessibilityLabel(a.title)
            }
            .widgetURL(a.openURL)
            .keylineTint(Theme.live)
        }
    }
}

extension TimerActivityAttributes {
    var title: String {
        switch kind {
        case "sleep": "Asleep"
        case "tummyTime": "Tummy time"
        case "bottle": "Bottle"
        default: "Since the last feed"
        }
    }

    var glyph: String {
        switch kind {
        case "sleep": "sleep"
        case "tummyTime": "tummyTime"
        case "bottle": "bottle"
        default: "feed"
        }
    }

    var color: Color {
        switch kind {
        case "sleep": Theme.dusk
        case "tummyTime": Theme.tide
        case "bottle": Theme.bottle
        default: Theme.live
        }
    }

    /// Under the time: a bottle's good-until, or when the next feed is due.
    var note: String? {
        guard let until else { return nil }
        return kind == "bottle" ? "Good until \(Fmt.time(until))" : "Next around \(Fmt.time(until))"
    }

    /// A bottle opens its sheet, where Done asks how much; the rest open the app.
    var openURL: URL? {
        if kind == "bottle", let entryId { return URL(string: "sprig://event?id=\(entryId)") }
        return URL(string: "sprig://")
    }
}

struct TimerHeading: View {
    let attributes: TimerActivityAttributes

    var body: some View {
        HStack(spacing: Space.part) {
            Glyph(attributes.glyph, size: 13)
            Text(attributes.title)
        }
        .font(.allo(.caption, .semibold))
        .foregroundStyle(attributes.color)
        .lineLimit(1)
    }
}

/// Woke up, Done, or Start Left/Right; nothing on a Next feed card for a bottle-fed baby.
struct TimerButton: View {
    let attributes: TimerActivityAttributes
    @Environment(\.midnight) private var midnight

    var body: some View {
        let look = Theme.tile(Theme.ink, filled: true, midnight: midnight)
        switch attributes.kind {
        case "sleep", "tummyTime":
            let title = attributes.kind == "sleep" ? "Woke up" : "Done"
            Button(intent: StopTimerIntent(kind: attributes.kind)) {
                ActionTile(title: title, look: look) { Glyph(attributes.kind == "sleep" ? "sunrise" : "check", size: Theme.tileGlyph) }
            }
            .buttonStyle(.plain)
            .accessibilityLabel(attributes.kind == "sleep" ? "Woke up" : "Done with tummy time")
        case "bottle":
            if let url = attributes.openURL {
                Link(destination: url) {
                    ActionTile(title: "Done", look: look) { Glyph("check", size: Theme.tileGlyph) }
                }
                .accessibilityLabel("Done with the bottle")
            }
        default:
            if let side = attributes.side {
                Button(intent: NursingTapIntent(side: side)) {
                    ActionTile(title: "Start", look: Theme.tile(Theme.color(side), filled: true, midnight: midnight), sub: side.name) {
                        Glyph("play", size: Theme.tileGlyph)
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Start \(side.name.lowercased()) side")
            }
        }
    }
}

struct TimerLockScreenView: View {
    let attributes: TimerActivityAttributes

    var body: some View {
        HStack(alignment: .center, spacing: Space.near) {
            VStack(alignment: .leading, spacing: 0) {
                TimerHeading(attributes: attributes)
                FeedTimeText(since: attributes.startedAt)
                    .font(Theme.figure(34))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let note = attributes.note {
                    Text(note).font(.allo(.caption)).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            Spacer()
            TimerButton(attributes: attributes).frame(width: 84, height: 58)
        }
    }
}

#Preview("Sleep", as: .content, using: TimerActivityAttributes(kind: "sleep", startedAt: .now.addingTimeInterval(-2400), entryId: nil, until: nil, side: nil)) {
    TimerLiveActivity()
} contentStates: {
    TimerActivityAttributes.ContentState()
}
