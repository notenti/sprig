import SwiftUI
import UIKit

// The widgets' copy of Sprig's palette, type and glyphs. Colors must match src/ui/palette.ts.

/// Sprig's design system: warm charcoal on white, hairlines instead of cards, glyphs instead of
/// emoji, and woodland colors that each stand for one thing and show up wherever that thing does.
enum Theme {
    // Clear sight (src/ui/palette.ts). Color by family: left, right, bottle (pumping, solids), pee, poop, diaper and potty, sleep, care and play; health is ink.
    static let moss = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)   // app accent, primary actions
    static let pine = dynamic(light: 0x007A5E, dark: 0x2FC79B, midnight: 0x4FA585)   // left side
    static let amber = dynamic(light: 0xB75905, dark: 0xF59749, midnight: 0xD88E57)  // right side
    static let berry = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)  // something running right now
    static let rain = dynamic(light: 0x0066B3, dark: 0x5BB4F0, midnight: 0x6F9FCB)   // pee
    static let bark = dynamic(light: 0x6E5540, dark: 0xC4A182, midnight: 0xB09378)   // poop
    static let heather = dynamic(light: 0xA8457F, dark: 0xEE8FC6, midnight: 0xC98AB0) // bottle
    static let iris = dynamic(light: 0x4E388A, dark: 0xCFBCFF, midnight: 0xB7ABE0)    // diaper and potty
    static let dusk = dynamic(light: 0x1E40B8, dark: 0x7088FF, midnight: 0x6070B8)    // sleep
    static let tide = dynamic(light: 0x0096B4, dark: 0x7FDDE6, midnight: 0x70B0B8)    // care and play: tummy time, bath
    static let clay = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)   // pumping

    // Neutrals: near-black on white, near-white on charcoal.
    static let ink = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)
    static let stone = dynamic(light: 0xA3AAB2, dark: 0x5E656D, midnight: 0x6B5F4D)  // second series in charts
    static let paper = dynamic(light: 0xFFFFFF, dark: 0x111316, midnight: 0x000000)
    static let sidebar = dynamic(light: 0xF2F3F4, dark: 0x1F2328, midnight: 0x0E0C09)  // grey off-white behind the sidebar
    static let wash = dynamic(light: 0xF2F3F4, dark: 0x1F2328, midnight: 0x16130F)   // quiet fill behind controls
    /// Midnight's paper on its own, for system surfaces drawn outside the widget's traits (the
    /// widgets' container and the Live Activity's background).
    static let midnightPaper = Color(UIColor(hex: 0x000000))
    static let hairline = dynamic(light: 0xDFE2E5, dark: 0x2F343A, midnight: 0x2A241C)

    /// Soft corner for controls. Content sections stay flat.
    static let corner: CGFloat = 10
    /// A tile's glyph: solo over its 12 pt word (1.5 ×, the spec in src/ui/glyphs.ts), and the glyphs
    /// in a big tile's title row, so every widget button draws its glyph at one size.
    static let tileGlyph: CGFloat = 18

    // Semantic roles
    static let left = pine
    static let right = amber
    static let pee = rain
    static let poop = bark
    static let live = berry
    static let bottle = heather
    static let diaper = iris
    static let pump = clay

    /// Each log type's color. Health and care entries stay in ink.
    static func color(_ kind: EventKind) -> Color {
        switch kind {
        case .bottle: bottle
        case .pump: pump
        // Care and health stay in plain ink, so moss keeps meaning "do this".
        case .medicine, .temperature, .growth, .tummyTime, .bath: ink
        }
    }

    static func color(_ side: Side) -> Color { side == .left ? left : right }

    /// A soft fill in a woodland color, for controls and selected states.
    static func tint(_ color: Color, pressed: Bool = false) -> Color { color.opacity(pressed ? 0.24 : 0.13) }

    /// A tile in a color: solid with paper-colored ink, or (`filled` false) a soft tint with the color
    /// as ink. At Midnight a solid tile becomes a strong tint, so no block of color lights a dark
    /// room (src/ui/palette.ts `solid`).
    /// `outlined`: a side tile (Start, the running side), which Today outlines at Midnight so the
    /// tint still reads as the main tap. Pee, Poop and Done are plain strong tints there.
    static func tile(_ color: Color, filled: Bool, midnight: Bool, outlined: Bool = false) -> (fill: Color, ink: Color, outline: Color) {
        if !filled { return (tint(color), color, .clear) }
        return midnight ? (tint(color, pressed: true), color, outlined ? color : .clear) : (color, paper, .clear)
    }

    /// Headings: Allo, a touch heavier than body text.
    static func display(_ style: Font.TextStyle, _ weight: Font.Weight = .semibold) -> Font {
        .allo(style, weight)
    }

    /// Big numbers: Allo semibold (as Today's clocks and Android's figures) with tabular digits so
    /// timers don't jitter.
    static func figure(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font {
        .allo(size: size, weight).monospacedDigit()
    }

    /// A color for light, dark and Midnight (src/ui/palette.ts `midnight`), picked from the traits
    /// it's drawn with: the `.midnight(_:)` modifier below sets the Midnight one.
    private static func dynamic(light: UInt32, dark: UInt32, midnight: UInt32) -> Color {
        Color(UIColor {
            $0[MidnightTrait.self] ? UIColor(hex: midnight) : $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light)
        })
    }
}

