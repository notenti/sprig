import SwiftUI

/// Flat button: a soft fill (neutral or tinted), or solid moss when prominent. No glass, no shadow.
struct LineButtonStyle: ButtonStyle {
    var prominent = false
    /// Colors for a soft tinted fill; two colors blend left to right.
    var tints: [Color] = []
    /// Solid fill used when prominent; moss by default.
    var fill: Color = Theme.moss
    /// Less height, for buttons that sit in a header row.
    var compact = false
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.allo(.subheadline, .medium))
            .foregroundStyle(prominent ? Theme.paper : Theme.ink)
            .padding(.vertical, compact ? 8 : 12)
            .padding(.horizontal, compact ? 12 : 14)
            .background {
                let shape = RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                if prominent {
                    shape.fill(fill)
                } else if tints.isEmpty {
                    shape.fill(configuration.isPressed ? Theme.hairline : Theme.wash)
                } else {
                    shape.fill(LinearGradient(colors: tints.map { Theme.tint($0, pressed: configuration.isPressed) },
                                              startPoint: .leading, endPoint: .trailing))
                }
            }
            .opacity(configuration.isPressed && prominent ? 0.8 : (isEnabled ? 1 : 0.4))
            .contentShape(.rect)
    }
}

extension ButtonStyle where Self == LineButtonStyle {
    static var line: LineButtonStyle { LineButtonStyle() }
    static var lineProminent: LineButtonStyle { LineButtonStyle(prominent: true) }
    static func tinted(_ colors: Color...) -> LineButtonStyle { LineButtonStyle(tints: colors) }
    static func solid(_ color: Color) -> LineButtonStyle { LineButtonStyle(prominent: true, fill: color) }
}

/// A section's title with optional trailing detail. Sentence case, no eyebrow caps.
struct SectionHeader<Trailing: View>: View {
    let title: String
    var glyph: String? = nil
    var tint: Color = Theme.moss
    /// The glyph gives a little hop whenever this changes, such as the time of the latest entry.
    var bounce: Date? = nil
    let trailing: Trailing

    init(_ title: String, glyph: String? = nil, tint: Color = Theme.moss, bounce: Date? = nil,
         @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.glyph = glyph
        self.tint = tint
        self.bounce = bounce
        self.trailing = trailing()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            if let glyph {
                Image(systemName: glyph)
                    .font(.allo(.subheadline, .semibold))
                    .foregroundStyle(tint)
                    .symbolEffect(.bounce.up, options: .speed(1.4), value: bounce)
            }
            Text(title).font(Theme.display(.title3))
            Spacer()
            trailing
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
        }
    }
}

extension SectionHeader where Trailing == EmptyView {
    init(_ title: String, glyph: String? = nil, tint: Color = Theme.moss, bounce: Date? = nil) {
        self.init(title, glyph: glyph, tint: tint, bounce: bounce) { EmptyView() }
    }
}

