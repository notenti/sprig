import SwiftUI

/// Feeding: nursing on either side, or a bottle. Each nursing feed starts on the side the last one finished on, so the sides take turns leading.
/// Idle, it shows how the last feed went and which side to start on. While feeding, it keeps its title
/// with Done beside it, and each side keeps its own time in a tile. Tap a side to switch, the running one
/// to pause. The feed's total runs in the strip at the top of Today.
struct NursingSection: View {
    let feed: Feed?
    let lastFeed: Feed?
    var lastBottle: Event? = nil
    /// A bottle being timed. Finishing it opens the bottle sheet for the amount.
    var runningBottle: Event? = nil
    /// Opens the bottle sheet, where the contents and amount are chosen, or a timer started.
    var onBottle: () -> Void = {}
    var onFinishBottle: (Event) -> Void = { _ in }

    @State private var tick = 0
    @State private var confirmDiscard = false
    @State private var confirmDiscardBottle = false
    @State private var confirmOtherSide = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var next: Side { lastFeed?.nextStartSide ?? .left }

    var body: some View {
        Group {
            if let feed {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    active(feed, now: context.date)
                }
            } else if let runningBottle {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    bottleActive(runningBottle, now: context.date)
                }
                .transition(.blurReplace)
            } else {
                idle
            }
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: tick)
        .confirmationDialog("Discard this feed?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Discard Feed", role: .destructive) { withAnimation { Tracker.shared.discardActiveFeed() } }
        }
        .onChange(of: AppRouter.shared.pendingOtherSide, initial: true) { _, side in
            // A widget's button for the side that isn't up next lands here to ask the same question.
            guard let side else { return }
            AppRouter.shared.pendingOtherSide = nil
            if feed == nil, side == next.other { confirmOtherSide = true }
        }
        // Starting off the suggested side is allowed, but asked about, since the sides take turns leading.
        .confirmationDialog("Start on \(next.other.name)?", isPresented: $confirmOtherSide, titleVisibility: .visible) {
            Button("Start \(next.other.name)") { start(next.other) }
            Button("Start \(next.name)") { start(next) }
        } message: {
            Text("The last feed finished on \(next.name), so \(next.name) is up next.")
        }
        .confirmationDialog("Discard this bottle?", isPresented: $confirmDiscardBottle, titleVisibility: .visible) {
            Button("Discard Bottle", role: .destructive) { withAnimation { Tracker.shared.discardBottle() } }
        }
    }

    // MARK: Idle

    /// Whichever came last, nursing or a bottle.
    private var latest: Date? {
        [lastFeed?.start, lastBottle?.date].compactMap { $0 }.max()
    }

    private func caption(now: Date) -> String {
        if let lastBottle, lastBottle.date >= (lastFeed?.start ?? .distantPast) {
            let contents = lastBottle.contents.map { " of \($0.title.lowercased())" } ?? ""
            let amount = lastBottle.amountML.map(Units.volume) ?? "Bottle"
            return "\(amount)\(contents) · \(Fmt.ago(lastBottle.date, now: now))"
        }
        if let lastFeed {
            return "Nursed \(Fmt.duration(lastFeed.totalSeconds())) · \(Fmt.ago(lastFeed.start, now: now))"
        }
        return "Not logged yet"
    }

    /// The last feed's sides in the order they were fed, one a line: "Right 6m" over "then Left 13s".
    private func runsList(_ runs: [SideRun]) -> some View {
        VStack(alignment: .trailing, spacing: 2) {
            ForEach(Array(runs.enumerated()), id: \.offset) { i, run in
                (i == 0 ? Text("") : Text("then ").foregroundStyle(.secondary))
                    + Text("\(run.side.name) \(Fmt.duration(run.seconds))").foregroundStyle(Theme.color(run.side))
            }
        }
        .font(.allo(.subheadline, .medium))
        .monospacedDigit()
        .lineLimit(1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(runs.map { "\($0.side.name) \(Fmt.duration($0.seconds))" }.joined(separator: ", then "))
    }

    private var idle: some View {
        VStack(alignment: .leading, spacing: 16) {
            // Title and when on the left; which sides, in order, on the right.
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    SectionHeader("Feed", glyph: Glyph.feed, tint: Theme.ink, bounce: latest)
                    TimelineView(.everyMinute) { context in
                        Text(caption(now: context.date))
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                            .monospacedDigit()
                            .contentTransition(.numericText())
                    }
                }
                Spacer(minLength: 0)
                if let lastFeed {
                    runsList(lastFeed.runs())
                        .padding(.top, 4)
                }
            }

            HStack(spacing: 10) {
                Button { start(next) } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill")
                            .font(.allo(.subheadline))
                            .symbolEffect(.wiggle.forward, options: .repeat(.periodic(delay: 6)), isActive: true)
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Start \(next.name)")
                                .font(.allo(.body, .semibold))
                            Text(lastFeed == nil ? "First feed" : "Where you left off")
                                .font(.allo(.footnote))
                                .opacity(0.8)
                        }
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.solid(Theme.color(next)))
                .accessibilityLabel("Start \(next.name.lowercased()) side")
                .accessibilityHint(lastFeed == nil ? "First feed" : "Suggested: the last feed finished on this side")

                Button {
                    if lastFeed == nil { start(next.other) } else { confirmOtherSide = true }
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: "play.fill")
                            .font(.allo(size: 15))
                            .foregroundStyle(Theme.color(next.other))
                            .frame(height: 26)
                        Text(next.other.name)
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
                    .frame(width: 64)
                    .frame(minHeight: 52)
                }
                .buttonStyle(.tinted(Theme.color(next.other)))
                .accessibilityLabel("Start \(next.other.name.lowercased()) side instead")
                .accessibilityHint(lastFeed == nil ? "" : "Asks first, since \(next.name.lowercased()) is up next")

                Button(action: onBottle) {
                    VStack(spacing: 2) {
                        Image(systemName: EventKind.bottle.glyph)
                            .font(.allo(size: 20, .medium))
                            .foregroundStyle(Theme.bottle)
                            .frame(height: 26)
                            .symbolEffect(.bounce, value: lastBottle?.date)
                        Text("Bottle")
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
                    .frame(width: 64)
                    .frame(minHeight: 52)
                }
                .buttonStyle(.tinted(Theme.bottle))
                .accessibilityLabel("Log a bottle")
                .accessibilityHint("Opens a sheet to pick the contents and amount")
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func start(_ side: Side) {
        withAnimation(.snappy) { Tracker.shared.tap(side) }
        tick += 1
    }

    // MARK: Bottle being timed

    private func bottleActive(_ bottle: Event, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Circle().fill(Theme.live).frame(width: 7, height: 7)
                        Text("Bottle\(bottle.contents.map { " of \($0.title.lowercased())" } ?? "")")
                    }
                    .font(.allo(.subheadline, .semibold))
                    .foregroundStyle(Theme.bottle)
                    Text(Fmt.clock(bottle.elapsed(now: now)))
                        .font(Theme.figure(44))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                }
                Spacer()
                tippingBottle
                    .padding(.bottom, 8)
            }
            .accessibilityElement(children: .combine)

            Text("Started \(bottle.date.formatted(.dateTime.hour().minute()))")
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)

            HStack(spacing: 10) {
                Button {
                    onFinishBottle(bottle)
                } label: {
                    Label("Done", systemImage: "checkmark")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                .buttonStyle(.solid(Theme.bottle))
                .accessibilityHint("Stops the timer and asks how much was fed")

                Menu {
                    Button("Discard Bottle", systemImage: "trash", role: .destructive) { confirmDiscardBottle = true }
                } label: {
                    Image(systemName: "ellipsis")
                        .frame(width: 20)
                        .frame(maxHeight: .infinity)
                }
                .buttonStyle(.line)
                .accessibilityLabel("More")
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    /// The bottle tips back and forth while it's being fed. Still with Reduce Motion.
    private var tippingBottle: some View {
        Image(systemName: EventKind.bottle.glyph)
            .font(.allo(size: 34, .medium))
            .foregroundStyle(Theme.bottle)
            .phaseAnimator(reduceMotion ? [0.0] : [-24.0, -8.0]) { view, angle in
                view.rotationEffect(.degrees(angle), anchor: .bottom)
            } animation: { _ in .easeInOut(duration: 1.1) }
            .accessibilityHidden(true)
    }

    // MARK: Active

    /// The Feed header with Done beside it, then the two sides. Tapping the running side pauses it,
    /// so there's no separate Pause button.
    private func active(_ feed: Feed, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                feedTitle(feed)
                Spacer(minLength: 0)
                HStack(spacing: 8) {
                    doneButton
                    moreMenu
                }
                .fixedSize()
            }

            HStack(spacing: 10) {
                ForEach(Side.allCases) { side in
                    sideTile(side, feed: feed, now: now)
                }
            }
        }
    }

    /// "Feed", like the other sections, with when it started (or that it's paused) underneath.
    private func feedTitle(_ feed: Feed) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionHeader("Feed", glyph: Glyph.feed, tint: Theme.ink)
            Text("\(feed.isPaused ? "Paused" : "Feeding") · started \(feed.start.formatted(.dateTime.hour().minute()))")
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    private var doneButton: some View {
        Button {
            withAnimation(.snappy) { Tracker.shared.finish() }
            tick += 1
        } label: {
            Label("Done", systemImage: "checkmark")
                .frame(maxHeight: .infinity)
        }
        .buttonStyle(LineButtonStyle(prominent: true, compact: true))
    }

    private var moreMenu: some View {
        Menu {
            Button("Discard Feed", systemImage: "trash", role: .destructive) { confirmDiscard = true }
        } label: {
            Image(systemName: "ellipsis")
                .frame(width: 18)
                .frame(maxHeight: .infinity)
        }
        .buttonStyle(LineButtonStyle(compact: true))
        .accessibilityLabel("More")
    }

    /// A side's cup and name over its time, and what a tap does: switch to it, or pause it.
    private func sideTile(_ side: Side, feed: Feed, now: Date) -> some View {
        let running = feed.runningSide == side
        let seconds = feed.seconds(side, now: now)
        let color = Theme.color(side)

        return Button { start(side) } label: {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Cups(side: side, size: 12, tint: running ? Theme.paper : nil)
                            .frame(width: 12 * Cups.aspect, height: 12)
                        Text(side.name).font(.allo(.subheadline, .semibold))
                    }
                    Text(Fmt.clock(seconds))
                        .font(Theme.figure(22))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                Spacer(minLength: 0)
                Image(systemName: running ? "pause.fill" : "play.fill")
                    .font(.allo(.footnote))
                    .opacity(0.8)
            }
            .foregroundStyle(running ? Theme.paper : color)
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                    .fill(running ? color : Theme.tint(color))
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(side.name) side")
        .accessibilityValue(running ? "Running, \(Fmt.duration(seconds))" : Fmt.duration(seconds))
        .accessibilityHint(running ? "Pauses the timer" : "Switches to this side")
    }
}
