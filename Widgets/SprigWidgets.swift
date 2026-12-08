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
            .font(.allo(size: size * 0.75, .semibold))
            .foregroundStyle(Theme.color(side))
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

struct TileButtonLabel<Icon: View>: View {
    let title: String
    var filled = false
    let icon: Icon
    var tint: Color? = nil

    init(title: String, filled: Bool = false, tint: Color? = nil, @ViewBuilder icon: () -> Icon) {
        self.title = title
        self.filled = filled
        self.tint = tint
        self.icon = icon()
    }

    var body: some View {
        VStack(spacing: 4) {
            icon.font(.allo(size: 18))
            if !title.isEmpty {
                Text(title).font(.allo(.caption2)).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .foregroundStyle(filled ? Theme.paper : Theme.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            RoundedRectangle(cornerRadius: Theme.corner, style: .continuous).fill(filled ? (tint ?? Theme.moss) : tint.map { Theme.tint($0) } ?? Theme.wash)
        }
    }
}

// MARK: - Status widget (home + lock screen)

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigStatus", provider: SprigProvider()) { entry in
            StatusWidgetView(entry: entry)
                .font(.allo(.body))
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
                    Text(n.isPaused ? "Paused" : "Nursing").font(.allo(.caption)).foregroundStyle(.secondary)
                }
                TotalTimerText(state: n).font(Theme.figure(24))
            } else {
                HStack(spacing: 4) {
                    Text("Next").foregroundStyle(.secondary)
                    Text(s.nextSide.name).foregroundStyle(Theme.color(s.nextSide))
                }
                .font(.allo(.caption))
                row(date: s.lastFeedEnd) { Text("Fed").foregroundStyle(.secondary) }
            }
            row(date: s.lastPee) { Image(systemName: Glyph.pee).foregroundStyle(Theme.pee) }
            row(date: s.lastPoop) { Image(systemName: Glyph.poop).imageScale(.small).foregroundStyle(Theme.poop) }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row<Lead: View>(date: Date?, @ViewBuilder lead: () -> Lead) -> some View {
        HStack(spacing: 6) {
            lead().font(.allo(.caption)).frame(minWidth: 14, alignment: .leading)
            AgoText(date: date)
                .font(.allo(.subheadline))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
    }

    private var medium: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                small
                DaySummaryText(feeds: s.todayFeeds, pee: s.todayPee, poop: s.todayPoop)
                    .font(.allo(.caption2))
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
                    Text((n.runningSide ?? n.lastSide ?? .left).letter).font(.allo(.headline))
                    TotalTimerText(state: n).font(.allo(size: 10, .semibold)).multilineTextAlignment(.center)
                }
                .padding(4)
            } else {
                VStack(spacing: -2) {
                    Text("Next").font(.allo(size: 9, .semibold))
                    Text(s.nextSide.letter).font(.allo(size: 26, .regular))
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
                    Text(n.isPaused ? "Paused" : "Nursing \((n.runningSide ?? .left).letter)").font(.allo(.headline))
                    TotalTimerText(state: n).font(.allo(.headline))
                }
            } else {
                HStack(spacing: 4) {
                    Text("Fed").font(.allo(.headline))
                    AgoText(date: s.lastFeedEnd).font(.allo(.headline))
                }
                Text("Ended \(s.lastFeedSide?.name ?? "—") · next \(s.nextSide.name)")
                    .font(.allo(.caption))
            }
            HStack(spacing: 4) {
                Image(systemName: Glyph.pee)
                AgoText(date: s.lastPee)
            }
            .font(.allo(.caption))
            HStack(spacing: 4) {
                Image(systemName: Glyph.poop).imageScale(.small)
                AgoText(date: s.lastPoop)
            }
            .font(.allo(.caption))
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
                        TileButtonLabel(title: n.isPaused ? "Resume" : "Pause") {
                            Image(systemName: n.isPaused ? "play.fill" : "pause.fill")
                        }
                    }
                    Button(intent: FinishNursingIntent()) {
                        TileButtonLabel(title: "Done", filled: true) { Image(systemName: "checkmark") }
                    }
                }
            } else {
                GridRow {
                    Button(intent: QuickLogDiaperIntent(kind: .pee)) {
                        TileButtonLabel(title: "Pee", tint: Theme.pee) { DiaperGlyph(kind: .pee) }
                    }
                    Button(intent: QuickLogDiaperIntent(kind: .poop)) {
                        TileButtonLabel(title: "Poop", tint: Theme.poop) { DiaperGlyph(kind: .poop) }
                    }
                }
                GridRow {
                    ForEach(Side.allCases) { side in
                        Button(intent: NursingTapIntent(side: side)) {
                            TileButtonLabel(title: side == snapshot.nextSide ? "Next" : side.name, tint: Theme.color(side)) {
                                Text(side.letter)
                                    .font(.allo(.title3, .semibold))
                                    .foregroundStyle(Theme.color(side))
                            }
                        }
                    }
                }
            }
        }
        .buttonStyle(.plain)
    }

    private func sideButton(_ side: Side, _ n: NursingActivityAttributes.ContentState) -> some View {
        Button(intent: NursingTapIntent(side: side)) {
            TileButtonLabel(title: "", filled: n.runningSide == side, tint: Theme.color(side)) {
                VStack(spacing: 1) {
                    Text(side.letter).font(.allo(.body, .semibold))
                    SideTimerText(side: side, state: n)
                        .font(.allo(.caption2))
                        .multilineTextAlignment(.center)
                }
            }
        }
    }
}

// MARK: - Quick log widget (small)

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigQuickLog", provider: SprigProvider()) { entry in
            QuickButtons(snapshot: entry.snapshot)
                .font(.allo(.body))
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
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .pee)) {
                Label("Log Pee", systemImage: "drop.fill")
            }
        }
        .displayName("Log Pee")
        .description("Logs a wet diaper, or opens Sprig to set the amount.")
    }
}

struct LogPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.poop") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .poop)) {
                Label("Log Poop", systemImage: "circle.fill")
            }
        }
        .displayName("Log Poop")
        .description("Logs a dirty diaper, or opens Sprig to set the amount.")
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
