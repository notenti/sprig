import SwiftUI

/// A feed drawn in the order it happened: one block per side, as wide as the time spent there.
/// Read left to right; the last block is the side it finished on.
struct SideRunBar: View {
    let runs: [SideRun]
    var height: CGFloat = 30
    var font: Font = .allo(.footnote)
    var minWidth: CGFloat = 52
    var corner: CGFloat = 6

    /// One chip per side, left on the left, so the bar matches the breast it stands for.
    private var bySide: [SideRun] {
        [Side.left, .right].compactMap { side in
            let seconds = runs.filter { $0.side == side }.reduce(0) { $0 + $1.seconds }
            return seconds > 0 ? SideRun(side: side, seconds: seconds) : nil
        }
    }

    var body: some View {
        let runs = bySide
        let total = max(1, runs.reduce(0) { $0 + $1.seconds })
        GeometryReader { geo in
            let gap: CGFloat = 3
            let available = geo.size.width - gap * CGFloat(max(0, runs.count - 1))
            HStack(spacing: gap) {
                ForEach(Array(runs.enumerated()), id: \.offset) { _, run in
                    HStack(spacing: 3) {
                        Hills(side: run.side, size: 12)
                        Text(Fmt.duration(run.seconds))
                    }
                    .font(font)
                    .foregroundStyle(Theme.color(run.side))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .frame(width: max(minWidth, available * run.seconds / total), height: height)
                    .background(Theme.tint(Theme.color(run.side)),
                                in: RoundedRectangle(cornerRadius: corner, style: .continuous))
                }
            }
            .frame(width: geo.size.width, alignment: .leading)
        }
        .frame(height: height)
        .clipped()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(bySide.map { "\($0.side.name) \(Fmt.duration($0.seconds))" }.joined(separator: ", "))
    }
}
