import WidgetKit
import SwiftUI
import AppIntents

// The iPhone widgets, controls and Live Activity. Buttons and controls queue their tap for the app
// (PendingActions.swift); the nursing ones run in the app, which also updates the Live Activity.
@main
struct SprigWidgetBundle: WidgetBundle {
    var body: some Widget {
        StatusWidget()
        QuickLogWidget()
        LogPeeControl()
        LogPoopControl()
        LogPeeAndPoopControl()
        StartNursingControl()
        NursingLiveActivity()
    }
}

// MARK: - Timeline

struct SprigEntry: TimelineEntry {
    var date: Date
    var snapshot: WidgetSnapshot
    /// Each minute's entry checks Midnight's hours, so the widget switches within a minute of them.
    var midnight: Bool { Midnight.isOn(at: date) }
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
        let snapshot = WidgetSnapshot.read(now: now)
        // The app reloads widgets on every change. Between changes, one entry a minute keeps the
        // short "9m" times current; the snapshot is re-read each hour so "today" rolls over at midnight.
        let start = Calendar.current.dateInterval(of: .minute, for: now)?.start ?? now
        var entries = (0..<60).map { i in
            let date = start.addingTimeInterval(Double(i) * 60)
            return SprigEntry(date: max(date, now), snapshot: i == 0 ? snapshot : .read(now: date))
        }
        // A diaper just logged from a widget shows "Logged" until this entry puts the tile back.
        if let q = snapshot.quickLog {
            let back = q.date.addingTimeInterval(QuickLog.confirmation)
            if back > now { entries.append(SprigEntry(date: back, snapshot: snapshot)) }
        }
        entries.sort { $0.date < $1.date }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - Shared pieces

struct SideDot: View {
    let side: Side
    var size: CGFloat = 20
    var body: some View {
        Glyph("nursing", size: size * 0.9)
            .foregroundStyle(Theme.color(side))
            .widgetAccentable()
            .accessibilityLabel(side.name)
    }
}

struct TileButtonLabel<Icon: View>: View {
    let title: String
    var filled = false
    let icon: Icon
    var tint: Color? = nil
    /// Two or more colors blend left to right, as for Both (pee and poop).
    var blend: [Color] = []
    @Environment(\.midnight) private var midnight

    init(title: String, filled: Bool = false, tint: Color? = nil, blend: [Color] = [],
         @ViewBuilder icon: () -> Icon) {
        self.title = title
        self.filled = filled
        self.tint = tint
        self.blend = blend
        self.icon = icon()
    }

