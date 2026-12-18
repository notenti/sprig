import Foundation
import SwiftUI
import WidgetKit

// What the Apple Watch app (targets/watch) and its complications (targets/watch-widget, which links this file) share:
// the snapshot the phone sends, the taps the watch makes on it, and Sprig's colors, space, type and glyphs.
//
// The watch never writes the baby's history. The phone sends it the widget snapshot (src/widgets/ios.ts, through
// modules/live-activity WatchLink.swift), and the watch sends its taps back, which the phone writes through its
// Tracker. Until the phone says it has a tap, the watch shows it on top of the last snapshot (`WatchState.shown`).

// MARK: - The snapshot

enum Side: String, Codable, Sendable {
    case left, right
    var other: Side { self == .left ? .right : .left }
    var name: String { self == .left ? "Left" : "Right" }
}

enum DiaperKind: String, Codable, Sendable {
    case pee, poop, both
    var hasPee: Bool { self != .poop }
    var hasPoop: Bool { self != .pee }
}

enum BottleContents: String, Codable, Sendable {
    case breastMilk, formula
    var name: String { self == .breastMilk ? "Breast milk" : "Formula" }
}

/// A running feed, as the Live Activity has it (NursingActivityAttributes.ContentState).
struct Nursing: Codable, Hashable, Sendable {
    var runningSide: Side?
    var runningSince: Date?
    /// Seconds on each side, not counting the running turn.
    var leftBefore: TimeInterval
    var rightBefore: TimeInterval
    var lastSide: Side?

    func before(_ side: Side) -> TimeInterval { side == .left ? leftBefore : rightBefore }
    var isPaused: Bool { runningSide == nil }

    func seconds(_ side: Side, at now: Date) -> TimeInterval {
        guard runningSide == side, let runningSince else { return before(side) }
        return before(side) + max(0, now.timeIntervalSince(runningSince))
    }

    func total(at now: Date) -> TimeInterval { seconds(.left, at: now) + seconds(.right, at: now) }

    /// nextStartSide in src/data/model.ts: the side finished on, or the other when only one side was fed.
    var nextStartSide: Side? {
        guard let lastSide else { return nil }
        return before(lastSide.other) > 0 ? lastSide : lastSide.other
    }

    mutating func close(at now: Date) {
        guard let side = runningSide, let since = runningSince else { return }
        let seconds = max(0, now.timeIntervalSince(since))
        if side == .left { leftBefore += seconds } else { rightBefore += seconds }
        runningSide = nil
        runningSince = nil
    }
}

/// The phone's widget snapshot (targets/widget/WidgetSnapshot.swift, written by src/widgets/ios.ts). Dates are
/// Swift's default: seconds since 2001. Every field the watch doesn't need is left out; every one it reads is
/// optional or has a default, so a snapshot from an older phone still decodes.
struct WatchSnapshot: Codable, Sendable {
    var day: Date = Calendar.current.startOfDay(for: .now)
    var nextSide: Side = .left
    var lastFeedStart: Date?
    var lastFeedSide: Side?
    var lastBottle: Date?
    var lastBottleML: Double?
    var lastBottleContents: BottleContents?
    var lastPee: Date?
    var lastPoop: Date?
    var nursing: Nursing?
    var nursingStart: Date?
    var potty: Bool?
    var sleepStart: Date?
    var sleepEnd: Date?

    var isPotty: Bool { potty ?? false }

    /// When the baby last ate, by breast or bottle.
    var lastFedAt: Date? {
        guard let lastBottle else { return lastFeedStart }
        return lastBottle > (lastFeedStart ?? .distantPast) ? lastBottle : lastFeedStart
    }

    var lastDiaper: Date? { [lastPee, lastPoop].compactMap { $0 }.max() }

