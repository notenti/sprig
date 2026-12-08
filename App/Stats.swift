import Foundation

enum Period: String, CaseIterable, Identifiable {
    case day = "Day", week = "Week", month = "Month"

    var id: String { rawValue }

    private var component: Calendar.Component {
        switch self {
        case .day: .day
        case .week: .weekOfYear
        case .month: .month
        }
    }

    func interval(containing date: Date, calendar cal: Calendar = .current) -> DateInterval {
        cal.dateInterval(of: component, for: date) ?? DateInterval(start: cal.startOfDay(for: date), duration: 86_400)
    }

    func shift(_ date: Date, by n: Int, calendar cal: Calendar = .current) -> Date {
        cal.date(byAdding: component, value: n, to: date) ?? date
    }

    func title(for interval: DateInterval, calendar cal: Calendar = .current) -> String {
        switch self {
        case .day:
            if cal.isDateInToday(interval.start) { return "Today" }
            if cal.isDateInYesterday(interval.start) { return "Yesterday" }
            return interval.start.formatted(.dateTime.weekday(.wide).month().day())
        case .week:
            let last = interval.end.addingTimeInterval(-1)
            return "\(interval.start.formatted(.dateTime.month(.abbreviated).day())) – \(last.formatted(.dateTime.month(.abbreviated).day()))"
        case .month:
            return interval.start.formatted(.dateTime.month(.wide).year())
        }
    }

    var previousName: String {
        switch self {
        case .day: "yesterday"
        case .week: "last week"
        case .month: "last month"
        }
    }
}

struct DayBucket: Identifiable {
    var day: Date
    var leftMin = 0.0
    var rightMin = 0.0
    /// Nursing sessions started this day.
    var feeds = 0
    var bottles = 0
    var pee = 0
    var poop = 0
    var id: Date { day }
    var totalMin: Double { leftMin + rightMin }
    var allFeeds: Int { feeds + bottles }
}

struct HourBucket: Identifiable {
    var hour: Date
    var leftMin = 0.0
    var rightMin = 0.0
    var feeds = 0.0
    var pee = 0.0
    var poop = 0.0
    var id: Date { hour }
}

struct HeatCell: Identifiable {
    var day: Date
    var hour: Int
    var value: Double
    var id: String { "\(day.timeIntervalSinceReferenceDate)-\(hour)" }
}

struct Summary {
    var days: Double
    /// Nursing sessions plus bottles.
    var feeds = 0
    var nursing = 0
    var bottles = 0
    var leftSec = 0.0
    var rightSec = 0.0
    var diapers = 0
    var pee = 0
    var poop = 0
    var avgFeedSec: Double?
    var avgIntervalSec: Double?
    var longestStretchSec: Double?
    /// Longest run without a poop diaper that ends in the period (the current run counts too).
    var longestPoopGapSec: Double?

    var totalSec: Double { leftSec + rightSec }
    var isEmpty: Bool { feeds == 0 && pee == 0 && poop == 0 && totalSec == 0 }
}

enum Stats {
    static let calendar = Calendar.current

    static func contains(_ i: DateInterval, _ d: Date) -> Bool { d >= i.start && d < i.end }

    static func overlap(_ s: SegmentRecord, _ i: DateInterval) -> TimeInterval {
        max(0, min(s.end, i.end).timeIntervalSince(max(s.start, i.start)))
    }

    /// Days covered so far (a period still in progress only counts the time elapsed).
    static func elapsedDays(_ i: DateInterval, now: Date) -> Double {
        max(1, min(i.end, now).timeIntervalSince(i.start) / 86_400)
    }

    /// Splits a segment into per-clock-hour minutes.
    static func hourChunks(_ s: SegmentRecord) -> [(hour: Date, minutes: Double)] {
        var out: [(Date, Double)] = []
        var t = s.start
        while t < s.end, let h = calendar.dateInterval(of: .hour, for: t) {
            let e = min(h.end, s.end)
            out.append((h.start, e.timeIntervalSince(t) / 60))
            t = e
        }
        return out
    }

