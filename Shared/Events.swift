import Foundation
import SwiftData

/// Everything logged besides nursing and diapers. One model with optional fields per kind keeps
/// the editor, log rows, History and export in one place. Values are stored in metric.
enum EventKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case bottle, pump, medicine, temperature, growth, tummyTime, bath

    var id: String { rawValue }

    var title: String {
        switch self {
        case .bottle: "Bottle"
        case .pump: "Pumping"
        case .medicine: "Medicine"
        case .temperature: "Temperature"
        case .growth: "Growth"
        case .tummyTime: "Tummy time"
        case .bath: "Bath"
        }
    }

    /// Short label for buttons.
    var shortTitle: String {
        switch self {
        case .pump: "Pump"
        case .temperature: "Temp"
        default: title
        }
    }

    var glyph: String {
        switch self {
        case .bottle: "waterbottle.fill"
        case .pump: "drop.halffull"
        case .medicine: "pills.fill"
        case .temperature: "thermometer.medium"
        case .growth: "ruler.fill"
        case .tummyTime: "teddybear.fill"
        case .bath: "bathtub.fill"
        }
    }
}

enum BottleContents: String, Codable, CaseIterable, Identifiable, Sendable {
    case breastMilk, formula

    var id: String { rawValue }
    var title: String { self == .breastMilk ? "Breast milk" : "Formula" }
}

enum TemperatureMethod: String, Codable, CaseIterable, Identifiable, Sendable {
    case rectal, armpit, ear, forehead

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
}

@Model
final class Event {
    var id: UUID = UUID()
    var kindRaw: String = EventKind.bottle.rawValue
    var date: Date = Date.now
    var note: String = ""

    /// Bottle: amount fed. Nil while a timed bottle is still going; set when it's finished.
    var amountML: Double?
    var contentsRaw: String?
    /// Pumping, tummy time and timed bottles: how long it took. Tummy time leaves it nil while the timer runs.
    var leftML: Double?
    var rightML: Double?
    var durationSeconds: Double?
    /// Medicine.
    var name: String = ""
    var dose: String = ""
    /// Temperature.
    var temperatureC: Double?
    var methodRaw: String?
    /// Growth.
    var weightKG: Double?
    var lengthCM: Double?
    var headCM: Double?

    init(kind: EventKind, date: Date = .now) {
        self.kindRaw = kind.rawValue
        self.date = date
    }
}

extension Event {
    var kind: EventKind { EventKind(rawValue: kindRaw) ?? .bottle }
    var contents: BottleContents? { contentsRaw.flatMap(BottleContents.init(rawValue:)) }
    var method: TemperatureMethod? { methodRaw.flatMap(TemperatureMethod.init(rawValue:)) }

    var pumpedML: Double { (leftML ?? 0) + (rightML ?? 0) }

    /// Tummy time or a bottle with its timer still going. A running bottle has no amount yet:
    /// every finished bottle has one, so older entries never look like timers.
    var isRunning: Bool {
        switch kind {
        case .tummyTime: durationSeconds == nil
        case .bottle: amountML == nil
        default: false
        }
    }

    /// How long a tummy time or timed bottle lasted, or has lasted so far.
    func elapsed(now: Date = .now) -> TimeInterval { durationSeconds ?? max(0, now.timeIntervalSince(date)) }

    /// 38 °C (100.4 °F) or higher is a fever for a baby.
    var isFever: Bool { (temperatureC ?? 0) >= 38 }

    /// One line for log rows: "Bottle, 3 oz", "Pumped 4 oz", "Tylenol", "100.4 °F", "Growth".
    var title: String {
        switch kind {
        case .bottle: isRunning ? "Bottle, running" : amountML.map { "Bottle, \(Units.volume($0))" } ?? "Bottle"
        case .pump: "Pumped \(Units.volume(pumpedML))"
        case .medicine: name.isEmpty ? "Medicine" : name
        case .temperature: temperatureC.map(Units.temperature) ?? "Temperature"
        case .growth: weightKG.map(Units.weight) ?? "Growth"
        case .tummyTime: isRunning ? "Tummy time, running" : "Tummy time, \(Fmt.duration(elapsed()))"
        case .bath: "Bath"
        }
    }