    /// What the last diaper was: "a pee", "a poop" or "pee and poop".
    var lastDiaperWords: String? {
        guard let at = lastDiaper else { return nil }
        if lastPee == at && lastPoop == at { return "pee and poop" }
        return lastPee == at ? "a pee" : "a poop"
    }

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        day = try c.decodeIfPresent(Date.self, forKey: .day) ?? Calendar.current.startOfDay(for: .now)
        nextSide = (try? c.decodeIfPresent(Side.self, forKey: .nextSide)) ?? .left
        lastFeedStart = try c.decodeIfPresent(Date.self, forKey: .lastFeedStart)
        lastFeedSide = try? c.decodeIfPresent(Side.self, forKey: .lastFeedSide)
        lastBottle = try c.decodeIfPresent(Date.self, forKey: .lastBottle)
        lastBottleML = try c.decodeIfPresent(Double.self, forKey: .lastBottleML)
        lastBottleContents = try? c.decodeIfPresent(BottleContents.self, forKey: .lastBottleContents)
        lastPee = try c.decodeIfPresent(Date.self, forKey: .lastPee)
        lastPoop = try c.decodeIfPresent(Date.self, forKey: .lastPoop)
        nursing = try? c.decodeIfPresent(Nursing.self, forKey: .nursing)
        nursingStart = try c.decodeIfPresent(Date.self, forKey: .nursingStart)
        potty = try c.decodeIfPresent(Bool.self, forKey: .potty)
        sleepStart = try c.decodeIfPresent(Date.self, forKey: .sleepStart)
        sleepEnd = try c.decodeIfPresent(Date.self, forKey: .sleepEnd)
    }
}

// MARK: - Taps

/// One tap on the watch, in the shape of the phone's queue (src/widgets/pending.ts): an id (so a tap sent twice is
/// written once), its type, the time it was tapped in ms since 1970, and its side, kind or bottle.
struct WatchAction: Codable, Sendable, Identifiable {
    var id: String = UUID().uuidString.lowercased()
    var type: String
    var at: Double = (Date.now.timeIntervalSince1970 * 1000).rounded()
    var side: Side?
    var kind: DiaperKind?
    var amountML: Double?
    var contents: BottleContents?

    var date: Date { Date(timeIntervalSince1970: at / 1000) }

    /// The dictionary WatchConnectivity sends: property-list values only.
    var message: [String: Any] {
        var m: [String: Any] = ["id": id, "type": type, "at": at]
        if let side { m["side"] = side.rawValue }
        if let kind { m["kind"] = kind.rawValue }
        if let amountML { m["amountML"] = amountML }
        if let contents { m["contents"] = contents.rawValue }
        return m
    }

    static func tap(_ side: Side) -> Self { .init(type: "tap", side: side) }
    static func start(_ side: Side) -> Self { .init(type: "start", side: side) }
    static let finish = Self(type: "finish")
    static func diaper(_ kind: DiaperKind, potty: Bool) -> Self { .init(type: potty ? "potty" : "diaper", kind: kind) }
    static func bottle(_ ml: Double, _ contents: BottleContents?) -> Self { .init(type: "bottle", amountML: ml, contents: contents) }
    static let sleepStart = Self(type: "sleepStart")
    static let sleepStop = Self(type: "sleepStop")
}

extension WatchSnapshot {
    /// The snapshot with `action` done, by the same rules as the phone's Tracker (src/data/tracker.ts), so the watch
    /// shows a tap at once. The phone's next snapshot replaces it.
    func applying(_ action: WatchAction) -> WatchSnapshot {
        var s = self
        let now = action.date
        // A feed, a bottle or a diaper means the baby is awake: a running sleep ends (Tracker's `wake`).
        func wake() {
            guard let start = s.sleepStart, now > start else { return }
            s.sleepStart = nil
            s.sleepEnd = now
        }
        switch action.type {
        case "tap", "start":
            guard let side = action.side else { break }
            if var n = s.nursing {
                let was = n.runningSide
                if was == side && action.type == "start" { break }
                n.close(at: now)
                if was != side {
                    n.runningSide = side
                    n.runningSince = now
                    n.lastSide = side
                }
                s.nursing = n
            } else {
                s.nursing = Nursing(runningSide: side, runningSince: now, leftBefore: 0, rightBefore: 0, lastSide: side)
                s.nursingStart = now
                wake()
            }
        case "finish":
            guard var n = s.nursing else { break }
            n.close(at: now)
            if n.leftBefore + n.rightBefore >= 1 {
                s.lastFeedStart = s.nursingStart ?? now.addingTimeInterval(-(n.leftBefore + n.rightBefore))
                s.lastFeedSide = n.lastSide
                s.nextSide = n.nextStartSide ?? s.nextSide
            }
            s.nursing = nil
            s.nursingStart = nil
        case "diaper", "potty":
            guard let kind = action.kind else { break }
            if kind.hasPee { s.lastPee = now }
            if kind.hasPoop { s.lastPoop = now }
            wake()
        case "bottle":
            s.lastBottle = now
            s.lastBottleML = action.amountML
            s.lastBottleContents = action.contents ?? s.lastBottleContents
            wake()
        case "sleepStart":
            if s.sleepStart == nil { s.sleepStart = now }
        case "sleepStop":
            if let start = s.sleepStart, now > start {
                s.sleepStart = nil
                s.sleepEnd = now
            }
        default:
            break
        }
        return s
    }
}

