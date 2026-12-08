import Foundation
import SwiftData

/// What the widgets show. The app (the only writer to the store) recomputes this after every
/// change and writes it as a small JSON file in the App Group; widgets only read that file.
struct WidgetSnapshot: Codable, Sendable {
    var day: Date = Calendar.current.startOfDay(for: .now)
    var lastFeedEnd: Date?
    var lastFeedSide: Side?
    var nextSide: Side = .left
    /// The last feed's sides in order, so widgets can show how it went.
    var lastFeedRuns: [SideRun]?
    var lastPee: Date?
    var lastPoop: Date?
    var todayFeeds = 0
    var todayPee = 0
    var todayPoop = 0
    var nursing: NursingActivityAttributes.ContentState?

    static let preview = WidgetSnapshot(
        lastFeedEnd: .now.addingTimeInterval(-80 * 60), lastFeedSide: .left, nextSide: .left,
        lastFeedRuns: [SideRun(side: .right, seconds: 7 * 60), SideRun(side: .left, seconds: 11 * 60)],
        lastPee: .now.addingTimeInterval(-25 * 60), lastPoop: .now.addingTimeInterval(-150 * 60),
        todayFeeds: 6, todayPee: 5, todayPoop: 2, nursing: nil
    )

    static let fileURL = SharedStore.storeURL.deletingLastPathComponent().appending(path: "widget-snapshot.json")

    /// Build from the store.
    static func make(context: ModelContext, now: Date = .now) -> WidgetSnapshot {
        var s = WidgetSnapshot(day: Calendar.current.startOfDay(for: now))

        var active = FetchDescriptor<Feed>(predicate: #Predicate { $0.end == nil })
        active.fetchLimit = 1
        if let feed = try? context.fetch(active).first {
            s.nursing = .init(feed: feed)
        }

        var last = FetchDescriptor<Feed>(
            predicate: #Predicate { $0.end != nil },
            sortBy: [SortDescriptor(\.start, order: .reverse)]
        )
        last.fetchLimit = 1
        if let feed = try? context.fetch(last).first {
            s.lastFeedEnd = feed.end
            s.lastFeedSide = feed.lastSide
            s.nextSide = feed.nextStartSide
            s.lastFeedRuns = feed.runs()
        }

        var pee = FetchDescriptor<Diaper>(predicate: #Predicate { $0.pee == true }, sortBy: [SortDescriptor(\.date, order: .reverse)])
        pee.fetchLimit = 1
        s.lastPee = (try? context.fetch(pee).first)?.date

        var poop = FetchDescriptor<Diaper>(predicate: #Predicate { $0.poop == true }, sortBy: [SortDescriptor(\.date, order: .reverse)])
        poop.fetchLimit = 1
        s.lastPoop = (try? context.fetch(poop).first)?.date

        let startOfDay = s.day
        s.todayFeeds = (try? context.fetchCount(FetchDescriptor<Feed>(predicate: #Predicate { $0.start >= startOfDay }))) ?? 0
        let diapers = (try? context.fetch(FetchDescriptor<Diaper>(predicate: #Predicate { $0.date >= startOfDay }))) ?? []
        s.todayPee = diapers.filter(\.pee).count
        s.todayPoop = diapers.filter(\.poop).count
        return s
    }

    func write() {
        guard let data = try? JSONEncoder().encode(self) else { return }
        try? data.write(to: Self.fileURL, options: .atomic)
    }

    /// For the widget: the latest snapshot the app wrote, with "today" counts reset after midnight.
    static func read(now: Date = .now) -> WidgetSnapshot {
        guard let data = try? Data(contentsOf: fileURL),
              var s = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
            return WidgetSnapshot()
        }
        let today = Calendar.current.startOfDay(for: now)
        if s.day != today {
            s.day = today
            s.todayFeeds = 0
            s.todayPee = 0
            s.todayPoop = 0
        }
        return s
    }
}
