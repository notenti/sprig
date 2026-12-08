import SwiftUI

/// Breastfeeding. When idle it answers two questions: how did the last feed go, and which side is next.
/// While feeding, each side has its own clock: tap a side to switch to it, tap the running side to pause.
struct NursingSection: View {
    let feed: Feed?
    let lastFeed: Feed?

    @State private var tick = 0
    @State private var confirmDiscard = false

    private var next: Side { lastFeed?.lastSide?.other ?? .left }

    var body: some View {
        Group {
            if let feed {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    active(feed, now: context.date)
                }
            } else {
                idle
            }
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: tick)
        .confirmationDialog("Discard this feed?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Discard Feed", role: .destructive) { withAnimation { Tracker.shared.discardActiveFeed() } }
        }
    }

    // MARK: Idle

    private var idle: some View {
        VStack(alignment: .leading, spacing: 16) {
            SectionHeader("Nursing", glyph: Glyph.feed, tint: Theme.berry) {
                if let lastFeed {
                    Text("Last at \(lastFeed.start.formatted(.dateTime.hour().minute()))")
                }
            }

            if let lastFeed {
                LastFeedStrip(feed: lastFeed)
            }

            HStack(spacing: 10) {
                Button { start(next) } label: {
                    HStack(spacing: 12) {
                        Text(next.letter)
                            .font(.allo(size: 30, .medium))
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Start \(next.name)")
                                .font(.allo(.body, .semibold))
                            Text(lastFeed == nil ? "First feed" : "Next side")
                                .font(.allo(.footnote))
                                .opacity(0.8)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "play.fill")
                            .font(.allo(.subheadline))
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.solid(Theme.color(next)))
                .accessibilityLabel("Start \(next.name.lowercased()) side")
                .accessibilityHint("Suggested next side")

                Button { start(next.other) } label: {
                    VStack(spacing: 2) {
                        Text(next.other.letter)
                            .font(.allo(size: 22, .medium))
                            .foregroundStyle(Theme.color(next.other))
                        Text(next.other.name)
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
                    .frame(width: 64)
                    .frame(minHeight: 52)
                }
                .buttonStyle(.tinted(Theme.color(next.other)))
                .accessibilityLabel("Start \(next.other.name.lowercased()) side instead")
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func start(_ side: Side) {
        withAnimation(.snappy) { Tracker.shared.tap(side) }
        tick += 1
    }

    // MARK: Active

    private func active(_ feed: Feed, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Fmt.clock(feed.totalSeconds(now: now)))
                        .font(Theme.figure(40))
                        .monospacedDigit()
                        .contentTransition(.numericText())
                    HStack(spacing: 6) {
                        if feed.isPaused {
                            Image(systemName: "pause.fill").imageScale(.small)
                            Text("Paused")
                        } else {
                            Circle().fill(Theme.live).frame(width: 6, height: 6)
                            Text("Feeding since \(feed.start.formatted(.dateTime.hour().minute()))")
                        }
                    }
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
                }
                Spacer()
            }

            HStack(spacing: 10) {
                ForEach(Side.allCases) { side in
                    sideTile(side, feed: feed, now: now)
                }
            }

            footer(feed)
        }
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

/// The last feed drawn in the order it happened: one block per side, as wide as the time spent there.
/// The block on the right is the side it finished on.
private struct LastFeedStrip: View {
    let feed: Feed

    private struct Run: Identifiable {
        let id: Int
        let side: Side
        var seconds: TimeInterval
    }

    /// Consecutive segments on the same side merged into one run.
    private var runs: [Run] {
        var out: [Run] = []
        for segment in feed.orderedSegments {
            if let last = out.last, last.side == segment.side {
                out[out.count - 1].seconds += segment.seconds()
            } else {
                out.append(Run(id: out.count, side: segment.side, seconds: segment.seconds()))
            }
        }
        return out
    }

    var body: some View {
        let runs = runs
        let total = max(1, runs.reduce(0) { $0 + $1.seconds })

        VStack(alignment: .leading, spacing: 6) {
            GeometryReader { geo in
                let gaps = CGFloat(max(0, runs.count - 1)) * 3
                let minWidth: CGFloat = 52
                HStack(spacing: 3) {
                    ForEach(runs) { run in
                        let share = (geo.size.width - gaps) * run.seconds / total
                        HStack(spacing: 4) {
                            Text(run.side.letter).font(.allo(.footnote, .semibold))
                            Text(Fmt.duration(run.seconds)).font(.allo(.footnote))
                        }
                        .foregroundStyle(Theme.color(run.side))
                        .lineLimit(1)
                        .frame(width: max(minWidth, share), height: 30)
                        .background(Theme.tint(Theme.color(run.side)),
                                    in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                    }
                }
                .frame(width: geo.size.width, alignment: .leading)
            }
            .frame(height: 30)

            HStack {
                if let first = feed.firstSide {
                    Text("Started \(first.name)")
                }
                Spacer()
                if let last = feed.lastSide {
                    Text("Finished \(last.name) · \(Fmt.duration(feed.totalSeconds()))")
                }
            }
            .font(.allo(.footnote))
            .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
            "Last feed: " + runs.map { "\($0.side.name) \(Fmt.duration($0.seconds))" }.joined(separator: ", then ")
        )
    }
}