/// The watch's own copy of what it shows, kept in its App Group so the complications draw the same thing: the
/// phone's last snapshot and the taps the phone hasn't confirmed yet.
struct WatchState: Codable, Sendable {
    var base = WatchSnapshot()
    var pending: [WatchAction] = []
    var unitSystem: String?
    /// The app's Volume choice ("ml", "oz", or absent for Automatic, which goes with `unitSystem`).
    var volumeUnit: String?
    var timeFormat: String?

    /// What to draw: the phone's snapshot with the watch's own taps on top.
    var shown: WatchSnapshot { pending.reduce(base) { $0.applying($1) } }

    static let key = "watchState"

    /// "group." + the iPhone app's bundle id. The watch app's id is the phone's + ".watchkitapp", and its
    /// complications' that + ".complications".
    static let appGroup: String = {
        var id = Bundle.main.bundleIdentifier ?? ""
        for suffix in [".complications", ".watchkitapp"] where id.hasSuffix(suffix) {
            id = String(id.dropLast(suffix.count))
        }
        return "group." + id
    }()

    nonisolated(unsafe) static let defaults = UserDefaults(suiteName: appGroup) ?? .standard

    static func read() -> WatchState {
        guard let data = defaults.data(forKey: key), let s = try? JSONDecoder().decode(WatchState.self, from: data) else {
            return WatchState()
        }
        return s
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) { Self.defaults.set(data, forKey: Self.key) }
        WidgetCenter.shared.reloadAllTimelines()
    }
}

// MARK: - Words

enum Fmt {
    /// Elapsed time in the since strip's notation: "0m", "25m", "1h 20m", "1d 6h", "3d". (sinceFigure in src/data/format.ts)
    static func since(_ date: Date, now: Date = .now) -> String {
        let total = max(0, Int(now.timeIntervalSince(date))) / 60
        let d = total / 1440, h = total / 60, m = total % 60
        if d >= 2 { return "\(d)d" }
        if d == 1 { return h % 24 == 0 ? "1d" : "1d \(h % 24)h" }
        if h == 0 { return "\(m)m" }
        return m == 0 ? "\(h)h" : "\(h)h \(m)m"
    }

    /// A running time with its units, never a bare 3:02 that reads as a time of day: "4m 41s", "1h 2m", or with
    /// `seconds` false "4m". Whole units, rounded down. (Fmt.feedTime in the iPhone widget.)
    static func duration(_ seconds: TimeInterval, seconds withSeconds: Bool = true) -> String {
        let total = max(0, Int(seconds))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        if h > 0 { return m > 0 ? "\(h)h \(m)m" : "\(h)h" }
        if withSeconds { return m > 0 ? "\(m)m \(s)s" : "\(s)s" }
        return "\(m)m"
    }

    /// How a time that ticks on its own reads: "4m 41s", "1h 2m".
    static let tickingStyle = Duration.UnitsFormatStyle.units(
        allowed: [.hours, .minutes, .seconds], width: .narrow, maximumUnitCount: 2, fractionalPart: .hide(rounded: .towardZero)
    )

    /// "2:15 PM" or "14:15"; the app's Time choice ("12h", "24h") wins over the watch's.
    static func time(_ date: Date, format: String?) -> String {
        let template: String
        switch format {
        case "12h": template = "hmm"
        case "24h": template = "HHmm"
        default: return date.formatted(date: .omitted, time: .shortened)
        }
        let f = DateFormatter()
        f.dateFormat = DateFormatter.dateFormat(fromTemplate: template, options: 0, locale: .current)
        return f.string(from: date)
    }
}