// MARK: - Midnight

/// Sprig's Midnight, for a dark room: the same rule as the app's (src/ui/midnight.ts), from the
/// settings the app writes to the App Group (src/widgets/ios.ts).
/// Spacing: the app's scale (apps/mobile/src/ui/space.ts, ui skill §4), multiples of 4 named for how closely two
/// things belong together. Every stack spacing and padding here is one of these (or 0); `npm test` checks both
/// that and that the values match the app's.
enum Space {
    /// Pieces of one thing: a glyph and its word, a figure and its line.
    static let part: CGFloat = 4
    /// Things that belong together: tiles side by side, blocks of a small widget.
    static let near: CGFloat = 8
    /// Inside a control: a tile's sides, a widget's padding, either side of the since strip's rule.
    static let inset: CGFloat = 12
    /// Groups apart; the Live Activity's padding.
    static let group: CGFloat = 16
    static let section: CGFloat = 20
    static let screen: CGFloat = 20
    static let apart: CGFloat = 24
    static let end: CGFloat = 32
}

enum Midnight {
    static func isOn(at date: Date = .now) -> Bool {
        let d = SprigSettings.defaults
        let appearance = d.string(forKey: "appearance") ?? "system"
        if appearance == "midnight" { return true }
        let scheduled = (d.object(forKey: "midnightAtNight") as? Int ?? 1) != 0
        guard scheduled, appearance != "light" else { return false }
        let from = d.object(forKey: "midnightFrom") as? Int ?? 22 * 60
        let to = d.object(forKey: "midnightTo") as? Int ?? 6 * 60
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        let m = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
        return from <= to ? m >= from && m < to : m >= from || m < to
    }
}

/// Carries Midnight from SwiftUI's environment into the trait collection Theme's colors resolve with.
struct MidnightTrait: UITraitDefinition {
    static let defaultValue = false
}

struct MidnightKey: EnvironmentKey {
    static let defaultValue = false
}

extension MidnightKey: UITraitBridgedEnvironmentKey {
    static func read(from traitCollection: UITraitCollection) -> Bool { traitCollection[MidnightTrait.self] }
    static func write(to mutableTraits: inout UIMutableTraits, value: Bool) { mutableTraits[MidnightTrait.self] = value }
}

extension EnvironmentValues {
    var midnight: Bool {
        get { self[MidnightKey.self] }
        set { self[MidnightKey.self] = newValue }
    }
}

extension View {
    /// A tile's background (Theme.tile) in `shape`.
    func tileBackground<S: InsettableShape>(_ shape: S, _ look: (fill: Color, ink: Color, outline: Color)) -> some View {
        background { shape.fill(look.fill).overlay(shape.strokeBorder(look.outline, lineWidth: 1.5)) }
    }

    /// Draws this in Midnight's colors (always dark) when `on`.
    @ViewBuilder func midnight(_ on: Bool) -> some View {
        if on { environment(\.midnight, true).environment(\.colorScheme, .dark) } else { self }
    }
}

private extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255,
                  green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

// MARK: - Type

