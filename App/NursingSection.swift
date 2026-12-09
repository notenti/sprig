import SwiftUI

/// Feeding: nursing on either side, or a bottle. Each nursing feed starts on the side the last one finished on, so the sides take turns leading.
/// Idle, it shows how the last feed went and which side to start on. While feeding, it leads with the
/// side in use and its time; the other side keeps its own time. Tap a side to switch, the running one to pause.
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
        .confirmationDialog("Discard this bottle?", isPresented: $confirmDiscardBottle, titleVisibility: .visible) {
            Button("Discard Bottle", role: .destructive) { withAnimation { Tracker.shared.discardBottle() } }
        }
    }

    // MARK: Idle

    /// Whichever came last, nursing or a bottle.
    private var latest: Date? {
        [lastFeed?.end, lastBottle?.date].compactMap { $0 }.max()
    }

    private func caption(now: Date) -> String {
        if let lastBottle, lastBottle.date >= (lastFeed?.end ?? .distantPast) {
            let contents = lastBottle.contents.map { " of \($0.title.lowercased())" } ?? ""
            let amount = lastBottle.amountML.map(Units.volume) ?? "Bottle"
            return "\(amount)\(contents) · \(Fmt.ago(lastBottle.date, now: now))"
        }
        if let lastFeed {
            return "Nursed \(Fmt.duration(lastFeed.totalSeconds())) · \(Fmt.ago(lastFeed.end ?? lastFeed.start, now: now))"
        }
        return "Not logged yet"
    }

    private var idle: some View {
        VStack(alignment: .leading, spacing: 16) {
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

            if let lastFeed {
                VStack(alignment: .leading, spacing: 6) {
                    SideRunBar(runs: lastFeed.runs())
                    // The bra shows left and right in place, so the order of sides is said in words.
                    if let first = lastFeed.firstSide, let last = lastFeed.lastSide {
                        Text(first == last ? "Started and finished \(first.name)"
                                           : "Started \(first.name), finished \(last.name)")
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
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
                            Text(lastFeed == nil ? "First feed" : "Up next")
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
                .accessibilityHint("Suggested next side")

                Button { start(next.other) } label: {
                    VStack(spacing: 2) {
                        Cups(side: next.other, size: 18)
                            .padding(.bottom, 2)
                        Text(next.other.name)
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
                    .frame(width: 64)
                    .frame(minHeight: 52)
                }
                .buttonStyle(.tinted(Theme.color(next.other)))
                .accessibilityLabel("Start \(next.other.name.lowercased()) side instead")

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

    private func active(_ feed: Feed, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            header(feed, now: now)

            HStack(spacing: 10) {
                ForEach(Side.allCases) { side in
                    sideTile(side, feed: feed, now: now)
                }
            }

            footer(feed)
        }
    }

    /// Leads with the side in use and its own time; the whole feed's time sits to the side.
    private func header(_ feed: Feed, now: Date) -> some View {
        let side = feed.runningSide ?? feed.lastSide ?? next
        return HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    if feed.isPaused {
                        Image(systemName: "pause.fill").imageScale(.small)
                        Text("Paused on \(side.name)")
                    } else {
                        Circle().fill(Theme.live).frame(width: 7, height: 7)
                        Text("On \(side.name)")
                    }
                }
                .font(.allo(.subheadline, .semibold))
                .foregroundStyle(feed.isPaused ? Color.secondary : Theme.color(side))
                Text(Fmt.clock(feed.seconds(side, now: now)))
                    .font(Theme.figure(44))
                    .monospacedDigit()
                    .contentTransition(.numericText())
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(Fmt.clock(feed.totalSeconds(now: now)))
                    .font(Theme.figure(20))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                Text("Total since \(feed.start.formatted(.dateTime.hour().minute()))")
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
            }
            .padding(.bottom, 6)
        }
        .accessibilityElement(children: .combine)
    }

    private func sideTile(_ side: Side, feed: Feed, now: Date) -> some View {
        let running = feed.runningSide == side
        let seconds = feed.seconds(side, now: now)
        let color = Theme.color(side)

        return Button { start(side) } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(side.name)
                        .font(.allo(.subheadline, .semibold))
                    Spacer()
                    Image(systemName: running ? "pause.fill" : "play.fill")
                        .font(.allo(.footnote))
                        .opacity(0.8)
                }
                Text(Fmt.clock(seconds))
                    .font(Theme.figure(26))
                    .monospacedDigit()
                    .contentTransition(.numericText())
            }
            .foregroundStyle(running ? Theme.paper : color)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                    .fill(running ? color : Theme.tint(color))
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(side.name) side")
        .accessibilityValue(running ? "Running, \(Fmt.duration(seconds))" : Fmt.duration(seconds))
        .accessibilityHint(running ? "Pauses the timer" : "Switches to this side")
    }

    private func footer(_ feed: Feed) -> some View {
        HStack(spacing: 10) {
            Button {
                withAnimation(.snappy) { Tracker.shared.pauseOrResume() }
                tick += 1
            } label: {
                Label(feed.isPaused ? "Resume" : "Pause",
                      systemImage: feed.isPaused ? "play.fill" : "pause.fill")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .buttonStyle(.line)

            Button {
                withAnimation(.snappy) { Tracker.shared.finish() }
                tick += 1
            } label: {
                Label("Done", systemImage: "checkmark")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .buttonStyle(.lineProminent)

            Menu {
                Button("Discard Feed", systemImage: "trash", role: .destructive) { confirmDiscard = true }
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
