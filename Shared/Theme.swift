import SwiftUI

enum Theme {
    static let left = Color(red: 0.23, green: 0.66, blue: 0.64)   // teal
    static let right = Color(red: 0.53, green: 0.43, blue: 0.87)  // lavender
    static let pee = Color(red: 0.96, green: 0.73, blue: 0.18)    // warm yellow
    static let poop = Color(red: 0.62, green: 0.43, blue: 0.28)   // soft brown
    static let feed = Color(red: 0.91, green: 0.47, blue: 0.56)   // rose

    static func color(_ side: Side) -> Color { side == .left ? left : right }
}

enum Fmt {
    /// "45m", "1h 5m", "2h"
    static func duration(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded()))
        let h = total / 3600, m = (total % 3600) / 60
        if h > 0 { return m > 0 ? "\(h)h \(m)m" : "\(h)h" }
        if m > 0 { return "\(m)m" }
        return total > 0 ? "\(total)s" : "0m"
    }

    /// "4:05", "1:02:09"
    static func clock(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        return h > 0
            ? String(format: "%d:%02d:%02d", h, m, s)
            : String(format: "%d:%02d", m, s)
    }

    /// "just now", "25m ago", "1h 20m ago"
    static func ago(_ date: Date?, now: Date = .now) -> String {
        guard let date else { return "—" }
        let s = now.timeIntervalSince(date)
        if s < 60 { return "just now" }
        let total = Int(s) / 60
        let h = total / 60, m = total % 60
        if h == 0 { return "\(m)m ago" }
        return m == 0 ? "\(h)h ago" : "\(h)h \(m)m ago"
    }

    static func axisMinutes(_ minutes: Double) -> String {
        let m = Int(minutes.rounded())
        if m >= 60 { return m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h\(m % 60)" }
        return "\(m)m"
    }

    static func number(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)))
    }
}