/// Allo (Josh Puckett, SIL OFL 1.1), bundled as one variable font with roundness 50.
/// Sizes track Dynamic Type; large sizes use Allo's Display cut, small ones its Text cut.
enum Allo {
    static func name(_ weight: Font.Weight, size: CGFloat) -> String {
        let cut: String = switch weight {
        case .ultraLight: "ExtraLight"
        case .thin: "Thin"
        case .light: "Light"
        case .medium: "Medium"
        case .semibold: "SemiBold"
        case .bold: "Bold"
        case .heavy: "ExtraBold"
        case .black: "Black"
        default: "Regular"
        }
        return "AlloVariable-" + (size >= 24 ? "Display" : "") + cut
    }

    static func size(_ style: Font.TextStyle) -> CGFloat {
        switch style {
        // A step under Dynamic Type's defaults, as the app's SIZES (theme.tsx); npm test checks they match.
        case .largeTitle: 32
        case .title: 26
        case .title2: 21
        case .title3: 19
        case .headline, .body: 16
        case .callout: 15
        case .subheadline: 14
        case .footnote: 12
        case .caption: 11
        case .caption2: 10
        default: 16
        }
    }

    static func uiFont(_ style: UIFont.TextStyle, size: CGFloat, _ weight: Font.Weight) -> UIFont {
        let font = UIFont(name: name(weight, size: size), size: size) ?? .systemFont(ofSize: size)
        return UIFontMetrics(forTextStyle: style).scaledFont(for: font)
    }
}

extension Font {
    /// Allo at a Dynamic Type style. Headline defaults to semibold, like the system's.
    static func allo(_ style: Font.TextStyle, _ weight: Font.Weight? = nil) -> Font {
        let size = Allo.size(style)
        let weight = weight ?? (style == .headline ? .semibold : .regular)
        return .custom(Allo.name(weight, size: size), size: size, relativeTo: style)
    }

    /// Allo at a fixed point size that still scales with Dynamic Type relative to `style`.
    static func allo(size: CGFloat, _ weight: Font.Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(Allo.name(weight, size: size), size: size, relativeTo: style)
    }
}

// MARK: - Glyphs (SF Symbols, never emoji)

/// One of Sprig's own glyphs, the same drawing as the app's (src/ui/glyphs.ts, written into
/// Assets.xcassets by scripts/glyphs.mts), tinted by the foreground style. Unlike an SF Symbol it
/// doesn't follow the font, so give it a size by how it sits beside its text (the spec in glyphs.ts):
/// 1 × the text in a line of text, 1.35 × leading a row, 1.5 × alone in a button. It grows with
/// Dynamic Type as the text does. At 14 pt and under it draws the small version: a heavier line and
/// no inner detail.
struct Glyph: View {
    let name: String
    private let base: CGFloat
    @ScaledMetric private var scaled: CGFloat
    /// Widgets have fixed frames, so a glyph grows at most half again.
    private var size: CGFloat { min(scaled, base * 1.5) }