    var body: some View {
        VStack(spacing: 4) {
            icon.font(.allo(size: 18))
            if !title.isEmpty {
                Text(title).font(.allo(.caption2)).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .foregroundStyle(filled ? Theme.tile(tint ?? Theme.moss, filled: true, midnight: midnight).ink : Theme.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            let shape = RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
            if blend.count > 1 && !filled {
                shape.fill(LinearGradient(colors: blend.map { Theme.tint($0) },
                                          startPoint: .leading, endPoint: .trailing))
            } else if filled {
                let look = Theme.tile(tint ?? Theme.moss, filled: true, midnight: midnight)
                shape.fill(look.fill).overlay(shape.strokeBorder(look.outline, lineWidth: 1.5))
            } else {
                shape.fill(tint.map { Theme.tint($0) } ?? Theme.wash)
            }
        }
    }
}

/// A side button: what tapping does as a symbol on top, then the side's name and a caption.
struct SideTile<Caption: View>: View {
    let side: Side
    let symbol: String
    var filled = false
    @ViewBuilder let caption: Caption
    @Environment(\.midnight) private var midnight

    var body: some View {
        let look = Theme.tile(Theme.color(side), filled: filled, midnight: midnight, outlined: true)
        VStack(spacing: 4) {
            Glyph(symbol, size: 20)
            HStack(spacing: 4) {
                Text(side.name).fontWeight(.semibold)
                caption
            }
            .font(.allo(.caption2))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .foregroundStyle(look.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .tileBackground(RoundedRectangle(cornerRadius: Theme.corner, style: .continuous), look)
    }
}

/// A side button during a feed, shared by the widget and the Live Activity.
/// The running side pauses, the other side switches, and when paused either side resumes.
struct NursingSideButton: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        let running = state.runningSide == side
        let symbol = running ? "pause" : state.isPaused ? "play" : "switchSides"
        Button(intent: NursingTapIntent(side: side)) {
            SideTile(side: side, symbol: symbol, filled: running) {
                // A live timer takes all the width it can, so pin it to stay beside its heart.
                SideTimerText(side: side, state: state).frame(width: 40, alignment: .leading)
            }
        }
        .buttonStyle(.plain)
    }
}

/// The finish button during a feed.
struct NursingDoneButton: View {
    var body: some View {
        Button(intent: FinishNursingIntent()) {
            TileButtonLabel(title: "Done", filled: true, tint: Theme.ink) { Glyph("check", size: 20) }
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Status widget (home + lock screen)

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigStatus", provider: SprigProvider()) { entry in
            StatusWidgetView(entry: entry)
                .font(.allo(.body))
                .midnight(entry.midnight)
                // iOS draws the background outside the view's traits, so Midnight's black is named.
                .containerBackground(entry.midnight ? Theme.midnightPaper : Theme.paper, for: .widget)
        }
        .configurationDisplayName("Since last feed")
        .description("Which side to start on, how the last feed went, and time since the last pee and poop.")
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
        VStack(alignment: .leading, spacing: 6) {
            if let n = s.nursing {
                nursingNow(n)
            } else {
                startNext
            }
            Spacer(minLength: 0)
            diaperRow
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Idle: which side to start on, how the last feed went, and how long ago it ended.
    private var startNext: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 5) {
                Text("Start").foregroundStyle(.secondary)
                Text(s.nextSide.name).fontWeight(.semibold).foregroundStyle(Theme.color(s.nextSide))
            }
            .font(.allo(.headline))
            if let runs = s.lastFeedRuns, !runs.isEmpty {
                SideRunsText(runs: runs)
                    .font(.allo(.caption, .medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            HStack(spacing: 4) {
                if s.bottleIsLatest {
                    // A bottle since the last nursing: it's the last feed, but the next breast is unchanged.
                    Glyph(EventKind.bottle.glyph, size: 14).foregroundStyle(Theme.bottle)
                    Text("\(s.lastBottleTitle) · \(Fmt.ago(s.lastBottle, now: entry.date))")
                } else {
                    Text("Fed")
                    Text(Fmt.ago(s.lastFeedStart, now: entry.date))
                }
            }
            .font(.allo(.caption))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        }
    }

    /// Feeding: the side in use and its own time first, then the other side and the total.
    private func nursingNow(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = n.runningSide ?? n.lastSide ?? .left
        return VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 5) {
                Glyph(n.isPaused ? "pause" : "nursing", size: 13)
                Text(n.feedingLabel)
            }
            .font(.allo(.caption, .semibold))
            .foregroundStyle(n.isPaused ? Color.secondary : Theme.color(side))
            SideTimerText(side: side, state: n)
                .font(Theme.figure(28))
                .foregroundStyle(Theme.ink)
            HStack(spacing: 4) {
                Text(side.other.name)
                SideTimerText(side: side.other, state: n)
                Text("· total")
                // A live timer text takes all the width it's offered, so it goes last.
                TotalTimerText(state: n)
            }
            .font(.allo(.caption))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
    }

    /// Time since the last pee and poop, short enough to share one line.
    private var diaperRow: some View {
        HStack(spacing: 10) {
            HStack(spacing: 3) {
                Glyph("pee", size: 14).foregroundStyle(Theme.pee)
                Text(Fmt.since(s.lastPee, now: entry.date))
            }
            HStack(spacing: 3) {
                Glyph("poop", size: 14).foregroundStyle(Theme.poop)
                Text(Fmt.since(s.lastPoop, now: entry.date))
            }
        }
        .font(.allo(.caption))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }

    /// The same layout as Android's Since last widget: Today's since strip over a row of its tiles.
    /// Idle: start the side up next, pee, poop. During a feed: pause or resume, Done, pee, poop.
    private var medium: some View {
        VStack(alignment: .leading, spacing: 0) {
            mediumHeading
                .padding(.bottom, 2)
            // Today's columns, the feed's a little wider (4 : 3 : 3), with hairlines between.
            GeometryReader { geo in
                let unit = (geo.size.width - 2 * StripRule.width) / 10
                HStack(alignment: .center, spacing: 0) {
                    Group {
                        if let n = s.nursing {
                            SinceColumn(label: "Total") { TotalTimerText(state: n) }
                        } else {
                            SinceColumn(label: s.bottleIsLatest ? "Bottle" : "Feed") { Text(Fmt.since(s.lastFedAt, now: entry.date)) }
                        }
                    }
                    .frame(width: unit * 4, alignment: .leading)
                    StripRule()
                    SinceColumn(label: "Pee") { Text(Fmt.since(s.lastPee, now: entry.date)) }
                        .frame(width: unit * 3, alignment: .leading)
                    StripRule()
                    SinceColumn(label: "Poop") { Text(Fmt.since(s.lastPoop, now: entry.date)) }
                        .frame(width: unit * 3, alignment: .leading)
                }
            }
            .frame(height: 46)
            Spacer(minLength: 8)
            HStack(spacing: 8) {
                if let n = s.nursing {
                    SideActionTile(snapshot: s, state: n)
                    DoneTileButton()
                } else {
                    SideActionTile(snapshot: s, state: nil)
                }
                DiaperTileButton(kind: .pee, title: "Pee", tint: Theme.pee, snapshot: s, now: entry.date)
                DiaperTileButton(kind: .poop, title: "Poop", tint: Theme.poop, snapshot: s, now: entry.date)
            }
            .frame(height: 58)
        }
    }

    /// "Since last", or during a feed what's running, after the side's glyph: "Feeding · Left".
    @ViewBuilder private var mediumHeading: some View {
        if let n = s.nursing {
            let tint = n.runningSide.map { Theme.color($0) } ?? Color.secondary
            HStack(spacing: 5) {
                Glyph(n.isPaused ? "pause" : "nursing", size: 13)
                Text(n.feedingLabel)
            }
            .font(.allo(.caption, .semibold))
            .foregroundStyle(tint)
        } else {
            Text("Since last")
                .font(.allo(.caption, .semibold))
                .foregroundStyle(.secondary)
        }
    }

    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            AccessoryCircularView(snapshot: s)
        }
        .widgetLabel { AccessoryCircularLabel(snapshot: s) }
    }

    private var rectangular: some View {
        AccessoryRectangularView(snapshot: s, now: entry.date)
    }

    private var inline: some View {
        AccessoryInlineView(snapshot: s, now: entry.date)
    }
}

/// One of Today's since columns: the figure, then what it's for.
struct SinceColumn<Value: View>: View {
    let label: String
    @ViewBuilder let value: Value

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            value
                .font(Theme.figure(24, .semibold))
                .foregroundStyle(Theme.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                // A figure shrunk to fit keeps its line's height, so the labels stay level.
                .frame(height: 29, alignment: .leading)
            Text(label)
                .font(.allo(.caption))
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
    }
}

/// The hairline between since columns, as on Today.
struct StripRule: View {
    static let width: CGFloat = 21
    var body: some View {
        Rectangle().fill(Theme.hairline).frame(width: 1, height: 34).padding(.horizontal, 10)
    }
}

/// The side's tile: Start the side up next (solid, outlined at Midnight), or during a feed pause the
/// side in use (solid) or resume it (tinted), as on Today and Android's widget.
struct SideActionTile: View {
    let snapshot: WidgetSnapshot
    let state: NursingActivityAttributes.ContentState?
    @Environment(\.midnight) private var midnight

