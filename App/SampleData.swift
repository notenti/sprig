#if DEBUG
import Foundation
import SwiftData

/// Realistic-looking demo data for trying the charts (debug builds only).
enum SampleData {
    @MainActor
    static func loadIfEmpty(into context: ModelContext) {
        let count = (try? context.fetchCount(FetchDescriptor<Feed>())) ?? 0
        if count == 0 { load(into: context) }
    }

    @MainActor
    static func load(into context: ModelContext, days: Int = 45) {
        let cal = Calendar.current
        let now = Date.now
        let firstDay = cal.date(byAdding: .day, value: -days, to: cal.startOfDay(for: now))!

        // Feeds: roughly every 2–3.5h by day, longer stretches at night.
        var t = firstDay.addingTimeInterval(6 * 3600)
        var side: Side = .left
        while true {
            let firstMinutes = Double.random(in: 7...18)
            let secondMinutes = Double.random(in: 0...1) < 0.8 ? Double.random(in: 4...14) : 0
            let length = (firstMinutes + secondMinutes) * 60
            if t.addingTimeInterval(length + 1800) > now { break }

            let feed = Feed(start: t)
            context.insert(feed)
            var s = t
            for (i, minutes) in [firstMinutes, secondMinutes].enumerated() where minutes > 0 {
                let segSide = i == 0 ? side : side.other
                let seg = FeedSegment(side: segSide, start: s, end: s.addingTimeInterval(minutes * 60))
                context.insert(seg)
                feed.segments.append(seg)
                s = s.addingTimeInterval(minutes * 60)
                side = segSide
            }
            feed.end = s
            side = side.other

            let hour = cal.component(.hour, from: t)
            let night = hour >= 21 || hour < 5
            t = t.addingTimeInterval((night ? Double.random(in: 3.2...4.6) : Double.random(in: 1.9...3.3)) * 3600)
        }

        // Diapers.
        for d in 0...days {
            let day = cal.date(byAdding: .day, value: d, to: firstDay)!
            let pees = Int.random(in: 6...9)
            let poops = Int.random(in: 1...4)
            for i in 0..<max(pees, poops) {
                let date = day.addingTimeInterval(Double.random(in: 0..<86_400))
                guard date < now.addingTimeInterval(-600) else { continue }
                let kind: DiaperKind = i < min(pees, poops) && Bool.random() ? .both : (i < pees ? .pee : .poop)
                context.insert(Diaper(kind: kind, date: date))
            }
        }
        Tracker.shared.commit()
    }
}
#endif