    static func hourStart(_ d: Date) -> Date { calendar.dateInterval(of: .hour, for: d)?.start ?? d }

    /// `bottles` are bottle feed times: they count as feeds and break up the gaps between them.
    static func summary(_ i: DateInterval, feeds: [FeedRecord], bottles: [Date] = [], diapers: [DiaperRecord], now: Date) -> Summary {
        var s = Summary(days: elapsedDays(i, now: now))
        let inPeriod = feeds.filter { contains(i, $0.start) }.sorted { $0.start < $1.start }
        let bottlesIn = bottles.filter { contains(i, $0) }
        s.nursing = inPeriod.count
        s.bottles = bottlesIn.count
        s.feeds = s.nursing + s.bottles
        for f in feeds {
            for seg in f.segments {
                let o = overlap(seg, i)
                if seg.side == .left { s.leftSec += o } else { s.rightSec += o }
            }
        }
        let ds = diapers.filter { contains(i, $0.date) }
        s.diapers = ds.count
        s.pee = ds.filter(\.pee).count
        s.poop = ds.filter(\.poop).count
        if !inPeriod.isEmpty {
            s.avgFeedSec = inPeriod.map(\.totalSeconds).reduce(0, +) / Double(inPeriod.count)
        }
        // Every feed as a span; a bottle is an instant.
        let spans = (inPeriod.map { ($0.start, $0.end) } + bottlesIn.map { ($0, $0) }).sorted { $0.0 < $1.0 }
        if spans.count > 1 {
            let pairs = zip(spans.dropFirst(), spans)
            s.avgIntervalSec = pairs.map { $0.0.timeIntervalSince($1.0) }.reduce(0, +) / Double(spans.count - 1)
            s.longestStretchSec = pairs.map { $0.0.timeIntervalSince($1.1) }.max()
        }
        // Gaps that end in the period, starting from the last poop before it, plus the one still open.
        let poops = diapers.filter(\.poop).map(\.date).sorted()
        var poopGaps = zip(poops.dropFirst(), poops).filter { contains(i, $0.0) }.map { $0.0.timeIntervalSince($0.1) }
        let openEnd = min(i.end, now)
        if openEnd > i.start, let last = poops.last(where: { $0 < openEnd }) { poopGaps.append(openEnd.timeIntervalSince(last)) }
        s.longestPoopGapSec = poopGaps.max()
        return s
    }

    static func days(_ i: DateInterval, feeds: [FeedRecord], bottles: [Date] = [], diapers: [DiaperRecord]) -> [DayBucket] {
        var buckets: [Date: DayBucket] = [:]
        var order: [Date] = []
        var d = i.start
        while d < i.end {
            buckets[d] = DayBucket(day: d)
            order.append(d)
            d = calendar.date(byAdding: .day, value: 1, to: d) ?? i.end
        }
        func key(_ date: Date) -> Date { calendar.startOfDay(for: date) }
        for f in feeds {
            if contains(i, f.start) { buckets[key(f.start)]?.feeds += 1 }
            for seg in f.segments {
                for (hour, minutes) in hourChunks(seg) where contains(i, hour) {
                    if seg.side == .left { buckets[key(hour)]?.leftMin += minutes } else { buckets[key(hour)]?.rightMin += minutes }
                }
            }
        }
        for b in bottles where contains(i, b) { buckets[key(b)]?.bottles += 1 }
        for dp in diapers where contains(i, dp.date) {
            if dp.pee { buckets[key(dp.date)]?.pee += 1 }
            if dp.poop { buckets[key(dp.date)]?.poop += 1 }
        }
        return order.compactMap { buckets[$0] }
    }

