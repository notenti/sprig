import Foundation
import SwiftData
import WidgetKit
#if !WIDGET_EXTENSION
import ActivityKit
#endif

/// Every change to the log goes through here, so the UI, widgets and Live Activity stay in step.
/// App Intents that change data are `LiveActivityIntent`s, which the system runs in the app's
/// process, so this is the only writer to the store.
@MainActor
final class Tracker {
    static let shared = Tracker()

    let context: ModelContext

    private init() {
        context = SharedStore.container.mainContext
    }

    // MARK: - Queries

    func activeFeed() -> Feed? {
        var d = FetchDescriptor<Feed>(
            predicate: #Predicate { $0.end == nil },
            sortBy: [SortDescriptor(\.start, order: .reverse)]
        )
        d.fetchLimit = 1
        return try? context.fetch(d).first
    }

    func lastFinishedFeed() -> Feed? {
        var d = FetchDescriptor<Feed>(
            predicate: #Predicate { $0.end != nil },
            sortBy: [SortDescriptor(\.start, order: .reverse)]
        )
        d.fetchLimit = 1
        return try? context.fetch(d).first
    }

    /// The side to offer first: the opposite of where the last session ended.
    var suggestedSide: Side { lastFinishedFeed()?.nextStartSide ?? .left }

    // MARK: - Diapers

    @discardableResult
    func logDiaper(_ kind: DiaperKind, at date: Date = .now, note: String = "",
                   peeAmount: DiaperAmount? = nil, poopAmount: DiaperAmount? = nil,
                   poopColor: PoopColor? = nil, poopConsistency: PoopConsistency? = nil) -> Diaper {
        let diaper = Diaper(kind: kind, date: date, note: note, peeAmount: peeAmount, poopAmount: poopAmount,
                            poopColor: poopColor, poopConsistency: poopConsistency)
        context.insert(diaper)
        commit()
        return diaper
    }

    func saveDiaper(_ existing: Diaper?, kind: DiaperKind, date: Date, note: String,
                    peeAmount: DiaperAmount?, poopAmount: DiaperAmount?,
                    poopColor: PoopColor?, poopConsistency: PoopConsistency?) {
        if let existing {
            existing.kind = kind
            existing.date = date
            existing.note = note
            existing.peeAmount = kind.hasPee ? peeAmount : nil
            existing.poopAmount = kind.hasPoop ? poopAmount : nil
            existing.poopColor = kind.hasPoop ? poopColor : nil
            existing.poopConsistency = kind.hasPoop ? poopConsistency : nil
            commit()
        } else {
            logDiaper(kind, at: date, note: note, peeAmount: peeAmount, poopAmount: poopAmount,
                      poopColor: poopColor, poopConsistency: poopConsistency)
        }
    }

    func delete(_ diaper: Diaper) {
        context.delete(diaper)
        commit()
    }

    // MARK: - Bottle, pumping, medicine, temperature, growth

    /// The latest finished entry of a kind (a bottle still being timed doesn't count).
    func lastEvent(_ kind: EventKind) -> Event? {
        let raw = kind.rawValue
        let isBottle = kind == .bottle
        var d = FetchDescriptor<Event>(
            predicate: #Predicate { $0.kindRaw == raw && (!isBottle || $0.amountML != nil) },
            sortBy: [SortDescriptor(\.date, order: .reverse)]
        )
        d.fetchLimit = 1
        return try? context.fetch(d).first
    }

    func saveEvent(_ existing: Event?, from draft: EventDraft) {
        let event = existing ?? Event(kind: draft.kind, date: draft.date)
        if existing == nil { context.insert(event) }
        draft.apply(to: event)
        commit()
    }

    func delete(_ event: Event) {
        context.delete(event)
        commit()
    }

    // MARK: - Tummy time timer

    /// The tummy time whose timer is running, if any. Only one runs at a time.
    func runningTummyTime() -> Event? {
        let raw = EventKind.tummyTime.rawValue
        var d = FetchDescriptor<Event>(
            predicate: #Predicate { $0.kindRaw == raw && $0.durationSeconds == nil },
            sortBy: [SortDescriptor(\.date, order: .reverse)]
        )
        d.fetchLimit = 1
        return try? context.fetch(d).first
    }

    func startTummyTime(now: Date = .now) {
        guard runningTummyTime() == nil else { return }
        context.insert(Event(kind: .tummyTime, date: now))
        commit()
    }

    func stopTummyTime(now: Date = .now) {
        guard let running = runningTummyTime() else { return }
        running.durationSeconds = max(1, now.timeIntervalSince(running.date))
        commit()
    }

    // MARK: - Bottle timer

    /// The bottle being timed, if any. It has no amount until it's finished in the bottle sheet.
    func runningBottle() -> Event? {
        let raw = EventKind.bottle.rawValue
        var d = FetchDescriptor<Event>(
            predicate: #Predicate { $0.kindRaw == raw && $0.amountML == nil },
            sortBy: [SortDescriptor(\.date, order: .reverse)]
        )
        d.fetchLimit = 1
        return try? context.fetch(d).first
    }

