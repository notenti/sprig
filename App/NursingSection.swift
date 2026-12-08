import SwiftUI

/// Breastfeeding timer with a separate clock per side.
/// Tap a side to start it, tap the other side to switch, tap the running side to pause.
struct NursingSection: View {
    let feed: Feed?
    let suggested: Side

    @State private var tick = 0
    @State private var confirmDiscard = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let now = context.date
            VStack(spacing: 22) {
                header(now: now)

                HStack(spacing: 28) {
                    ForEach(Side.allCases) { side in
                        sideButton(side, now: now)
                    }
                }
                .frame(maxWidth: .infinity)

                footer
            }
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: tick)
        .confirmationDialog("Discard this feed?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Discard Feed", role: .destructive) { withAnimation { Tracker.shared.discardActiveFeed() } }
        }
    }

    @ViewBuilder
    private func header(now: Date) -> some View {
        if let feed {
            VStack(spacing: 4) {
                Text(Fmt.clock(feed.totalSeconds(now: now)))
                    .font(Theme.figure(52))
                    .contentTransition(.numericText())
                HStack(spacing: 6) {
                    if feed.isPaused {
                        Text("Paused")
                    } else {
                        Circle().fill(Theme.live).frame(width: 6, height: 6)
                        Text("Started \(feed.start.formatted(.dateTime.hour().minute()))")
                    }
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity)
        } else {
            SectionHeader("Nursing", glyph: Glyph.feed, tint: Theme.berry) {
                Text("Next: \(suggested.name)").foregroundStyle(Theme.color(suggested))
            }
        }
    }

    private func sideButton(_ side: Side, now: Date) -> some View {
        let running = feed?.runningSide == side
        let seconds = feed?.seconds(side, now: now) ?? 0
        let isNext = feed == nil && side == suggested

        return Button {
            withAnimation(.snappy) { Tracker.shared.tap(side) }
            tick += 1
        } label: {
            VStack(spacing: 4) {
                Text(side.letter)
                    .font(.system(size: 38, weight: .regular, design: .serif))
                    .foregroundStyle(running ? Theme.paper : Theme.color(side))
                Group {
                    if feed != nil {
                        Text(Fmt.clock(seconds)).monospacedDigit()
                    } else {
                        Text(side.name)
                    }
                }
                .font(.footnote)
                .foregroundStyle(running ? Theme.paper.opacity(0.8) : .secondary)
            }
            .foregroundStyle(running ? Theme.paper : Theme.ink)
            .frame(width: 120, height: 120)
            .background {
                if running {
                    Circle().fill(Theme.color(side))
                } else {
                    Circle().fill(Theme.tint(Theme.color(side)))
                    if isNext { Circle().strokeBorder(Theme.color(side), lineWidth: 1.5) }
                }
            }
            .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(side.name) side")
        .accessibilityValue(feed == nil ? (isNext ? "Suggested next" : "") : (running ? "Running, \(Fmt.duration(seconds))" : Fmt.duration(seconds)))
        .accessibilityHint(running ? "Pauses the timer" : "Starts timing this side")
    }

    @ViewBuilder
    private var footer: some View {
        if let feed {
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
}
