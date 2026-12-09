import Foundation
import SwiftData

// MARK: - Value enums

enum Side: String, Codable, CaseIterable, Identifiable, Sendable {
    case left, right

    var id: String { rawValue }
    var other: Side { self == .left ? .right : .left }
    var letter: String { self == .left ? "L" : "R" }
    var name: String { self == .left ? "Left" : "Right" }
}

enum DiaperKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case pee, poop, both

    var id: String { rawValue }

    init(pee: Bool, poop: Bool) {
        switch (pee, poop) {
        case (true, true): self = .both
        case (false, true): self = .poop
        default: self = .pee
        }
    }

    var hasPee: Bool { self != .poop }
    var hasPoop: Bool { self != .pee }

    var title: String {
        switch self {
        case .pee: "Pee"
        case .poop: "Poop"
        case .both: "Pee + Poop"
        }
    }

    var shortTitle: String { self == .both ? "Both" : title }

    var emoji: String {
        switch self {
        case .pee: "💧"
        case .poop: "💩"
        case .both: "💧💩"
        }
    }
}

/// How big a pee or poop was. Not recorded on older diapers.
enum DiaperAmount: Int, Codable, CaseIterable, Identifiable, Sendable {
    case small, medium, large

    var id: Int { rawValue }
    var title: String {
        switch self {
        case .small: "Small"
        case .medium: "Medium"
        case .large: "Large"
        }
    }
}

/// What a poop looked like. Not recorded on older diapers.
enum PoopColor: String, Codable, CaseIterable, Identifiable, Sendable {
    case yellow, green, brown, black, red, white

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
    /// Worth a call to the pediatrician (black is normal only in the first few days).
    var isWarning: Bool { self == .red || self == .white || self == .black }
}

enum PoopConsistency: String, Codable, CaseIterable, Identifiable, Sendable {
    case runny, loose, seedy, soft, hard, mucousy

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
}

// MARK: - Persistent models

@Model
final class Diaper {
    var id: UUID = UUID()
    var date: Date = Date.now
    var pee: Bool = true
    var poop: Bool = false
    var note: String = ""
    var peeAmountRaw: Int?
    var poopAmountRaw: Int?
    var poopColorRaw: String?
    var poopConsistencyRaw: String?

    init(kind: DiaperKind, date: Date = .now, note: String = "",
         peeAmount: DiaperAmount? = nil, poopAmount: DiaperAmount? = nil,
         poopColor: PoopColor? = nil, poopConsistency: PoopConsistency? = nil) {
        self.date = date
        self.pee = kind.hasPee
        self.poop = kind.hasPoop
        self.note = note
        self.peeAmount = kind.hasPee ? peeAmount : nil
        self.poopAmount = kind.hasPoop ? poopAmount : nil
        self.poopColor = kind.hasPoop ? poopColor : nil
        self.poopConsistency = kind.hasPoop ? poopConsistency : nil
    }

    var poopColor: PoopColor? {
        get { poopColorRaw.flatMap(PoopColor.init(rawValue:)) }
        set { poopColorRaw = newValue?.rawValue }
    }

    var poopConsistency: PoopConsistency? {
        get { poopConsistencyRaw.flatMap(PoopConsistency.init(rawValue:)) }
        set { poopConsistencyRaw = newValue?.rawValue }
    }

    var peeAmount: DiaperAmount? {
        get { peeAmountRaw.flatMap(DiaperAmount.init(rawValue:)) }
        set { peeAmountRaw = newValue?.rawValue }
    }

    var poopAmount: DiaperAmount? {
        get { poopAmountRaw.flatMap(DiaperAmount.init(rawValue:)) }
        set { poopAmountRaw = newValue?.rawValue }
    }

    var kind: DiaperKind {
        get { DiaperKind(pee: pee, poop: poop) }
        set {
            pee = newValue.hasPee
            poop = newValue.hasPoop
        }
    }
}

