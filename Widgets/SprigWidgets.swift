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
        LogPeeAndPoopControl()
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
        Cups(side: side, size: size * 0.7)
            .widgetAccentable()
    }
}

struct TileButtonLabel<Icon: View>: View {
    let title: String
    var filled = false
    let icon: Icon
    var tint: Color? = nil
    /// Two or more colors blend left to right, as for Both (pee and poop).
    var blend: [Color] = []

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
        .foregroundStyle(filled ? Theme.paper : Theme.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            let shape = RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
            if blend.count > 1 && !filled {
                shape.fill(LinearGradient(colors: blend.map { Theme.tint($0) },
                                          startPoint: .leading, endPoint: .trailing))
            } else {
                shape.fill(filled ? (tint ?? Theme.moss) : tint.map { Theme.tint($0) } ?? Theme.wash)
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

    var body: some View {
        let color = Theme.color(side)
        VStack(spacing: 4) {
            Image(systemName: symbol).font(.allo(size: 18))
            HStack(spacing: 4) {
                Text(side.name).fontWeight(.semibold)
                caption
            }
            .font(.allo(.caption2))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .foregroundStyle(filled ? Theme.paper : color)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                .fill(filled ? color : Theme.tint(color))
        }
    }
}

/// Idle side buttons, as on Today: the side up next filled and saying "Start Left", the other side
/// a softer tile with a play and its name.
struct StartSideTile: View {
    let side: Side
    let suggested: Bool

    var body: some View {
        let color = Theme.color(side)
        VStack(spacing: 4) {
            Image(systemName: "play.fill")
                .font(.allo(size: suggested ? 18 : 15))
                .foregroundStyle(suggested ? Theme.paper : color)
            Text(suggested ? "Start \(side.name)" : side.name)
                .font(.allo(.caption2, suggested ? .semibold : .regular))
                .foregroundStyle(suggested ? Theme.paper : .secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                .fill(suggested ? color : Theme.tint(color))
        }
        .accessibilityLabel(suggested ? "Start \(side.name.lowercased()) side" : "Start \(side.name.lowercased()) side instead")
    }
}

/// A side button during a feed, shared by the widget and the Live Activity.
/// The running side pauses, the other side switches, and when paused either side resumes.
struct NursingSideButton: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        let running = state.runningSide == side
        let symbol = running ? "pause.fill" : state.isPaused ? "play.fill" : "arrow.left.arrow.right"
        Button(intent: NursingTapIntent(side: side)) {
            SideTile(side: side, symbol: symbol, filled: running) {
                // A live timer takes all the width it can, so pin it to stay beside its cups.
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
            TileButtonLabel(title: "Done") { Image(systemName: "checkmark") }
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
                .containerBackground(Theme.paper, for: .widget)
        }
        .configurationDisplayName("Since Last")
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
                    Image(systemName: EventKind.bottle.glyph).foregroundStyle(Theme.bottle)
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
                if n.isPaused {
                    Image(systemName: "pause.fill").imageScale(.small)
                    Text("Paused on \(side.name)")
                } else {
                    Circle().fill(Theme.live).frame(width: 6, height: 6)
                    Text("On \(side.name)")
                }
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
                Image(systemName: Glyph.pee).foregroundStyle(Theme.pee)
                Text(Fmt.since(s.lastPee, now: entry.date))
            }
            HStack(spacing: 3) {
                Image(systemName: Glyph.poop).imageScale(.small).foregroundStyle(Theme.poop)
                Text(Fmt.since(s.lastPoop, now: entry.date))
            }
        }
        .font(.allo(.caption))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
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
            QuickButtons(snapshot: s, now: entry.date)
                .frame(width: 148)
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

/// 2×2 grid of one-tap actions. Turns into a nursing remote while a feed is running.
struct QuickButtons: View {
    let snapshot: WidgetSnapshot
    /// The timeline entry's date, which decides whether a just-tapped tile still says "Logged".
    var now: Date = .now

    var body: some View {
        // Rows of equal-width tiles: three diaper kinds over two sides, so no shared columns.
        VStack(spacing: 6) {
            if let n = snapshot.nursing {
                HStack(spacing: 6) {
                    sideButton(.left, n)
                    sideButton(.right, n)
                }
                NursingDoneButton()
            } else {
                HStack(spacing: 6) {
                    diaperButton(.pee, title: "Pee", tint: Theme.pee)
                    diaperButton(.poop, title: "Poop", tint: Theme.poop)
                    // Most diapers are both, so it gets its own tap rather than two.
                    diaperButton(.both, title: "Both", blend: [Theme.pee, Theme.poop])
                }
                // The side up next spans two diaper tiles; the other side takes the third and asks first.
                GeometryReader { geo in
                    let third = (geo.size.width - 12) / 3
                    HStack(spacing: 6) {
                        Button(intent: NursingTapIntent(side: snapshot.nextSide)) {
                            StartSideTile(side: snapshot.nextSide, suggested: true)
                        }
                        Button(intent: StartOtherSideIntent(side: snapshot.nextSide.other)) {
                            StartSideTile(side: snapshot.nextSide.other, suggested: false)
                        }
                        .frame(width: third)
                    }
                }
            }
        }
        .buttonStyle(.plain)
    }

    /// A diaper tile. While the tap is saving the system dims it; once saved it shows a check and
    /// "Logged" for a few seconds, so a tap that worked looks different from one that missed.
    private func diaperButton(_ kind: DiaperKind, title: String, tint: Color? = nil, blend: [Color] = []) -> some View {
        let logged = snapshot.quickLog.map { $0.kind == kind && $0.isShowing(at: now) } ?? false
        return Button(intent: QuickLogDiaperIntent(kind: kind)) {
            TileButtonLabel(title: logged ? "Logged" : title, tint: tint, blend: blend) {
                if logged {
                    Image(systemName: "checkmark")
                } else {
                    DiaperGlyph(kind: kind)
                }
            }
            .invalidatableContent()
            .accessibilityLabel(logged ? "\(title) logged" : "Log \(title.lowercased())")
        }
    }

    private func sideButton(_ side: Side, _ n: NursingActivityAttributes.ContentState) -> some View {
        NursingSideButton(side: side, state: n)
    }
}

// MARK: - Quick log widget (small)

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigQuickLog", provider: SprigProvider()) { entry in
            QuickLogSmallView(snapshot: entry.snapshot, now: entry.date)
                .font(.allo(.body))
                .containerBackground(Theme.paper, for: .widget)
        }
        .configurationDisplayName("Quick Log")
        .description("Start the side up next, or log a pee, poop or both, without opening the app.")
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

struct LogPeeAndPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.both") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .both)) {
                Label("Log Pee + Poop", systemImage: "drop.circle.fill")
            }
        }
        .displayName("Log Pee + Poop")
        .description("Logs a wet and dirty diaper, or opens Sprig to set the amount.")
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
/// over a row of round diaper buttons. During a feed the big button pauses or resumes the side in
/// use and the row switches sides or finishes.
struct QuickLogSmallView: View {
    let snapshot: WidgetSnapshot
    let now: Date