    var body: some View {
        let side = state.map { $0.runningSide ?? $0.lastSide ?? snapshot.nextSide } ?? snapshot.nextSide
        let paused = state?.isPaused ?? false
        let verb = state == nil ? "Start" : paused ? "Resume" : "Pause"
        Button(intent: NursingTapIntent(side: side)) {
            ActionTile(title: "\(verb) \(side.name)", look: Theme.tile(Theme.color(side), filled: !paused, midnight: midnight, outlined: true)) {
                Glyph(state == nil || paused ? "play" : "pause", size: 18)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(verb) \(side.name.lowercased()) side")
    }
}

// MARK: - Quick log widget (small)

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigQuickLog", provider: SprigProvider()) { entry in
            QuickLogSmallView(snapshot: entry.snapshot, now: entry.date)
                .font(.allo(.body))
                .midnight(entry.midnight)
                // iOS draws the background outside the view's traits, so Midnight's black is named.
                .containerBackground(entry.midnight ? Theme.midnightPaper : Theme.paper, for: .widget)
        }
        .configurationDisplayName("Quick Log")
        .description("Start the side up next, or log a pee, poop or both, without opening the app.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

// MARK: - Control Center / Lock Screen / Action button controls
// Controls draw in the system's own UI and take only SF Symbols, so they keep the closest matches.

struct LogPeeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.pee") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .pee)) {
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
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .poop)) {
                Label("Log Poop", systemImage: "circle.fill")
            }
        }
        .displayName("Log Poop")
        .description("Logs a dirty diaper.")
    }
}

