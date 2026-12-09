import SwiftUI

/// A feed's split between the sides as one bra: each cup filled by its share of the feed, with the
/// left side's time beside the left cup and the right side's beside the right cup. A side with no
/// time keeps its empty cup and shows no time.
struct SideRunBar: View {
    let runs: [SideRun]
    /// Height of the bra glyph in points.
    var glyph: CGFloat = 20
    var font: Font = .allo(.footnote)

    private func seconds(_ side: Side) -> Double {
        runs.filter { $0.side == side }.reduce(0) { $0 + $1.seconds }
    }

    var body: some View {
        let left = seconds(.left), right = seconds(.right)
        HStack(spacing: 6) {
            time(left, .left)
            Cups(left: left, right: right, size: glyph)
                .accessibilityHidden(true)
            time(right, .right)
        }
        .font(font)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([(Side.left, left), (Side.right, right)].filter { $0.1 > 0 }
            .map { "\($0.0.name) \(Fmt.duration($0.1))" }.joined(separator: ", "))
    }

    @ViewBuilder private func time(_ seconds: Double, _ side: Side) -> some View {
        if seconds > 0 {
            Text(Fmt.duration(seconds))
                .foregroundStyle(Theme.color(side))
                .monospacedDigit()
        }
    }
}
