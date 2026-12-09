#if DEBUG
import SwiftUI

/// Debug only: the Lock Screen widgets drawn at their real sizes, in white on a dark background the
/// way the Lock Screen tints them. The Simulator's Lock Screen editor can't be driven from tools, so
/// this is how to check them. Launch with `-accessoryGallery`.
struct AccessoryGallery: View {
    private let now = Date.now

    private var cases: [(String, WidgetSnapshot)] {
        let live = WidgetSnapshot.read(now: now)
        var feeding = live
        feeding.nursing = .init(runningSide: .right, runningSince: now.addingTimeInterval(-252),
                                leftBefore: 665.0, rightBefore: 0.0, lastSide: .right)
        var paused = feeding
        paused.nursing = .init(runningSide: nil, runningSince: nil,
                               leftBefore: 665.0, rightBefore: 252.0, lastSide: .right)
        var bottle = live
        bottle.nursing = nil
        bottle.lastFeedStart = now.addingTimeInterval(-2 * 3600)
        bottle.lastBottle = now.addingTimeInterval(-20 * 60)
        bottle.lastBottleML = Units.ml(fromOunces: 3)
        let empty = WidgetSnapshot()
        return [("Now", live), ("Bottle since nursing", bottle), ("Feeding", feeding), ("Paused", paused),
                ("No feeds yet", empty)]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                ForEach(cases, id: \.0) { name, snapshot in
                    GalleryCase(name: name, snapshot: snapshot, now: now)
                }
            }
            .padding(24)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .foregroundStyle(.white)
        .background(LinearGradient(colors: [Color(white: 0.12), Color(red: 0.15, green: 0.15, blue: 0.3)],
                                   startPoint: .top, endPoint: .bottom))
        .environment(\.colorScheme, .dark)
    }
}
private struct GalleryCase: View {
    let name: String
    let snapshot: WidgetSnapshot
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(name).font(.allo(.caption, .semibold)).foregroundStyle(.white.opacity(0.5))
            AccessoryInlineView(snapshot: snapshot, now: now)
                .font(.allo(.subheadline, .semibold))
                .lineLimit(1)
                .frame(width: 250, alignment: .leading)
            HStack(alignment: .top, spacing: 14) {
                circular
                AccessoryRectangularView(snapshot: snapshot, now: now)
                    .frame(width: 172, height: 76)
                    .border(Color.white.opacity(0.15))
            }
        }
    }

    private var circular: some View {
        VStack(spacing: 4) {
            ZStack {
                Circle().fill(Color.white.opacity(0.14))
                AccessoryCircularView(snapshot: snapshot)
            }
            .frame(width: 76, height: 76)
            AccessoryCircularLabel(snapshot: snapshot)
                .font(.allo(.caption2))
                .lineLimit(1)
                .frame(width: 90)
        }
    }
}
#endif