    /// Second line for log rows, or nil.
    var detail: String? {
        var parts: [String] = []
        switch kind {
        case .bottle:
            if let contents { parts.append(contents.title) }
            if !isRunning, let durationSeconds, durationSeconds > 0 { parts.append(Fmt.duration(durationSeconds)) }
        case .pump:
            if let leftML, leftML > 0 { parts.append("L \(Units.volume(leftML))") }
            if let rightML, rightML > 0 { parts.append("R \(Units.volume(rightML))") }
            if let durationSeconds, durationSeconds > 0 { parts.append(Fmt.duration(durationSeconds)) }
        case .medicine:
            if !dose.isEmpty { parts.append(dose) }
        case .temperature:
            if isFever { parts.append("Fever") }
            if let method { parts.append(method.title) }
        case .growth:
            if let lengthCM { parts.append("Length \(Units.length(lengthCM))") }
            if let headCM { parts.append("Head \(Units.length(headCM))") }
        case .tummyTime, .bath:
            break
        }
        var text = parts.joined(separator: " · ")
        if !note.isEmpty { text += text.isEmpty ? note : " — \(note)" }
        return text.isEmpty ? nil : text
    }

    /// What to show under a quick-log button: the last value and how long ago.
    func summary(now: Date = .now) -> String {
        let ago = Fmt.ago(date, now: now)
        switch kind {
        case .bottle: return isRunning ? "Running · \(Fmt.duration(elapsed(now: now)))" : "\(amountML.map(Units.volume) ?? "Bottle") · \(ago)"
        case .pump: return "\(Units.volume(pumpedML)) · \(ago)"
        case .medicine: return "\(name.isEmpty ? "Given" : name) · \(ago)"
        case .temperature: return "\(temperatureC.map(Units.temperature) ?? "—") · \(ago)"
        case .growth: return "\(weightKG.map(Units.weight) ?? "Measured") · \(ago)"
        case .tummyTime: return "\(Fmt.duration(elapsed(now: now))) · \(ago)"
        case .bath: return ago.prefix(1).uppercased() + ago.dropFirst()
        }
    }
}

/// An editable copy of an event, so Cancel leaves the stored one untouched.
struct EventDraft {
    var kind: EventKind
    var date: Date = .now
    var note = ""
    var amountML: Double = 0
    var contents: BottleContents = .breastMilk
    var leftML: Double = 0
    var rightML: Double = 0
    var durationMinutes: Int = 15
    /// The stored length, kept to the second until the minutes stepper is used.
    private var storedDuration: (seconds: Double, minutes: Int)?
    var name = ""
    var dose = ""
    var temperatureC: Double?
    var method: TemperatureMethod = .armpit
    var weightKG: Double?
    var lengthCM: Double?
    var headCM: Double?

    init(kind: EventKind) { self.kind = kind }

    /// A copy of an existing event.
    init(_ e: Event) {
        kind = e.kind
        date = e.date
        note = e.note
        amountML = e.amountML ?? 0
        contents = e.contents ?? .breastMilk
        leftML = e.leftML ?? 0
        rightML = e.rightML ?? 0
        // A running timer opens at its length so far; saving it stops the timer.
        let seconds = e.isRunning ? e.elapsed() : (e.durationSeconds ?? 0)
        durationMinutes = max(e.kind == .tummyTime || e.isRunning ? 1 : 0, Int((seconds / 60).rounded()))
        if [.pump, .tummyTime, .bottle].contains(e.kind) {
            storedDuration = (seconds, durationMinutes)
        }
        name = e.name
        dose = e.dose
        temperatureC = e.temperatureC
        method = e.method ?? .armpit
        weightKG = e.weightKG
        lengthCM = e.lengthCM
        headCM = e.headCM
    }