    func startBottle(_ contents: BottleContents, now: Date = .now) {
        guard runningBottle() == nil else { return }
        let e = Event(kind: .bottle, date: now)
        e.contentsRaw = contents.rawValue
        context.insert(e)
        commit()
    }

    func discardBottle() {
        guard let running = runningBottle() else { return }
        context.delete(running)
        commit()
    }

    // MARK: - Nursing

    /// The main side-button behaviour: start, switch to the other side, or pause the running side.
    func tap(_ side: Side, now: Date = .now) {
        guard let feed = activeFeed() else { return begin(side, now: now) }
        if let running = feed.runningSegment {
            running.end = now
            if running.side != side { addSegment(side, to: feed, at: now) }
        } else {
            addSegment(side, to: feed, at: now)
        }
        commit()
    }

    /// Start or switch to a side, never pausing (for Siri and Shortcuts).
    func start(_ side: Side, now: Date = .now) {
        guard let feed = activeFeed() else { return begin(side, now: now) }
        if let running = feed.runningSegment {
            if running.side == side { return }
            running.end = now
        }
        addSegment(side, to: feed, at: now)
        commit()
    }

    func pauseOrResume(now: Date = .now) {
        guard let feed = activeFeed() else { return }
        if let running = feed.runningSegment {
            running.end = now
        } else {
            addSegment(feed.lastSide ?? suggestedSide, to: feed, at: now)
        }
        commit()
    }

    func finish(now: Date = .now) {
        guard let feed = activeFeed() else { return }
        feed.runningSegment?.end = now
        if feed.totalSeconds(now: now) < 1 {
            context.delete(feed)
        } else {
            feed.end = feed.orderedSegments.last?.end ?? now
        }
        commit()
    }

    func discardActiveFeed() {
        guard let feed = activeFeed() else { return }
        context.delete(feed)
        commit()
    }

    /// Create or rewrite a finished feed from per-side durations (manual entry and edits).
    func saveFeed(_ existing: Feed?, start: Date, firstSide: Side,
                  left: TimeInterval, right: TimeInterval, note: String) {
        let feed: Feed
        if let existing {
            feed = existing
            for segment in feed.segments { context.delete(segment) }
            feed.segments = []
        } else {
            feed = Feed(start: start)
            context.insert(feed)
        }
        var t = start
        for side in [firstSide, firstSide.other] {
            let secs = side == .left ? left : right
            guard secs > 0 else { continue }
            addSegment(side, to: feed, at: t, end: t.addingTimeInterval(secs))
            t = t.addingTimeInterval(secs)
        }
        feed.start = start
        feed.end = t
        feed.note = note
        commit()
    }

    /// Changes only a feed's note, keeping its recorded sides exactly as they were.
    func updateNote(_ feed: Feed, note: String) {
        feed.note = note
        commit()
    }

    func delete(_ feed: Feed) {
        context.delete(feed)
        commit()
    }

    private func begin(_ side: Side, now: Date) {
        let feed = Feed(start: now)
        context.insert(feed)
        addSegment(side, to: feed, at: now)
        commit()
    }

    private func addSegment(_ side: Side, to feed: Feed, at date: Date, end: Date? = nil) {
        let segment = FeedSegment(side: side, start: date, end: end)
        context.insert(segment)
        feed.segments.append(segment)
    }

    // MARK: - Notes

    /// Replaces an entry's note and leaves everything else as it is (the detail sheet's note field).
    func setNote(_ note: String, on feed: Feed) { feed.note = note; commit() }
    func setNote(_ note: String, on diaper: Diaper) { diaper.note = note; commit() }
    func setNote(_ note: String, on event: Event) { event.note = note; commit() }

    // MARK: - Persist and fan out

    func commit() {
        do { try context.save() } catch { print("Sprig save failed: \(error)") }
        publishWidgetSnapshot()
        #if !WIDGET_EXTENSION
        syncLiveActivity()
        #endif
    }

    /// Hand the widgets a fresh snapshot and ask them to redraw.
    func publishWidgetSnapshot() {
        WidgetSnapshot.make(context: context).write()
        WidgetCenter.shared.reloadAllTimelines()
    }

    #if !WIDGET_EXTENSION
    /// Start, update or end the nursing Live Activity to match the store.
    func syncLiveActivity() {
        let feed = activeFeed()
        let state = feed.map(NursingActivityAttributes.ContentState.init(feed:))
        let startedAt = feed?.start ?? .now
        Task {
            let current = Activity<NursingActivityAttributes>.activities
            if let state {
                let content = ActivityContent(state: state, staleDate: nil)
                if let activity = current.first {
                    await activity.update(content)
                } else if ActivityAuthorizationInfo().areActivitiesEnabled {
                    _ = try? Activity.request(
                        attributes: NursingActivityAttributes(startedAt: startedAt),
                        content: content
                    )
                }
            } else {
                for activity in current {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
            }
        }
    }
    #endif
}
