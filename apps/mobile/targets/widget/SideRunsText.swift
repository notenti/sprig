import SwiftUI

/// A feed's sides in the order they were fed, each in its side's color: "Right 6m, then Left 13s".
struct SideRunsText: View {
    let runs: [SideRun]

    var body: some View {
        var text = Text("")
        for (i, run) in runs.enumerated() {
            if i > 0 { text = text + Text(i == 1 ? ", then " : ", ").foregroundStyle(.secondary) }
            text = text + Text("\(run.side.name) \(Fmt.duration(run.seconds))").foregroundStyle(Theme.color(run.side))
        }
        return text
            .monospacedDigit()
            .accessibilityLabel(runs.map { "\($0.side.name) \(Fmt.duration($0.seconds))" }.joined(separator: ", then "))
    }
}