    /// 24 hourly buckets for a single day.
    static func hours(_ day: DateInterval, feeds: [FeedRecord], diapers: [DiaperRecord]) -> [HourBucket] {
        var buckets: [Date: HourBucket] = [:]
        var order: [Date] = []
        var t = day.start
        while t < day.end {
            buckets[t] = HourBucket(hour: t)
            order.append(t)
            t = calendar.date(byAdding: .hour, value: 1, to: t) ?? day.end
        }
        for f in feeds {
            if contains(day, f.start) { buckets[hourStart(f.start)]?.feeds += 1 }
            for seg in f.segments {
                for (hour, minutes) in hourChunks(seg) {
                    if seg.side == .left { buckets[hour]?.leftMin += minutes } else { buckets[hour]?.rightMin += minutes }
                }
            }
        }
        for dp in diapers where contains(day, dp.date) {
            if dp.pee { buckets[hourStart(dp.date)]?.pee += 1 }
            if dp.poop { buckets[hourStart(dp.date)]?.poop += 1 }
        }
        return order.compactMap { buckets[$0] }
    }

    /// Average per hour of the day across a period ("a typical day").
    static func hourProfile(_ i: DateInterval, feeds: [FeedRecord], diapers: [DiaperRecord], now: Date) -> [HourBucket] {
        let ref = calendar.startOfDay(for: i.start)
        var b = (0..<24).map { HourBucket(hour: ref.addingTimeInterval(Double($0) * 3600)) }
        func idx(_ d: Date) -> Int { calendar.component(.hour, from: d) }
        for f in feeds {
            if contains(i, f.start) { b[idx(f.start)].feeds += 1 }
            for seg in f.segments {
                for (hour, minutes) in hourChunks(seg) where contains(i, hour) {
                    if seg.side == .left { b[idx(hour)].leftMin += minutes } else { b[idx(hour)].rightMin += minutes }
                }
            }
        }
        for dp in diapers where contains(i, dp.date) {
            if dp.pee { b[idx(dp.date)].pee += 1 }
            if dp.poop { b[idx(dp.date)].poop += 1 }
        }
        let n = max(1, ceil(elapsedDays(i, now: now) - 0.0001))
        return b.map {
            var x = $0
            x.leftMin /= n; x.rightMin /= n; x.feeds /= n; x.pee /= n; x.poop /= n
            return x
        }
    }

    enum HeatMetric: String, CaseIterable, Identifiable {
        case nursing = "Nursing", diapers = "Diapers"
        var id: String { rawValue }
    }

    /// Day × hour-of-day grid.
    static func heatmap(_ i: DateInterval, feeds: [FeedRecord], diapers: [DiaperRecord], metric: HeatMetric) -> [HeatCell] {
        var cells: [String: HeatCell] = [:]
        func add(_ date: Date, _ value: Double) {
            let day = calendar.startOfDay(for: date)
            let hour = calendar.component(.hour, from: date)
            let key = "\(day.timeIntervalSinceReferenceDate)-\(hour)"
            cells[key, default: HeatCell(day: day, hour: hour, value: 0)].value += value
        }
        switch metric {
        case .nursing:
            for f in feeds {
                for seg in f.segments {
                    for (hour, minutes) in hourChunks(seg) where contains(i, hour) { add(hour, minutes) }
                }
            }
        case .diapers:
            for dp in diapers where contains(i, dp.date) { add(dp.date, 1) }
        }
        return Array(cells.values)
    }
}

// MARK: - Bottle and pump volumes

/// A bottle or pumping session reduced to what the charts need.
struct VolumeRecord {
    let date: Date
    let kind: EventKind
    let contents: BottleContents?
    let ml: Double
}

struct VolumeDay: Identifiable {
    var day: Date
    var breastMilkML = 0.0
    var formulaML = 0.0
    var pumpedML = 0.0
    var bottles = 0
    var pumps = 0
    var id: Date { day }
    var bottleML: Double { breastMilkML + formulaML }
}

