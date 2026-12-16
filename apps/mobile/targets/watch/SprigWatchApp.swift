import SwiftUI
import WatchKit

// The Apple Watch app: three pages, one job each (Feed, Diaper, Sleep), moved between with the crown. Each page
// answers "how long since…" in one big figure and gives one big button for what comes next. Taps go to the phone,
// which writes them (WatchModel).

@main
struct SprigWatchApp: App {
    @WKApplicationDelegateAdaptor private var delegate: WatchAppDelegate
    @State private var model = WatchModel.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .onAppear { model.start() }
        }
    }
}

/// Which page the app opens on.
enum Page: Hashable { case feed, diaper, sleep }

struct RootView: View {
    @Environment(WatchModel.self) private var model
    @State private var page = Page.feed

    var body: some View {
        NavigationStack {
            TabView(selection: $page) {
                FeedPage().tag(Page.feed)
                DiaperPage().tag(Page.diaper)
                SleepPage().tag(Page.sleep)
            }
            .tabViewStyle(.verticalPage)
            .navigationDestination(for: BottleRoute.self) { _ in BottleView() }
        }
        .tint(Theme.ink)
        // A complication opens the page it shows (sprig-watch://diaper).
        .onOpenURL { url in
            switch url.host() {
            case "diaper": page = .diaper
            case "sleep": page = .sleep
            default: page = .feed
            }
        }
    }
}

// MARK: - Pieces

/// The page's name in the top bar, in Allo.
struct PageTitle: ViewModifier {
    let title: String
    func body(content: Content) -> some View {
        content.toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Text(title).font(.allo(15, .semibold)).foregroundStyle(Theme.ink)
            }
        }
    }
}

extension View {
    func pageTitle(_ title: String) -> some View { modifier(PageTitle(title: title)) }
}

/// A page: its big figure and the line under it, then its buttons at the bottom.
struct PageLayout<Buttons: View>: View {
    let figure: String
    let line: String
    @ViewBuilder let buttons: Buttons

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(figure)
                .font(.allo(34, .semibold, relativeTo: .title))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .contentTransition(.numericText())
            Text(line)
                .font(.allo(13, relativeTo: .footnote))
                .foregroundStyle(Theme.secondary)
                .lineLimit(2)
                .padding(.top, Space.part)
            Spacer(minLength: Space.near)
            buttons
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// How a tile looks: solid (the one main tap), tinted (another choice of a colored thing), wash (neutral) or, for
/// the running side, tinted with an outline.
struct Look {
    var fill: Color
    var ink: Color
    var outline: Color = .clear

