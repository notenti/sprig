import WidgetKit
import SwiftUI
import SwiftData
import AppIntents

@main
struct SprigWidgetBundle: WidgetBundle {
    var body: some Widget {
        StatusWidget()
        QuickLogWidget()
        NursingLiveActivity()
        LogPeeControl()
        LogPoopControl()
        StartNursingControl()
    }
}

// MARK: - Timeline

struct SprigEntry: TimelineEntry {
    var date: Date
    var snapshot: WidgetSnapshot
}

struct SprigProvider: TimelineProvider {
    func placeholder(in context: Context) -> SprigEntry {
        SprigEntry(date: .now, snapshot: .preview)
    }

    func getSnapshot(in context: Context, completion: @escaping (SprigEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : SprigEntry(date: .now, snapshot: .read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SprigEntry>) -> Void) {
        let now = Date.now
        let entry = SprigEntry(date: now, snapshot: .read(now: now))
        // The app reloads widgets on every change; this refresh only rolls "today" over at midnight.
        let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0), matchingPolicy: .nextTime) ?? now.addingTimeInterval(3600)
        completion(Timeline(entries: [entry], policy: .after(min(midnight, now.addingTimeInterval(30 * 60)))))
    }
}

// MARK: - Shared pieces

struct SideDot: View {
    let side: Side
    var size: CGFloat = 20
    var body: some View {
        Text(side.letter)
            .font(.system(size: size * 0.58, weight: .bold, design: .serif))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Theme.color(side), in: .circle)
            .widgetAccentable()
    }
}

/// Elapsed time since a date that keeps ticking on its own.
struct AgoText: View {
    let date: Date?
    var body: some View {
        if let date {
            // Live-updating elapsed time, minute precision ("1 hr, 20 min").
            Text(.currentDate, format: .offset(to: date, allowedFields: [.day, .hour, .minute], maxFieldCount: 2, sign: .never))
        } else {
            Text("—")
        }
    }
}

struct SideTimerText: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState
    var body: some View {
        if let start = state.timerStart(side) {
            Text(start, style: .timer).monospacedDigit()
        } else {
            Text(Fmt.clock(state.before(side))).monospacedDigit()
        }
    }
}

struct TotalTimerText: View {
    let state: NursingActivityAttributes.ContentState
    var body: some View {
        if let start = state.totalTimerStart {
            Text(start, style: .timer).monospacedDigit()
        } else {
            Text(Fmt.clock(state.totalBefore)).monospacedDigit()
        }
    }
}

struct TileButtonLabel: View {
    let title: String
    let symbol: String
    let tint: Color
    var filled = false