struct LogPeeAndPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.both") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .both)) {
                Label("Log Pee + Poop", systemImage: "drop.circle.fill")
            }
        }
        .displayName("Log Pee + Poop")
        .description("Logs a wet and dirty diaper.")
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

/// The small Quick Log widget: one big feed button that also says how long since the last feed,
/// over a row of diaper tiles, as on Today. During a feed the big button pauses or resumes the side in
/// use and the row switches sides or finishes.
struct QuickLogSmallView: View {
    let snapshot: WidgetSnapshot
    let now: Date
    @Environment(\.midnight) private var midnight

    var body: some View {
        VStack(spacing: 8) {
            if let n = snapshot.nursing {
                nursingButton(n)
                HStack(spacing: 6) {
                    OtherSideTileButton(snapshot: snapshot, state: n)
                    DoneTileButton()
                }
                .frame(height: 52)
            } else {
                startButton
                HStack(spacing: 6) {
                    DiaperTileButton(kind: .pee, title: "Pee", tint: Theme.pee, snapshot: snapshot, now: now)
                    DiaperTileButton(kind: .poop, title: "Poop", tint: Theme.poop, snapshot: snapshot, now: now)
                    DiaperTileButton(kind: .both, title: "Both", tint: nil, snapshot: snapshot, now: now)
                }
                .frame(height: 52)
            }
        }
        .padding(10)
        .buttonStyle(.plain)
    }

    // MARK: Idle