enum Units {
    static let mlPerOunce = 29.5735

    /// The app's Units choice ("metric", "us", or Automatic by the watch's region).
    static func usesMetric(_ system: String?) -> Bool {
        switch system {
        case "metric": true
        case "us": false
        default: Locale.current.measurementSystem != .us
        }
    }

    /// Bottles in mL? The app's Volume choice, or Automatic, which goes with its Units choice.
    static func usesMillilitres(_ system: String?, _ volume: String?) -> Bool {
        switch volume {
        case "ml": true
        case "oz": false
        default: usesMetric(system)
        }
    }

    /// "90 mL" or "3 oz" (half ounces shown as "3.5 oz").
    static func volume(_ ml: Double, metric: Bool) -> String {
        if metric { return "\(Int(ml.rounded())) mL" }
        let oz = (ml / mlPerOunce * 2).rounded() / 2
        return oz.truncatingRemainder(dividingBy: 1) == 0 ? "\(Int(oz)) oz" : String(format: "%.1f oz", oz)
    }
}

// MARK: - Look

/// Sprig's dark palette (src/ui/palette.ts `dark`; the watch is always dark) and space (src/ui/space.ts). The
/// iPhone widget keeps the full copy in targets/widget/Theme.swift; `npm test` checks both against the app's.
enum Theme {
    static let pine = Color(hex: 0x2FC79B)     // left side
    static let amber = Color(hex: 0xF59749)    // right side
    static let heather = Color(hex: 0xEE8FC6)  // bottle
    static let rain = Color(hex: 0x5BB4F0)     // pee
    static let bark = Color(hex: 0xC4A182)     // poop
    static let dusk = Color(hex: 0x7088FF)     // sleep
    static let ink = Color(hex: 0xF1F3F5)
    static let secondary = Color(hex: 0xA3AAB2)
    static let paper = Color(hex: 0x111316)    // ink on a solid fill (dark paper)
    static let wash = Color(hex: 0x1F2328)

    static func color(_ side: Side) -> Color { side == .left ? pine : amber }

    /// A soft fill in a family color (palette.ts `tint`).
    static func tint(_ color: Color) -> Color { color.opacity(0.19) }

    /// Tiles and buttons (TILE in the app).
    static let tile: CGFloat = 16
}

enum Space {
    static let part: CGFloat = 4
    static let near: CGFloat = 8
    static let inset: CGFloat = 12
    static let group: CGFloat = 16
    static let section: CGFloat = 20
    static let screen: CGFloat = 20
    static let apart: CGFloat = 24
    static let end: CGFloat = 32
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

extension Font {
    /// Allo (bundled, Info.plist UIAppFonts) at a size that grows with the watch's text size. Large sizes use its
    /// Display cut, small ones its Text cut, as the iPhone widget's.
    static func allo(_ size: CGFloat, _ weight: Font.Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
        let cut: String = switch weight {
        case .medium: "Medium"
        case .semibold: "SemiBold"
        case .bold: "Bold"
        default: "Regular"
        }
        return .custom("AlloVariable-" + (size >= 24 ? "Display" : "") + cut, size: size, relativeTo: style)
    }
}

/// One of Sprig's glyphs (src/ui/glyphs.ts, written into Glyphs.xcassets by scripts/glyphs.mts), tinted by the
/// foreground style. 14 pt and under draws the small version: a heavier line, no inner detail.
struct Glyph: View {
    let name: String
    let size: CGFloat
    init(_ name: String, size: CGFloat) {
        self.name = name
        self.size = size
    }

    var body: some View {
        Image(size <= 14 ? "glyph.\(name).small" : "glyph.\(name)")
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// Pee and poop together: the drop in pee's color behind the poop in poop's.
struct BothGlyph: View {
    var size: CGFloat = 16
    var body: some View {
        ZStack {
            Glyph("peeAndPoop", size: size).foregroundStyle(Theme.rain)
            Glyph("peeAndPoop.second", size: size).foregroundStyle(Theme.bark)
        }
    }
}