    var body: some View {
        VStack(spacing: 2) {
            Text(symbol).font(.system(size: 20, weight: .bold, design: .serif))
            Text(title).font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .foregroundStyle(filled ? .white : tint)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(filled ? tint : tint.opacity(0.16), in: .rect(cornerRadius: 14))
    }
}

// MARK: - Status widget (home + lock screen)

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigStatus", provider: SprigProvider()) { entry in
            StatusWidgetView(entry: entry)
                .containerBackground(Theme.paper, for: .widget)
        }
        .configurationDisplayName("Since Last")
        .description("Time since the last feed, pee and poop, and which side is next.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct StatusWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SprigEntry

    private var s: WidgetSnapshot { entry.snapshot }

    var body: some View {
        switch family {
        case .accessoryCircular: circular
        case .accessoryRectangular: rectangular
        case .accessoryInline: inline
        case .systemMedium: medium
        default: small
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 7) {
            if let n = s.nursing {
                HStack(spacing: 6) {
                    SideDot(side: n.runningSide ?? n.lastSide ?? .left)
                    Text(n.isPaused ? "Paused" : "Nursing").font(.caption.weight(.semibold))
                }
                TotalTimerText(state: n).font(.system(.title2, design: .serif, weight: .semibold))
            } else {
                HStack(spacing: 6) {
                    Text("Next").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    SideDot(side: s.nextSide)
                    Spacer(minLength: 0)
                    if family == .systemSmall { SprigMark().frame(width: 22, height: 22) }
                }
                row(label: "Fed", date: s.lastFeedEnd, tint: Theme.feed, emoji: nil)
            }
            row(label: nil, date: s.lastPee, tint: Theme.pee, emoji: "💧")
            row(label: nil, date: s.lastPoop, tint: Theme.poop, emoji: "💩")
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(label: String?, date: Date?, tint: Color, emoji: String?) -> some View {
        HStack(spacing: 6) {
            if let emoji { Text(emoji).font(.caption) }
            if let label { Text(label).font(.caption.weight(.semibold)).foregroundStyle(tint) }
            AgoText(date: date)
                .font(.subheadline.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
    }

    private var medium: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                small
                Text("Today: \(s.todayFeeds) feeds · \(s.todayPee)💧 \(s.todayPoop)💩")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            QuickButtons(snapshot: s)
                .frame(width: 148)
        }
    }

    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            if let n = s.nursing {
                VStack(spacing: 0) {
                    Text((n.runningSide ?? n.lastSide ?? .left).letter).font(.system(.headline, design: .serif, weight: .bold))
                    TotalTimerText(state: n).font(.system(size: 10, weight: .semibold)).multilineTextAlignment(.center)
                }
                .padding(4)
            } else {
                VStack(spacing: -2) {
                    Text("Next").font(.system(size: 9, weight: .semibold))
                    Text(s.nextSide.letter).font(.system(size: 26, weight: .bold, design: .serif))
                }
            }
        }
        .widgetLabel {
            AgoText(date: s.lastFeedEnd)
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let n = s.nursing {
                HStack(spacing: 4) {
                    Text(n.isPaused ? "Paused" : "Nursing \((n.runningSide ?? .left).letter)").font(.headline)
                    TotalTimerText(state: n).font(.headline)
                }
            } else {
                HStack(spacing: 4) {
                    Text("Fed").font(.headline)
                    AgoText(date: s.lastFeedEnd).font(.headline)
                }
                Text("Ended \(s.lastFeedSide?.name ?? "—") · next \(s.nextSide.name)")
                    .font(.caption)
            }
            HStack(spacing: 4) {
                Text("💧")
                AgoText(date: s.lastPee)
            }
            .font(.caption)
            HStack(spacing: 4) {
                Text("💩")
                AgoText(date: s.lastPoop)
            }
            .font(.caption)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .lineLimit(1)
    }

    @ViewBuilder private var inline: some View {
        if let n = s.nursing {
            Text("Nursing \((n.runningSide ?? .left).letter) · \(n.isPaused ? "paused" : "running")")
        } else if let fed = s.lastFeedEnd {
            Text("Next \(s.nextSide.letter) · fed \(fed, style: .relative) ago")
        } else {
            Text("Sprig · no feeds yet")
        }
    }
}

/// 2×2 grid of one-tap actions. Turns into a nursing remote while a feed is running.
struct QuickButtons: View {
    let snapshot: WidgetSnapshot

    var body: some View {
        Grid(horizontalSpacing: 6, verticalSpacing: 6) {
            if let n = snapshot.nursing {
                GridRow {
                    sideButton(.left, n)
                    sideButton(.right, n)
                }
                GridRow {
                    Button(intent: PauseResumeNursingIntent()) {
                        TileButtonLabel(title: n.isPaused ? "Resume" : "Pause", symbol: n.isPaused ? "▶︎" : "❙❙", tint: .secondary)
                    }
                    Button(intent: FinishNursingIntent()) {
                        TileButtonLabel(title: "Done", symbol: "✓", tint: Theme.feed, filled: true)
                    }
                }
            } else {
                GridRow {
                    Button(intent: LogDiaperIntent(kind: .pee)) {
                        TileButtonLabel(title: "Pee", symbol: "💧", tint: Theme.pee)
                    }
                    Button(intent: LogDiaperIntent(kind: .poop)) {
                        TileButtonLabel(title: "Poop", symbol: "💩", tint: Theme.poop)
                    }
                }
                GridRow {
                    ForEach(Side.allCases) { side in
                        Button(intent: NursingTapIntent(side: side)) {
                            TileButtonLabel(
                                title: side == snapshot.nextSide ? "Start · next" : "Start",
                                symbol: side.letter,
                                tint: Theme.color(side),
                                filled: side == snapshot.nextSide
                            )
                        }
                    }
                }
            }
        }
        .buttonStyle(.plain)
    }

    private func sideButton(_ side: Side, _ n: NursingActivityAttributes.ContentState) -> some View {
        Button(intent: NursingTapIntent(side: side)) {
            VStack(spacing: 1) {
                Text(side.letter).font(.system(size: 18, weight: .bold, design: .serif))
                SideTimerText(side: side, state: n)
                    .font(.caption2.weight(.semibold))
                    .multilineTextAlignment(.center)
            }
            .foregroundStyle(n.runningSide == side ? .white : Theme.color(side))
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(n.runningSide == side ? Theme.color(side) : Theme.color(side).opacity(0.16), in: .rect(cornerRadius: 14))
        }
    }
}

// MARK: - Quick log widget (small)

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigQuickLog", provider: SprigProvider()) { entry in
            QuickButtons(snapshot: entry.snapshot)
                .containerBackground(Theme.paper, for: .widget)
        }
        .configurationDisplayName("Quick Log")
        .description("Log a pee or poop, or run the nursing timer, without opening the app.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

// MARK: - Control Center / Lock Screen / Action button controls

struct LogPeeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.pee") {
            ControlWidgetButton(action: LogDiaperIntent(kind: .pee)) {
                Label("Log Pee", systemImage: "drop.fill")
            }
        }
        .displayName("Log Pee")
        .description("Logs a wet diaper.")
    }
}

struct LogPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.poop") {
            ControlWidgetButton(action: LogDiaperIntent(kind: .poop)) {
                Label("Log Poop", systemImage: "circle.fill")
            }
        }
        .displayName("Log Poop")
        .description("Logs a dirty diaper.")
    }
}

struct StartNursingControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.nursing") {
            ControlWidgetButton(action: StartSuggestedNursingIntent()) {
                Label("Start Nursing", systemImage: "timer")
            }
        }
        .displayName("Start Nursing")
        .description("Starts the timer on the next side.")
    }
}

// MARK: - Previews

#Preview("Status", as: .systemMedium) {
    StatusWidget()
} timeline: {
    SprigEntry(date: .now, snapshot: .preview)
}