struct VolumeTotals {
    var bottleML = 0.0
    var pumpedML = 0.0
    var bottles = 0
    var pumps = 0
    var isEmpty: Bool { bottles == 0 && pumps == 0 }
}

extension Event {
    /// Bottles and pumping sessions only.
    var volumeRecord: VolumeRecord? {
        switch kind {
        case .bottle: amountML.map { VolumeRecord(date: date, kind: .bottle, contents: contents, ml: $0) }
        case .pump: VolumeRecord(date: date, kind: .pump, contents: nil, ml: pumpedML)
        default: nil
        }
    }
}

extension Stats {
    static func volumes(_ i: DateInterval, _ records: [VolumeRecord]) -> VolumeTotals {
        var t = VolumeTotals()
        for r in records where contains(i, r.date) {
            if r.kind == .bottle { t.bottleML += r.ml; t.bottles += 1 } else { t.pumpedML += r.ml; t.pumps += 1 }
        }
        return t
    }

    static func volumeDays(_ i: DateInterval, _ records: [VolumeRecord]) -> [VolumeDay] {
        var buckets: [Date: VolumeDay] = [:]
        var order: [Date] = []
        var d = i.start
        while d < i.end {
            buckets[d] = VolumeDay(day: d)
            order.append(d)
            d = calendar.date(byAdding: .day, value: 1, to: d) ?? i.end
        }
        for r in records where contains(i, r.date) {
            let k = calendar.startOfDay(for: r.date)
            switch (r.kind, r.contents) {
            case (.pump, _): buckets[k]?.pumpedML += r.ml; buckets[k]?.pumps += 1
            case (_, .formula): buckets[k]?.formulaML += r.ml; buckets[k]?.bottles += 1
            default: buckets[k]?.breastMilkML += r.ml; buckets[k]?.bottles += 1
            }
        }
        return order.compactMap { buckets[$0] }
    }
}

// MARK: - Tummy time and baths

struct CareRecord {
    let date: Date
    let kind: EventKind
    /// Tummy time length (so far, if the timer is still running).
    let seconds: Double
}

struct CareDay: Identifiable {
    var day: Date
    var tummySec = 0.0
    var tummySessions = 0
    var baths = 0
    var id: Date { day }
    var tummyMin: Double { tummySec / 60 }
}

struct CareTotals {
    var tummySec = 0.0
    var tummySessions = 0
    var longestTummySec = 0.0
    var baths = 0
    var isEmpty: Bool { tummySessions == 0 && baths == 0 }
}

extension Event {
    func careRecord(now: Date) -> CareRecord? {
        switch kind {
        case .tummyTime: CareRecord(date: date, kind: .tummyTime, seconds: elapsed(now: now))
        case .bath: CareRecord(date: date, kind: .bath, seconds: 0)
        default: nil
        }
    }
}

extension Stats {
    static func care(_ i: DateInterval, _ records: [CareRecord]) -> CareTotals {
        var t = CareTotals()
        for r in records where contains(i, r.date) {
            if r.kind == .tummyTime {
                t.tummySec += r.seconds
                t.tummySessions += 1
                t.longestTummySec = max(t.longestTummySec, r.seconds)
            } else {
                t.baths += 1
            }
        }
        return t
    }

    static func careDays(_ i: DateInterval, _ records: [CareRecord]) -> [CareDay] {
        var buckets: [Date: CareDay] = [:]
        var order: [Date] = []
        var d = i.start
        while d < i.end {
            buckets[d] = CareDay(day: d)
            order.append(d)
            d = calendar.date(byAdding: .day, value: 1, to: d) ?? i.end
        }
        for r in records where contains(i, r.date) {
            let k = calendar.startOfDay(for: r.date)
            if r.kind == .tummyTime {
                buckets[k]?.tummySec += r.seconds
                buckets[k]?.tummySessions += 1
            } else {
                buckets[k]?.baths += 1
            }
        }
        return order.compactMap { buckets[$0] }
    }
}
