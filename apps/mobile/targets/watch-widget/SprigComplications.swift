import SwiftUI
import WidgetKit

// The watch face pieces. They draw what the watch app keeps in the App Group (WatchState in WatchShared.swift): the
// phone's last snapshot with the watch's own taps on top. A running feed's time ticks on its own; the rest moves
// on with a timeline entry a minute.

struct Entry: TimelineEntry {
    let date: Date
    let state: WatchState
    var snapshot: WatchSnapshot { state.shown }
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, state: .preview) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: .now, state: context.isPreview ? .preview : WatchState.read()))
    }

    /// A minute apart for the next hour, so "1h 20m" moves on without the app.
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let state = WatchState.read()
        let start = Calendar.current.dateInterval(of: .minute, for: .now)?.start ?? .now
        let entries = (0..<60).map { Entry(date: start.addingTimeInterval(Double($0) * 60), state: state) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

extension WatchState {
    static let preview: WatchState = {
        var s = WatchSnapshot()
        s.lastFeedStart = .now.addingTimeInterval(-80 * 60)
        s.lastFeedSide = .right
        s.nextSide = .left
        s.lastPee = .now.addingTimeInterval(-25 * 60)
        s.lastPoop = .now.addingTimeInterval(-150 * 60)
        s.sleepEnd = .now.addingTimeInterval(-130 * 60)
        return WatchState(base: s)
    }()
}

// MARK: - Feed

/// The side up next and how long since a feed; during a feed, the running side and its time.
struct FeedComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigWatchFeed", provider: Provider()) { entry in
            FeedComplicationView(entry: entry)
                .containerBackground(.clear, for: .widget)
                .widgetURL(URL(string: "sprig-watch://feed"))
        }
        .configurationDisplayName("Feed")
        .description("The side up next and how long since a feed. During a feed, the side running and its time.")
        .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryCorner, .accessoryInline])
    }
}

struct FeedComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry

    var body: some View {
        let s = entry.snapshot
        switch family {
        case .accessoryRectangular: rectangular(s)
        case .accessoryCorner: corner(s)
        case .accessoryInline: inline(s)
        default: circular(s)
        }
    }

    /// A running side's time, ticking on its own: from when that side would have started had it run all along.
    private func ticking(_ n: Nursing, _ side: Side) -> Text {
        if n.runningSide == side, let since = n.runningSince {
            return Text(.durationOffset(to: since.addingTimeInterval(-n.before(side))), format: Fmt.tickingStyle)
        }
        return Text(Fmt.duration(n.before(side), seconds: false))
    }

    private func rectangular(_ s: WatchSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let n = s.nursing {
                let side = n.runningSide ?? n.lastSide ?? .left
                HStack(spacing: Space.part) {
                    Glyph(n.isPaused ? "pause" : "nursing", size: 14).foregroundStyle(Theme.color(side))
                    Text(n.isPaused ? "Feeding paused" : "Feeding \(side.name.lowercased())").font(.allo(15, .semibold))
                }
                ticking(n, side).font(.allo(17, .semibold)).monospacedDigit()
                Text("\(side.other.name) \(Fmt.duration(n.before(side.other), seconds: false))")
                    .font(.allo(12)).foregroundStyle(.secondary)
            } else {
                HStack(spacing: Space.part) {
                    Glyph("nursing", size: 14).foregroundStyle(Theme.color(s.nextSide))
                    Text("Start \(s.nextSide.name.lowercased())").font(.allo(15, .semibold))
                }
                Text(s.lastFedAt.map { "Fed \(Fmt.since($0, now: entry.date)) ago" } ?? "No feeds yet")
                    .font(.allo(12)).foregroundStyle(.secondary)
                Text(s.lastDiaper.map { "Diaper \(Fmt.since($0, now: entry.date)) ago" } ?? "No diapers yet")
                    .font(.allo(12)).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }

    private func circular(_ s: WatchSnapshot) -> some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                if let n = s.nursing {
                    let side = n.runningSide ?? n.lastSide ?? .left
                    Text(side.name).font(.allo(11)).foregroundStyle(.secondary)
                    // Ticks like the rectangular one, so a side just started doesn't read "0m" for its first minute.
                    ticking(n, side).font(.allo(13, .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                } else {
                    Text("Start").font(.allo(10)).foregroundStyle(.secondary)
                    Text(s.nextSide == .left ? "L" : "R").font(.allo(20, .bold)).foregroundStyle(Theme.color(s.nextSide))
                }
            }
            .widgetAccentable()
        }
        .accessibilityLabel(s.nursing == nil ? "Start \(s.nextSide.name.lowercased()) next" : "Feeding")
    }

    private func corner(_ s: WatchSnapshot) -> some View {
        Glyph("nursing", size: 20)
            .foregroundStyle(Theme.color(s.nursing?.runningSide ?? s.nextSide))
            .widgetLabel {
                if let n = s.nursing {
                    Text("\(n.isPaused ? "Paused" : (n.runningSide ?? .left).name) \(Fmt.duration(n.total(at: entry.date), seconds: false))")
                } else {
                    Text(s.lastFedAt.map { "\(Fmt.since($0, now: entry.date)), \(s.nextSide.name)" } ?? s.nextSide.name)
                }
            }
    }

    private func inline(_ s: WatchSnapshot) -> some View {
        if let n = s.nursing {
            Text(n.isPaused ? "Feeding paused" : "Feeding \((n.runningSide ?? .left).name.lowercased()) \(Fmt.duration(n.seconds(n.runningSide ?? .left, at: entry.date), seconds: false))")
        } else if let fed = s.lastFedAt {
            Text("Start \(s.nextSide.name.lowercased()), fed \(Fmt.since(fed, now: entry.date)) ago")
        } else {
            Text("No feeds yet")
        }
    }
}

// MARK: - Diaper and sleep

/// How long since a diaper, under the pee drop.
struct DiaperComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigWatchDiaper", provider: Provider()) { entry in
            SmallFigure(glyph: "pee", color: Theme.rain, figure: entry.snapshot.lastDiaper.map { Fmt.since($0, now: entry.date) } ?? "—")
                .containerBackground(.clear, for: .widget)
                .widgetURL(URL(string: "sprig-watch://diaper"))
                .accessibilityLabel("Since a diaper")
        }
        .configurationDisplayName("Since a diaper")
        .description("How long since the last diaper.")
        .supportedFamilies([.accessoryCircular])
    }
}

/// How long awake, or how long asleep while a sleep runs.
struct SleepComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigWatchSleep", provider: Provider()) { entry in
            let s = entry.snapshot
            let since = s.sleepStart ?? s.sleepEnd
            SmallFigure(glyph: "sleep", color: Theme.dusk, figure: since.map { Fmt.since($0, now: entry.date) } ?? "—")
                .containerBackground(.clear, for: .widget)
                .widgetURL(URL(string: "sprig-watch://sleep"))
                .accessibilityLabel(s.sleepStart == nil ? "Awake for" : "Asleep for")
        }
        .configurationDisplayName("Sleep")
        .description("How long the baby has been awake, or asleep.")
        .supportedFamilies([.accessoryCircular])
    }
}

/// A glyph in its family's color over a short figure, in a circle.
struct SmallFigure: View {
    let glyph: String
    let color: Color
    let figure: String
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Glyph(glyph, size: 12).foregroundStyle(color)
                Text(figure).font(.allo(12, .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            }
            .widgetAccentable()
        }
    }
}

@main
struct SprigComplications: WidgetBundle {
    var body: some Widget {
        FeedComplication()
        DiaperComplication()
        SleepComplication()
    }
}
