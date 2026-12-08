import Foundation

/// Metric or US units for display and entry. Stored values are always metric.
enum UnitSystem: String, CaseIterable, Identifiable, Sendable {
    case automatic, metric, us

    var id: String { rawValue }
    var title: String {
        switch self {
        case .automatic: "Automatic"
        case .metric: "Metric"
        case .us: "US"
        }
    }
}

enum Units {
    static let key = "unitSystem"

    static var system: UnitSystem {
        UnitSystem(rawValue: SprigSettings.defaults.string(forKey: key) ?? "") ?? .automatic
    }

    static var usesMetric: Bool {
        switch system {
        case .metric: true
        case .us: false
        case .automatic: Locale.current.measurementSystem != .us
        }
    }

    // MARK: Conversions

    static let mlPerOunce = 29.5735
    static func ml(fromOunces oz: Double) -> Double { oz * mlPerOunce }
    static func ounces(fromML ml: Double) -> Double { ml / mlPerOunce }

    static func pounds(fromKG kg: Double) -> Double { kg * 2.20462 }
    static func kg(fromPounds lb: Double) -> Double { lb / 2.20462 }

    static func inches(fromCM cm: Double) -> Double { cm / 2.54 }
    static func cm(fromInches inch: Double) -> Double { inch * 2.54 }

    static func fahrenheit(fromC c: Double) -> Double { c * 9 / 5 + 32 }
    static func celsius(fromF f: Double) -> Double { (f - 32) * 5 / 9 }

    // MARK: Formatting

    private static func num(_ value: Double, _ digits: Int) -> String {
        value.formatted(.number.precision(.fractionLength(0...digits)))
    }

    /// "90 mL" or "3 oz"
    static func volume(_ ml: Double) -> String {
        usesMetric ? "\(num(ml, 0)) mL" : "\(num(ounces(fromML: ml), 1)) oz"
    }

    /// "4.21 kg" or "9 lb 4 oz"
    static func weight(_ kg: Double) -> String {
        if usesMetric { return "\(num(kg, 2)) kg" }
        let totalOz = (pounds(fromKG: kg) * 16).rounded()
        let lb = Int(totalOz) / 16, oz = Int(totalOz) % 16
        return oz == 0 ? "\(lb) lb" : "\(lb) lb \(oz) oz"
    }

    /// "54.5 cm" or "21.5 in"
    static func length(_ cm: Double) -> String {
        usesMetric ? "\(num(cm, 1)) cm" : "\(num(inches(fromCM: cm), 2)) in"
    }

    /// "37.8 °C" or "100.1 °F"
    static func temperature(_ c: Double) -> String {
        usesMetric ? "\(num(c, 1)) °C" : "\(num(fahrenheit(fromC: c), 1)) °F"
    }

    static var volumeUnit: String { usesMetric ? "mL" : "oz" }
    static var lengthUnit: String { usesMetric ? "cm" : "in" }
    static var temperatureUnit: String { usesMetric ? "°C" : "°F" }
    /// Step for bottle and pump steppers: 10 mL or half an ounce.
    static var volumeStepML: Double { usesMetric ? 10 : ml(fromOunces: 0.5) }
}
