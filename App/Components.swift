import SwiftUI

/// Flat button: a hairline outline, or solid ink when prominent. No glass, no shadow.
struct LineButtonStyle: ButtonStyle {
    var prominent = false
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.medium))
            .foregroundStyle(prominent ? Theme.paper : Theme.ink)
            .padding(.vertical, 12)
            .padding(.horizontal, 14)
            .background {
                let shape = RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                if prominent {
                    shape.fill(Theme.ink)
                } else {
                    shape.fill(configuration.isPressed ? Theme.hairline : Theme.wash)
                }
            }
            .opacity(configuration.isPressed && prominent ? 0.8 : (isEnabled ? 1 : 0.4))
            .contentShape(.rect)
    }
}

extension ButtonStyle where Self == LineButtonStyle {
    static var line: LineButtonStyle { LineButtonStyle() }
    static var lineProminent: LineButtonStyle { LineButtonStyle(prominent: true) }
}

/// A section's title with optional trailing detail. Sentence case, no eyebrow caps.
struct SectionHeader<Trailing: View>: View {
    let title: String
    let trailing: Trailing

    init(_ title: String, @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.trailing = trailing()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(Theme.display(.title3))
            Spacer()
            trailing
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
    }
}

extension SectionHeader where Trailing == EmptyView {
    init(_ title: String) { self.init(title) { EmptyView() } }
}
