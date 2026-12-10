import CoreTransferable
import Foundation
import UniformTypeIdentifiers

/// Everything in the log, in full detail, for the new Sprig app to import (CSV loses feed segments,
/// diaper amounts and running timers). Each entry is already shaped like the new app's rows
/// (`packages/shared/src/entries.ts`): times in ms since 1970, metric values, raw values exactly as
/// stored, null where nothing was recorded. Reading the store never changes it.
///
/// ```json
/// { "format": "sprig-export", "version": 1, "exportedAt": 1765400000000,
///   "baby": { "birthDate": "2026-09-01", "sex": "girl" },
///   "counts": { "feed": 412, "diaper": 380, "bottle": 12 },
///   "entries": [ { "id": "…", "kind": "feed", "at": …, "endAt": …, "note": "", "deleted": false,
///                  "segments": [ { "side": "left", "start": …, "end": … } ] } ] }
/// ```
struct JSONExport: Transferable {
    let feeds: [FeedCopy]
    let diapers: [DiaperCopy]
    let events: [EventCopy]
    let birthDate: Date?
    let sex: String?

    init(feeds: [Feed], diapers: [Diaper], events: [Event]) {
        self.feeds = feeds.map(FeedCopy.init)
        self.diapers = diapers.map(DiaperCopy.init)
        self.events = events.map(EventCopy.init)
        birthDate = BabyProfile.birthDate
        sex = SprigSettings.defaults.string(forKey: BabyProfile.sexKey)
    }

    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .json) { try $0.data() }
            .suggestedFileName("sprig-export.json")
    }

    // Plain copies, so the file is built off the main actor and only when it's shared.
    struct SegmentCopy: Sendable { var side: String; var start: Date; var end: Date? }
    struct FeedCopy: Sendable {
        var id: UUID; var start: Date; var end: Date?; var note: String; var segments: [SegmentCopy]
        init(_ f: Feed) {
            id = f.id; start = f.start; end = f.end; note = f.note
            segments = f.orderedSegments.map { SegmentCopy(side: $0.sideRaw, start: $0.start, end: $0.end) }
        }
    }
    struct DiaperCopy: Sendable {
        var id: UUID; var date: Date; var pee, poop: Bool; var note: String
        var peeAmount, poopAmount: Int?; var poopColor, poopConsistency: String?
        init(_ d: Diaper) {
            id = d.id; date = d.date; pee = d.pee; poop = d.poop; note = d.note
            peeAmount = d.peeAmountRaw; poopAmount = d.poopAmountRaw
            poopColor = d.poopColorRaw; poopConsistency = d.poopConsistencyRaw
        }
    }
    struct EventCopy: Sendable {
        var id: UUID; var kind: String; var date: Date; var note, name, dose: String
        var contents, method: String?
        var amountML, leftML, rightML, durationSeconds, temperatureC, weightKG, lengthCM, headCM: Double?
        init(_ e: Event) {
            id = e.id; kind = e.kindRaw; date = e.date; note = e.note; name = e.name; dose = e.dose
            contents = e.contentsRaw; method = e.methodRaw
            amountML = e.amountML; leftML = e.leftML; rightML = e.rightML; durationSeconds = e.durationSeconds
            temperatureC = e.temperatureC; weightKG = e.weightKG; lengthCM = e.lengthCM; headCM = e.headCM
        }
    }

    func data() throws -> Data {
        func ms(_ d: Date) -> Double { (d.timeIntervalSince1970 * 1000).rounded() }
        func ms(_ d: Date?) -> Any { d.map { ms($0) } ?? NSNull() }
        func value(_ v: Any?) -> Any { v ?? NSNull() }
        func common(_ id: UUID, _ kind: String, _ at: Date, _ note: String) -> [String: Any] {
            ["id": id.uuidString.lowercased(), "kind": kind, "at": ms(at), "note": note, "deleted": false]
        }

        var entries: [[String: Any]] = []
        for f in feeds {
            var row = common(f.id, "feed", f.start, f.note)
            row["endAt"] = ms(f.end)
            row["segments"] = f.segments.map { s -> [String: Any] in
                var seg: [String: Any] = ["side": s.side, "start": ms(s.start)]
                // A running side has no end, as the new app stores it.
                if let end = s.end { seg["end"] = ms(end) }
                return seg
            }
            entries.append(row)
        }
        for d in diapers {
            var row = common(d.id, "diaper", d.date, d.note)
            row["pee"] = d.pee
            row["poop"] = d.poop
            row["peeAmount"] = value(d.peeAmount)
            row["poopAmount"] = value(d.poopAmount)
            row["poopColor"] = value(d.poopColor)
            row["poopConsistency"] = value(d.poopConsistency)
            entries.append(row)
        }
        for e in events {
            var row = common(e.id, e.kind, e.date, e.note)
            // Only the kind's own fields: the editor clears the others (EventDraft.apply).
            switch EventKind(rawValue: e.kind) {
            case .bottle:
                row["amountML"] = value(e.amountML); row["contents"] = value(e.contents)
                row["durationSeconds"] = value(e.durationSeconds)
            case .pump:
                row["leftML"] = value(e.leftML); row["rightML"] = value(e.rightML)
                row["durationSeconds"] = value(e.durationSeconds)
            case .medicine:
                row["name"] = e.name; row["dose"] = e.dose
            case .temperature:
                row["temperatureC"] = value(e.temperatureC); row["method"] = value(e.method)
            case .growth:
                row["weightKG"] = value(e.weightKG); row["lengthCM"] = value(e.lengthCM); row["headCM"] = value(e.headCM)
            case .tummyTime:
                row["durationSeconds"] = value(e.durationSeconds)
            case .bath:
                break
            case nil:
                // An unknown kind goes out as stored, so the import reports it instead of guessing.
                row["amountML"] = value(e.amountML); row["contents"] = value(e.contents)
                row["leftML"] = value(e.leftML); row["rightML"] = value(e.rightML)
                row["durationSeconds"] = value(e.durationSeconds); row["name"] = e.name; row["dose"] = e.dose
                row["temperatureC"] = value(e.temperatureC); row["method"] = value(e.method)
                row["weightKG"] = value(e.weightKG); row["lengthCM"] = value(e.lengthCM); row["headCM"] = value(e.headCM)
            }
            entries.append(row)
        }

        var counts: [String: Int] = [:]
        for row in entries { counts[row["kind"] as! String, default: 0] += 1 }

        let birth = birthDate.map { date -> String in
            let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
            return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
        }
        let file: [String: Any] = [
            "format": "sprig-export",
            "version": 1,
            "exportedAt": ms(Date.now),
            "baby": ["birthDate": value(birth), "sex": value(sex.flatMap { $0.isEmpty ? nil : $0 })],
            "counts": counts,
            "entries": entries,
        ]
        return try JSONSerialization.data(withJSONObject: file, options: [.prettyPrinted, .sortedKeys])
    }
}