    static func solid(_ c: Color) -> Look { Look(fill: c, ink: Theme.paper) }
    static func tinted(_ c: Color) -> Look { Look(fill: Theme.tint(c), ink: c) }
    static func live(_ c: Color) -> Look { Look(fill: Theme.tint(c), ink: c, outline: c) }
    static let wash = Look(fill: Theme.wash, ink: Theme.ink)
}

/// A tile: a rounded block in its look, the whole of it the button. Pressing dims it a little (no movement, so
/// nothing to turn off under Reduce Motion).
struct TileStyle: ButtonStyle {
    let look: Look
    var height: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.allo(17, .semibold))
            .foregroundStyle(look.ink)
            .frame(maxWidth: .infinity, minHeight: height, maxHeight: height)
            .background {
                RoundedRectangle(cornerRadius: Theme.tile, style: .continuous)
                    .fill(look.fill)
                    .overlay(RoundedRectangle(cornerRadius: Theme.tile, style: .continuous).strokeBorder(look.outline, lineWidth: 2))
            }
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

/// A glyph and its word in a row: a wide button.
struct RowLabel: View {
    let glyph: String?
    let word: String
    var body: some View {
        HStack(spacing: Space.part) {
            if let glyph { Glyph(glyph, size: 16) }
            Text(word).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

/// A glyph over its word: a square-ish tile.
struct StackLabel<G: View>: View {
    let word: String
    @ViewBuilder let glyph: G
    var body: some View {
        VStack(spacing: Space.part) {
            glyph
            Text(word).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

// MARK: - Feed

struct BottleRoute: Hashable {}

struct FeedPage: View {
    @Environment(WatchModel.self) private var model

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let s = model.snapshot
            if let n = s.nursing {
                FeedingView(nursing: n, now: context.date)
            } else {
                idle(s, now: context.date)
            }
        }
        .pageTitle(model.snapshot.nursing == nil ? "Feed" : "Feeding")
    }

    private func idle(_ s: WatchSnapshot, now: Date) -> some View {
        let next = s.nextSide
        let line: String = if let fed = s.lastFedAt {
            "since \(fed == s.lastBottle ? "a bottle" : "a feed") · \(model.time(fed))"
        } else {
            "No feeds yet"
        }
        return PageLayout(figure: s.lastFedAt.map { Fmt.since($0, now: now) } ?? "—", line: line) {
            Button { model.perform(.start(next)) } label: {
                RowLabel(glyph: "play", word: "Start \(next.name.lowercased())")
            }
            .buttonStyle(TileStyle(look: .solid(Theme.color(next)), height: 64))
            .accessibilityLabel("Start \(next.name.lowercased()) side")

            HStack(spacing: Space.near) {
                Button { model.perform(.start(next.other)) } label: {
                    RowLabel(glyph: "play", word: next.other.name)
                }
                .buttonStyle(TileStyle(look: .tinted(Theme.color(next.other)), height: 44))
                .accessibilityLabel("Start \(next.other.name.lowercased()) side instead")

                NavigationLink(value: BottleRoute()) {
                    RowLabel(glyph: "bottle", word: "Bottle")
                }
                .buttonStyle(TileStyle(look: .tinted(Theme.heather), height: 44))
            }
            .font(.allo(15, .semibold))
            .padding(.top, Space.near)
        }
    }
}

/// During a feed: the two sides, as on Today. The running one is outlined and ticks; tap it to pause, tap the
/// other to switch. Done saves the feed.
struct FeedingView: View {
    @Environment(WatchModel.self) private var model
    let nursing: Nursing
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(nursing.isPaused ? "Paused · \(Fmt.duration(nursing.total(at: now))) in all" : "\(Fmt.duration(nursing.total(at: now))) in all")
                .font(.allo(13, relativeTo: .footnote))
                .foregroundStyle(Theme.secondary)
                .monospacedDigit()
            HStack(spacing: Space.near) {
                side(.left)
                side(.right)
            }
            .padding(.top, Space.near)
            Spacer(minLength: Space.near)
            Button { model.perform(.finish) } label: {
                RowLabel(glyph: "check", word: "Done")
            }
            .buttonStyle(TileStyle(look: .solid(Theme.ink), height: 48))
            .accessibilityLabel("Done, save the feed")
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func side(_ side: Side) -> some View {
        let running = nursing.runningSide == side
        let seconds = nursing.seconds(side, at: now)
        return Button { model.perform(.tap(side)) } label: {
            VStack(spacing: Space.part) {
                Glyph(running ? "pause" : "play", size: 16)
                Text(side.name).font(.allo(15, .semibold))
                Text(Fmt.duration(seconds, seconds: running || seconds < 60))
                    .font(.allo(17, .semibold))
                    .monospacedDigit()
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
        .buttonStyle(TileStyle(look: running ? .live(Theme.color(side)) : .tinted(Theme.color(side)), height: 96))
        .accessibilityLabel(running ? "Pause \(side.name.lowercased())" : "Switch to \(side.name.lowercased())")
    }
}

// MARK: - Bottle

/// A bottle, logged in one go: turn the crown for the amount (starting from the last bottle's), pick what was in
/// it, and Log.
struct BottleView: View {
    @Environment(WatchModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    /// In the shown unit: mL, or ounces.
    @State private var amount: Double = 0
    @State private var contents: BottleContents = .breastMilk
    @State private var ready = false

    private var metric: Bool { model.usesMetric }
    private var step: Double { metric ? 10 : 0.5 }
    private var range: ClosedRange<Double> { metric ? 10...360 : 0.5...12 }
    private var ml: Double { metric ? amount : amount * Units.mlPerOunce }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(Units.volume(ml, metric: metric))
                .font(.allo(34, .semibold, relativeTo: .title))
                .monospacedDigit()
                .contentTransition(.numericText())
                .focusable()
                .digitalCrownRotation($amount, from: range.lowerBound, through: range.upperBound, by: step,
                                      sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
            Text("Turn the crown to change")
                .font(.allo(13, relativeTo: .footnote))
                .foregroundStyle(Theme.secondary)
                .padding(.top, Space.part)
            Spacer(minLength: Space.near)
            HStack(spacing: Space.near) {
                chip(.breastMilk)
                chip(.formula)
            }
            Button {
                model.perform(.bottle(ml, contents))
                dismiss()
            } label: {
                RowLabel(glyph: "bottle", word: "Log \(Units.volume(ml, metric: metric))")
            }
            .buttonStyle(TileStyle(look: .solid(Theme.heather), height: 52))
            .padding(.top, Space.near)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .pageTitle("Bottle")
        .onAppear {
            guard !ready else { return }
            ready = true
            let s = model.snapshot
            let last = s.lastBottleML ?? 90
            amount = metric ? (last / step).rounded() * step : (last / Units.mlPerOunce / step).rounded() * step
            amount = min(max(amount, range.lowerBound), range.upperBound)
            contents = s.lastBottleContents ?? .breastMilk
        }
    }

    /// What was in it: the picked one solid ink, the other on wash.
    private func chip(_ c: BottleContents) -> some View {
        Button { contents = c } label: {
            Text(c.name).font(.allo(13, .semibold)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .buttonStyle(TileStyle(look: contents == c ? .solid(Theme.ink) : .wash, height: 44))
        .accessibilityAddTraits(contents == c ? .isSelected : [])
    }
}

// MARK: - Diaper

struct DiaperPage: View {
    @Environment(WatchModel.self) private var model
    /// The tile just tapped, which says Logged for a moment.
    @State private var logged: DiaperKind?

    var body: some View {
        TimelineView(.everyMinute) { context in
            let s = model.snapshot
            let line: String = if let words = s.lastDiaperWords { "since \(words)" } else { s.isPotty ? "Nothing logged yet" : "No diapers yet" }
            PageLayout(figure: s.lastDiaper.map { Fmt.since($0, now: context.date) } ?? "—", line: line) {
                HStack(spacing: Space.near) {
                    tile(.pee, color: Theme.rain, word: "Pee", glyph: "pee")
                    tile(.poop, color: Theme.bark, word: "Poop", glyph: "poop")
                }
                Button { log(.both) } label: {
                    HStack(spacing: Space.part) {
                        if logged == .both { Glyph("check", size: 16) } else { BothGlyph() }
                        Text(logged == .both ? "Logged" : "Both")
                    }
                }
                .buttonStyle(TileStyle(look: .wash, height: 44))
                .font(.allo(15, .semibold))
                .padding(.top, Space.near)
                .accessibilityLabel("Log pee and poop")
            }
        }
        .pageTitle(model.snapshot.isPotty ? "Potty" : "Diaper")
    }

    private func tile(_ kind: DiaperKind, color: Color, word: String, glyph: String) -> some View {
        Button { log(kind) } label: {
            StackLabel(word: logged == kind ? "Logged" : word) {
                Glyph(logged == kind ? "check" : glyph, size: 18)
            }
        }
        .buttonStyle(TileStyle(look: .solid(color), height: 64))
        .accessibilityLabel("Log \(word.lowercased())")
    }

    private func log(_ kind: DiaperKind) {
        model.perform(.diaper(kind, potty: model.snapshot.isPotty))
        logged = kind
        Task {
            try? await Task.sleep(for: .seconds(2))
            if logged == kind { logged = nil }
        }
    }
}

// MARK: - Sleep

struct SleepPage: View {
    @Environment(WatchModel.self) private var model

    var body: some View {
        TimelineView(.everyMinute) { context in
            let s = model.snapshot
            if let start = s.sleepStart {
                PageLayout(figure: Fmt.since(start, now: context.date), line: "asleep since \(model.time(start))") {
                    Button { model.perform(.sleepStop) } label: {
                        RowLabel(glyph: nil, word: "Woke up")
                    }
                    .buttonStyle(TileStyle(look: .solid(Theme.ink), height: 64))
                    .accessibilityLabel("Woke up, stop the sleep")
                }
            } else {
                let line = s.sleepEnd.map { "awake since \(model.time($0))" } ?? "No sleep logged yet"
                PageLayout(figure: s.sleepEnd.map { Fmt.since($0, now: context.date) } ?? "—", line: line) {
                    Button { model.perform(.sleepStart) } label: {
                        RowLabel(glyph: "sleep", word: "Fell asleep")
                    }
                    .buttonStyle(TileStyle(look: .solid(Theme.dusk), height: 64))
                    .accessibilityLabel("Fell asleep, start the sleep")
                }
            }
        }
        .pageTitle("Sleep")
    }
}