    private var startButton: some View {
        let side = snapshot.nextSide
        let look = Theme.tile(Theme.color(side), filled: true, midnight: midnight, outlined: true)
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 5) {
                    Glyph("play", size: 14)
                    Text("Start \(side.name)").font(.allo(.headline))
                }
                Text(lastFed)
                    .font(.allo(.caption))
                    .opacity(0.85)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .foregroundStyle(look.ink)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .tileBackground(ContainerRelativeShape(), look)
        }
        .accessibilityLabel("Start \(side.name.lowercased()) side. \(lastFed)")
    }

    private var lastFed: String {
        guard let date = snapshot.lastFedAt else { return "No feeds yet" }
        return "Fed \(Fmt.ago(date, now: now))"
    }

    // MARK: Nursing

    private func nursingButton(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = n.runningSide ?? n.lastSide ?? snapshot.nextSide
        let look = Theme.tile(Theme.color(side), filled: !n.isPaused, midnight: midnight, outlined: true)
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 5) {
                    Text(n.feedingLabel)
                        .font(.allo(.caption, .semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                    Glyph(n.isPaused ? "play" : "pause", size: 14)
                }
                SideTimerText(side: side, state: n)
                    .font(Theme.figure(28))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .foregroundStyle(look.ink)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .tileBackground(ContainerRelativeShape(), look)
        }
        .accessibilityLabel(n.isPaused ? "Resume \(side.name.lowercased()) side" : "Pause \(side.name.lowercased()) side")
    }
}

/// A diaper button, as on Today: pee and poop solid in their colors, both on wash with its glyph in
/// both colors. Its glyph sits above the word, as on Today's small tiles. Shows a check for a few
/// seconds after a tap.
struct DiaperTileButton: View {
    let kind: DiaperKind
    let title: String
    let tint: Color?
    let snapshot: WidgetSnapshot
    let now: Date
    @Environment(\.midnight) private var midnight

    var body: some View {
        let logged = snapshot.quickLog.map { $0.kind == kind && $0.isShowing(at: now) } ?? false
        let look = tint.map { Theme.tile($0, filled: true, midnight: midnight) } ?? (Theme.wash, Theme.ink, .clear)
        Button(intent: QuickLogDiaperIntent(kind: kind)) {
            ActionTile(title: logged ? "Logged" : title, look: look) {
                if logged {
                    Glyph("check", size: 18)
                } else if tint != nil {
                    Glyph(kind == .pee ? "pee" : "poop", size: 18)
                } else {
                    DiaperGlyph(kind: kind, size: 18)
                }
            }
            .invalidatableContent()
        }
        .buttonStyle(.plain)
        .accessibilityLabel(logged ? "\(title) logged" : "Log \(title.lowercased())")
    }
}

/// During a feed: switches to the other side, or resumes on it when paused. Tinted in its side's
/// color, as Today's other-side tile.
struct OtherSideTileButton: View {
    let snapshot: WidgetSnapshot
    let state: NursingActivityAttributes.ContentState
    @Environment(\.midnight) private var midnight

    var body: some View {
        let side = (state.runningSide ?? state.lastSide ?? snapshot.nextSide).other
        Button(intent: NursingTapIntent(side: side)) {
            ActionTile(title: side.name, look: Theme.tile(Theme.color(side), filled: false, midnight: midnight)) {
                Glyph(state.isPaused ? "play" : "switchSides", size: 18)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(state.isPaused ? "Resume on \(side.name.lowercased()) side" : "Switch to \(side.name.lowercased()) side")
    }
}

/// Finishes the feed: solid ink with a check, as Today's Done.
struct DoneTileButton: View {
    @Environment(\.midnight) private var midnight

    var body: some View {
        Button(intent: FinishNursingIntent()) {
            ActionTile(title: "Done", look: Theme.tile(Theme.ink, filled: true, midnight: midnight)) {
                Glyph("check", size: 18)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Finish feed")
    }
}

/// A small tile: its glyph over its name, in the look's ink, as Today's small tiles.
struct ActionTile<Icon: View>: View {
    let title: String
    let look: (fill: Color, ink: Color, outline: Color)
    @ViewBuilder let icon: Icon

    var body: some View {
        VStack(spacing: 3) {
            icon
            Text(title)
                .font(.allo(.caption, .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .foregroundStyle(look.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .tileBackground(RoundedRectangle(cornerRadius: Theme.corner, style: .continuous), look)
        .contentShape(Rectangle())
    }
}
