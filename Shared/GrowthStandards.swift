import Foundation

/// The baby's sex, for choosing a growth chart. Stored only on this device.
enum BabySex: String, CaseIterable, Identifiable, Sendable {
    case girl, boy

    var id: String { rawValue }
    var title: String { self == .girl ? "Girl" : "Boy" }
}

/// Birth date and sex, which percentiles need. Both live in the App Group's UserDefaults.
enum BabyProfile {
    static let birthDateKey = "birthDate"
    static let sexKey = "babySex"

    static var birthDate: Date? {
        let t = SprigSettings.defaults.double(forKey: birthDateKey)
        return t > 0 ? Date(timeIntervalSinceReferenceDate: t) : nil
    }

    static var sex: BabySex? {
        SprigSettings.defaults.string(forKey: sexKey).flatMap(BabySex.init(rawValue:))
    }

}

/// WHO Child Growth Standards, birth to 24 months, using the LMS method:
/// z = ((x / M)^L − 1) / (L·S), and back again x = M·(1 + L·S·z)^(1/L).
enum GrowthStandards {
    enum Metric: Sendable { case weight, length, head }

    struct Key: Hashable, Sendable {
        let sex: BabySex
        let metric: Metric
    }

    struct LMS: Sendable {
        let l, m, s: Double
        init(_ l: Double, _ m: Double, _ s: Double) { self.l = l; self.m = m; self.s = s }

        func z(_ x: Double) -> Double {
            abs(l) < 1e-9 ? log(x / m) / s : (pow(x / m, l) - 1) / (l * s)
        }

        func value(z: Double) -> Double {
            abs(l) < 1e-9 ? m * exp(s * z) : m * pow(1 + l * s * z, 1 / l)
        }
    }

    /// The charts cover birth to 24 months.
    static let maxMonths = 24.0

    /// Age in months the way the WHO tables count them (average month length).
    static func months(from birth: Date, to date: Date) -> Double {
        date.timeIntervalSince(birth) / 86_400 / 30.4375
    }

    /// LMS at a fractional age, interpolated between the monthly rows. Nil outside 0–24 months.
    static func lms(_ metric: Metric, sex: BabySex, months: Double) -> LMS? {
        guard months >= 0, months <= maxMonths, let rows = table[Key(sex: sex, metric: metric)] else { return nil }
        let i = min(Int(months), rows.count - 2)
        let t = months - Double(i)
        let a = rows[i], b = rows[i + 1]
        return LMS(a.l + (b.l - a.l) * t, a.m + (b.m - a.m) * t, a.s + (b.s - a.s) * t)
    }

    /// 0–100.
    static func percentile(z: Double) -> Double {
        50 * (1 + erf(z / 2.squareRoot()))
    }

    /// z-scores for the curves drawn behind a chart.
    static let z3 = -1.8808, z15 = -1.0364, z85 = 1.0364, z97 = 1.8808

    /// "62nd percentile", "below the 1st percentile".
    static func describe(percentile p: Double) -> String {
        if p < 1 { return "Below the 1st percentile" }
        if p > 99 { return "Above the 99th percentile" }
        let n = Int(p.rounded())
        let suffix: String
        switch (n % 10, n % 100) {
        case (_, 11...13): suffix = "th"
        case (1, _): suffix = "st"
        case (2, _): suffix = "nd"
        case (3, _): suffix = "rd"
        default: suffix = "th"
        }
        return "\(n)\(suffix) percentile"
    }
}