/// One nursing session. A session is made of one or more timed segments on a side;
/// time between segments (a pause) is not counted.
@Model
final class Feed {
    var id: UUID = UUID()
    var start: Date = Date.now
    /// `nil` while the session is in progress.
    var end: Date?
    var note: String = ""

    @Relationship(deleteRule: .cascade, inverse: \FeedSegment.feed)
    var segments: [FeedSegment] = []

    init(start: Date = .now) {
        self.start = start
    }
}

@Model
final class FeedSegment {
    var sideRaw: String = Side.left.rawValue
    var start: Date = Date.now
    /// `nil` while this side is the one currently running.
    var end: Date?
    var feed: Feed?

    init(side: Side, start: Date, end: Date? = nil) {
        self.sideRaw = side.rawValue
        self.start = start
        self.end = end
    }

    var side: Side { Side(rawValue: sideRaw) ?? .left }

    func seconds(now: Date = .now) -> TimeInterval {
        max(0, (end ?? now).timeIntervalSince(start))
    }
}

extension Feed {
    var orderedSegments: [FeedSegment] { segments.sorted { $0.start < $1.start } }
    var isActive: Bool { end == nil }
    var runningSegment: FeedSegment? { segments.first { $0.end == nil } }
    var runningSide: Side? { runningSegment?.side }
    var isPaused: Bool { isActive && runningSegment == nil }
    var firstSide: Side? { orderedSegments.first?.side }
    var lastSide: Side? { orderedSegments.last?.side }

    /// Where the next feed should start: the side this one finished on. That side usually got the
    /// shorter turn, so it leads next time (20 min left then 10 right, then 20 right then 10 left).
    var nextStartSide: Side { lastSide ?? .left }

    /// The sides in the order they were fed, with back-to-back segments on one side merged.
    func runs(now: Date = .now) -> [SideRun] {
        var out: [SideRun] = []
        for segment in orderedSegments {
            if let last = out.last, last.side == segment.side {
                out[out.count - 1].seconds += segment.seconds(now: now)
            } else {
                out.append(SideRun(side: segment.side, seconds: segment.seconds(now: now)))
            }
        }
        return out
    }

    func seconds(_ side: Side, now: Date = .now) -> TimeInterval {
        segments.filter { $0.side == side }.reduce(0) { $0 + $1.seconds(now: now) }
    }

    func totalSeconds(now: Date = .now) -> TimeInterval {
        seconds(.left, now: now) + seconds(.right, now: now)
    }

    func record(now: Date = .now) -> FeedRecord {
        FeedRecord(
            id: id,
            start: start,
            end: end ?? now,
            segments: orderedSegments.map {
                SegmentRecord(side: $0.side, start: $0.start, end: $0.end ?? now)
            }
        )
    }
}

extension Diaper {
    var record: DiaperRecord {
        DiaperRecord(id: id, date: date, pee: pee, poop: poop,
                     poopColor: poopColorRaw ?? "", poopConsistency: poopConsistencyRaw ?? "")
    }
}

// MARK: - Plain value records (used for stats, charts and export)

/// One unbroken turn on a side within a feed.
struct SideRun: Codable, Hashable, Sendable {
    var side: Side
    var seconds: TimeInterval
}

struct SegmentRecord: Hashable, Sendable {
    var side: Side
    var start: Date
    var end: Date
    var seconds: TimeInterval { max(0, end.timeIntervalSince(start)) }
}

struct FeedRecord: Identifiable, Hashable, Sendable {
    var id: UUID
    var start: Date
    var end: Date
    var segments: [SegmentRecord]

    func seconds(_ side: Side) -> TimeInterval {
        segments.filter { $0.side == side }.reduce(0) { $0 + $1.seconds }
    }
    var totalSeconds: TimeInterval { segments.reduce(0) { $0 + $1.seconds } }
    var firstSide: Side? { segments.first?.side }
}

struct DiaperRecord: Identifiable, Hashable, Sendable {
    var id: UUID
    var date: Date
    var pee: Bool
    var poop: Bool
    var poopColor = ""
    var poopConsistency = ""
}