    /// A new entry that starts from the last one of its kind (same bottle size, same medicine…).
    init(kind: EventKind, after last: Event?) {
        self.init(kind: kind)
        if kind == .tummyTime { durationMinutes = 5 }
        // A bottle logged afterwards isn't timed unless a length is set.
        if kind == .bottle { durationMinutes = 0 }
        // Logged afterwards, so it ends now and started its length ago.
        defer { if [.pump, .tummyTime].contains(kind) { date = .now.addingTimeInterval(-durationSeconds) } }
        guard let last else {
            amountML = Units.usesMetric ? 60 : Units.ml(fromOunces: 2)
            return
        }
        switch kind {
        case .bottle:
            amountML = last.amountML ?? 0
            contents = last.contents ?? .breastMilk
        case .pump:
            leftML = last.leftML ?? 0
            rightML = last.rightML ?? 0
            durationMinutes = Int(((last.durationSeconds ?? 900) / 60).rounded())
        case .medicine:
            name = last.name
            dose = last.dose
        case .temperature:
            method = last.method ?? .armpit
        case .tummyTime:
            if let s = last.durationSeconds { durationMinutes = max(1, Int((s / 60).rounded())) }
        case .growth, .bath:
            break
        }
    }

    /// Seconds to save: the stored length if the minutes are untouched, so a 40 s session
    /// doesn't become a minute when only the note changes.
    var durationSeconds: Double {
        if let storedDuration, storedDuration.minutes == durationMinutes { return storedDuration.seconds }
        return Double(durationMinutes) * 60
    }

    /// When it ended. Setting it changes the length, never the start; a timed entry keeps at
    /// least a minute (pumping can be zero, as before).
    var end: Date {
        get { date.addingTimeInterval(durationSeconds) }
        set {
            let minutes = Int((newValue.timeIntervalSince(date) / 60).rounded())
            durationMinutes = max(kind == .pump ? 0 : 1, minutes)
        }
    }

    var canSave: Bool {
        switch kind {
        case .bottle: amountML > 0
        case .pump: leftML + rightML > 0
        case .medicine: !name.trimmingCharacters(in: .whitespaces).isEmpty
        case .temperature: (temperatureC ?? 0) > 30 && (temperatureC ?? 0) < 45
        case .growth: weightKG != nil || lengthCM != nil || headCM != nil
        case .tummyTime: durationMinutes > 0
        case .bath: true
        }
    }

    func apply(to e: Event) {
        e.kindRaw = kind.rawValue
        e.date = date
        e.note = note
        // Clear fields that belong to other kinds so an edit never leaves stray values.
        e.amountML = kind == .bottle ? amountML : nil
        e.contentsRaw = kind == .bottle ? contents.rawValue : nil
        e.leftML = kind == .pump ? leftML : nil
        e.rightML = kind == .pump ? rightML : nil
        switch kind {
        case .pump, .tummyTime: e.durationSeconds = durationSeconds
        // A bottle's length is optional: zero means it wasn't timed.
        case .bottle: e.durationSeconds = durationSeconds > 0 ? durationSeconds : nil
        default: e.durationSeconds = nil
        }
        e.name = kind == .medicine ? name.trimmingCharacters(in: .whitespaces) : ""
        e.dose = kind == .medicine ? dose.trimmingCharacters(in: .whitespaces) : ""
        e.temperatureC = kind == .temperature ? temperatureC : nil
        e.methodRaw = kind == .temperature ? method.rawValue : nil
        e.weightKG = kind == .growth ? weightKG : nil
        e.lengthCM = kind == .growth ? lengthCM : nil
        e.headCM = kind == .growth ? headCM : nil
    }
}