    var body: some View {
        VStack(spacing: 8) {
            if let n = snapshot.nursing {
                nursingButton(n)
                HStack(alignment: .top, spacing: 0) {
                    Spacer(minLength: 0)
                    otherSideButton(n)
                    Spacer(minLength: 0)
                    doneButton
                    Spacer(minLength: 0)
                }
            } else {
                startButton
                HStack(alignment: .top, spacing: 0) {
                    diaperButton(.pee, title: "Pee", tint: Theme.pee)
                    diaperButton(.poop, title: "Poop", tint: Theme.poop)
                    diaperButton(.both, title: "Both", tint: nil)
                }
            }
        }
        .padding(10)
        .buttonStyle(.plain)
    }

    // MARK: Idle

    private var startButton: some View {
        let side = snapshot.nextSide
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 5) {
                    Image(systemName: "play.fill").font(.allo(size: 13))
                    Text("Start \(side.name)").font(.allo(.headline))
                }
                Text(lastFed)
                    .font(.allo(.caption))
                    .opacity(0.85)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .foregroundStyle(Theme.paper)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(ContainerRelativeShape().fill(Theme.color(side)))
        }
        .accessibilityLabel("Start \(side.name.lowercased()) side. \(lastFed)")
    }

    private var lastFed: String {
        guard let date = snapshot.lastFedAt else { return "No feeds yet" }
        return "Fed \(Fmt.ago(date, now: now))"
    }

    /// A round diaper button. Dims while the tap saves, then shows a check for a few seconds.
    private func diaperButton(_ kind: DiaperKind, title: String, tint: Color?) -> some View {
        let logged = snapshot.quickLog.map { $0.kind == kind && $0.isShowing(at: now) } ?? false
        return Button(intent: QuickLogDiaperIntent(kind: kind)) {
            RoundAction(title: logged ? "Logged" : title, fill: tint.map { Theme.tint($0) } ?? Theme.wash) {
                if logged {
                    Image(systemName: "checkmark").foregroundStyle(Theme.ink)
                } else {
                    DiaperGlyph(kind: kind)
                }
            }
            .invalidatableContent()
        }
        .accessibilityLabel(logged ? "\(title) logged" : "Log \(title.lowercased())")
    }

    // MARK: Nursing

    private func nursingButton(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = n.runningSide ?? n.lastSide ?? snapshot.nextSide
        let color = Theme.color(side)
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 5) {
                    Text(n.isPaused ? "Paused on \(side.name)" : "On \(side.name)")
                        .font(.allo(.caption, .semibold))
                    Spacer(minLength: 0)
                    Image(systemName: n.isPaused ? "play.fill" : "pause.fill").font(.allo(size: 13))
                }
                SideTimerText(side: side, state: n)
                    .font(Theme.figure(28))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .foregroundStyle(n.isPaused ? color : Theme.paper)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(ContainerRelativeShape().fill(n.isPaused ? Theme.tint(color) : color))
        }
        .accessibilityLabel(n.isPaused ? "Resume \(side.name.lowercased()) side" : "Pause \(side.name.lowercased()) side")
    }

    /// Switches to the other side, or resumes on it when paused.
    private func otherSideButton(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = (n.runningSide ?? n.lastSide ?? snapshot.nextSide).other
        return Button(intent: NursingTapIntent(side: side)) {
            RoundAction(title: side.name, fill: Theme.tint(Theme.color(side))) {
                Image(systemName: n.isPaused ? "play.fill" : "arrow.left.arrow.right")
                    .foregroundStyle(Theme.color(side))
            }
        }
        .accessibilityLabel(n.isPaused ? "Resume on \(side.name.lowercased()) side" : "Switch to \(side.name.lowercased()) side")
    }

    private var doneButton: some View {
        Button(intent: FinishNursingIntent()) {
            RoundAction(title: "Done", fill: Theme.tint(Theme.moss)) {
                Image(systemName: "checkmark").foregroundStyle(Theme.moss)
            }
        }
        .accessibilityLabel("Finish feed")
    }
}

/// A round button with its name underneath, as in Control Center.
struct RoundAction<Icon: View>: View {
    let title: String
    let fill: Color
    @ViewBuilder let icon: Icon

    var body: some View {
        VStack(spacing: 3) {
            icon
                .font(.allo(size: 15))
                .frame(width: 38, height: 38)
                .background(Circle().fill(fill))
            Text(title)
                .font(.allo(.caption2))
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
    }
}
