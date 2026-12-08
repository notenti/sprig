import SwiftUI

/// Breastfeeding timer with a separate clock per side.
/// Tap a side to start it, tap the other side to switch, tap the running side to pause.
struct NursingCard: View {
    let feed: Feed?
    let suggested: Side

    @State private var tick = 0
    @State private var confirmDiscard = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let now = context.date
            VStack(spacing: 18) {
                header(now: now)

                GlassEffectContainer(spacing: 30) {
                    HStack(spacing: 30) {
                        ForEach(Side.allCases) { side in
                            sideButton(side, now: now)
                        }
                    }
                }

                footer
            }
            .frame(maxWidth: .infinity)
            .card()
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: tick)
        .confirmationDialog("Discard this feed?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Discard Feed", role: .destructive) { withAnimation { Tracker.shared.discardActiveFeed() } }
        }
    }

    @ViewBuilder
    private func header(now: Date) -> some View {
        VStack(spacing: 4) {
            Text(feed == nil ? "Nursing" : (feed!.isPaused ? "Paused" : "Nursing"))
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
                .textCase(.uppercase)
            if let feed {
                Text(Fmt.clock(feed.totalSeconds(now: now)))
                    .font(.system(size: 44, weight: .semibold, design: .serif))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                Text("Started \(feed.start.formatted(.dateTime.hour().minute()))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            } else {
                SprigMark().frame(width: 34, height: 34).padding(.bottom, 2)
                Text("Tap a side to start")
                    .font(Theme.display(.title3, .medium))
                Text("Next up: \(suggested.name)")
                    .font(.caption)
                    .foregroundStyle(Theme.color(suggested))
            }
        }
    }

    private func sideButton(_ side: Side, now: Date) -> some View {
        let running = feed?.runningSide == side
        let seconds = feed?.seconds(side, now: now) ?? 0
        let color = Theme.color(side)
        let isNext = feed == nil && side == suggested

        return Button {
            withAnimation(.snappy) { Tracker.shared.tap(side) }
            tick += 1
        } label: {
            VStack(spacing: 2) {
                Text(side.letter)
                    .font(.system(size: 42, weight: .bold, design: .serif))
                Group {
                    if feed != nil {
                        Text(Fmt.clock(seconds)).monospacedDigit()
                    } else {
                        Text(isNext ? "Next" : side.name)
                    }
                }
                .font(.subheadline.weight(.semibold))
                Image(systemName: running ? "pause.fill" : "play.fill")
                    .font(.caption2)
                    .opacity(feed == nil ? 0 : 0.8)
            }
            .foregroundStyle(running ? .white : color)
            .frame(width: 126, height: 126)
            .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .glassEffect(
            running ? .regular.tint(color).interactive() : .regular.tint(color.opacity(0.12)).interactive(),
            in: .circle
        )
        .overlay {
            if isNext {
                Circle().strokeBorder(color, lineWidth: 2.5).padding(-5)
            }
        }
        .scaleEffect(running ? 1.04 : 1)
        .accessibilityLabel("\(side.name) side")
        .accessibilityValue(feed == nil ? "" : (running ? "Running, \(Fmt.duration(seconds))" : Fmt.duration(seconds)))
        .accessibilityHint(running ? "Pauses the timer" : "Starts timing this side")
    }

    @ViewBuilder
    private var footer: some View {
        if let feed {
            HStack(spacing: 12) {
                Button {
                    withAnimation(.snappy) { Tracker.shared.pauseOrResume() }
                    tick += 1
                } label: {
                    Label(feed.isPaused ? "Resume" : "Pause",
                          systemImage: feed.isPaused ? "play.fill" : "pause.fill")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glass)

                Button {
                    withAnimation(.snappy) { Tracker.shared.finish() }
                    tick += 1
                } label: {
                    Label("Done", systemImage: "checkmark")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.feed)

                Menu {
                    Button("Discard Feed", systemImage: "trash", role: .destructive) { confirmDiscard = true }
                } label: {
                    Image(systemName: "ellipsis")
                        .frame(width: 22, height: 22)
                }
                .buttonStyle(.glass)
                .buttonBorderShape(.circle)
            }
            .controlSize(.large)
        }
    }
}