    init(_ name: String, size: CGFloat) {
        self.name = name
        base = size
        _scaled = ScaledMetric(wrappedValue: size, relativeTo: .body)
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

/// A diaper's glyph, in its woodland colors: pee, poop, or both in one glyph (the drop in pee's
/// color, the poop in poop's: two template images, glyph.peeAndPoop and its .second layer).
struct DiaperGlyph: View {
    let kind: DiaperKind
    var size: CGFloat = 20
    var body: some View {
        Group {
            if kind.hasPee && kind.hasPoop {
                ZStack {
                    Glyph("peeAndPoop", size: size).foregroundStyle(Theme.pee)
                    Glyph("peeAndPoop.second", size: size).foregroundStyle(Theme.poop)
                }
            } else if kind.hasPee {
                Glyph("pee", size: size).foregroundStyle(Theme.pee)
            } else {
                Glyph("poop", size: size).foregroundStyle(Theme.poop)
            }
        }
        .accessibilityLabel(kind.title)
    }
}

/// A small berry sprig — a curved stem, alternating leaves and a cluster of berries.
/// Drawn with Canvas so it works in the app and in widgets.
struct SprigMark: View {
    var leaf: Color = Theme.moss
    var berry: Color = Theme.berry

    var body: some View {
        Canvas { ctx, size in
            let s = min(size.width, size.height)
            let ox = (size.width - s) / 2, oy = (size.height - s) / 2
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }

            // Stem: from bottom-left, curving up to the berries at top-right.
            var stem = Path()
            stem.move(to: p(0.22, 0.94))
            stem.addCurve(to: p(0.66, 0.24), control1: p(0.30, 0.62), control2: p(0.48, 0.36))
            ctx.stroke(stem, with: .color(leaf), style: StrokeStyle(lineWidth: max(1, s * 0.045), lineCap: .round))

            // Leaves along the stem, alternating sides.
            let leaves: [(CGPoint, Double)] = [
                (p(0.27, 0.74), -2.35), (p(0.37, 0.58), 0.35),
                (p(0.42, 0.50), -2.20), (p(0.53, 0.37), 0.20),
            ]
            for (at, angle) in leaves {
                var leafPath = Path()
                let len = s * 0.25, wid = s * 0.10
                leafPath.move(to: .zero)
                leafPath.addQuadCurve(to: CGPoint(x: len, y: 0), control: CGPoint(x: len * 0.5, y: -wid))
                leafPath.addQuadCurve(to: .zero, control: CGPoint(x: len * 0.5, y: wid))
                let t = CGAffineTransform(translationX: at.x, y: at.y).rotated(by: angle)
                ctx.fill(leafPath.applying(t), with: .color(leaf))
            }

            // Berry cluster.
            let r = s * 0.075
            for c in [p(0.70, 0.17), p(0.82, 0.22), p(0.74, 0.30), p(0.62, 0.13)] {
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)), with: .color(berry))
                // A tiny highlight so the berries read as round.
                let h = r * 0.35
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r * 0.45, y: c.y - r * 0.55, width: h, height: h)),
                         with: .color(.white.opacity(0.45)))
            }
        }
        .accessibilityHidden(true)
    }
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

    /// A feed's time outside the app, running (FeedTimeText) or paused (feedTime): "4m 41s", or without
    /// seconds "4m"; "1h 2m" past the hour. Whole units only, rounded down, like the app's own figures.
    static func feedTimeStyle(seconds withSeconds: Bool) -> Duration.UnitsFormatStyle {
        .units(
            allowed: withSeconds ? [.hours, .minutes, .seconds] : [.hours, .minutes],
            width: .narrow,
            maximumUnitCount: 2,
            fractionalPart: .hide(rounded: .towardZero)
        )
    }

    /// A paused feed's time in the same words as a running one: "4m 41s", or "4m" without seconds.
    static func feedTime(_ seconds: TimeInterval, seconds withSeconds: Bool = true) -> String {
        Duration.seconds(Int(max(0, seconds))).formatted(feedTimeStyle(seconds: withSeconds))
    }

    /// "just now", "25m ago", "1h 20m ago", "1d 6h ago", "2d+ ago". The same as `ago` in src/data/format.ts.
    static func ago(_ date: Date?, now: Date = .now) -> String {
        guard let date else { return "—" }
        let s = now.timeIntervalSince(date)
        if s < 60 { return "just now" }
        let total = Int(s) / 60
        let d = total / 1440, h = total / 60, m = total % 60
        if d >= 2 { return "\(d) days ago" }
        if d == 1 { return h % 24 == 0 ? "1d ago" : "1d \(h % 24)h ago" }
        if h == 0 { return "\(m)m ago" }
        return m == 0 ? "\(h)h ago" : "\(h)h \(m)m ago"
    }

    /// "just now", "25m", "1h 20m", "1d 6h", "2d+": elapsed time without the word "ago", for labelled columns.
    static func since(_ date: Date?, now: Date = .now) -> String {
        if let date, now.timeIntervalSince(date) >= 2 * 86_400 { return "\(Int(now.timeIntervalSince(date)) / 86_400)d" }
        let text = ago(date, now: now)
        return text.hasSuffix(" ago") ? String(text.dropLast(4)) : text
    }

    /// A since figure that reads before "since feed": "0m" for the first minute, not "just now".
    /// The same as `sinceFigure` in src/data/format.ts.
    static func sinceFigure(_ date: Date, now: Date = .now) -> String {
        now.timeIntervalSince(date) < 60 ? "0m" : since(date, now: now)
    }

    /// "2:15 PM" or "14:15" in the phone's locale; the app's Time choice ("12h", "24h") wins over the phone's clock.
    static func time(_ date: Date) -> String {
        let template: String
        switch SprigSettings.defaults.string(forKey: "timeFormat") {
        case "12h": template = "hmm"
        case "24h": template = "HHmm"
        default: return date.formatted(date: .omitted, time: .shortened)
        }
        let f = DateFormatter()
        f.dateFormat = DateFormatter.dateFormat(fromTemplate: template, options: 0, locale: .current)
        return f.string(from: date)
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
