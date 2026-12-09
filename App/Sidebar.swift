import SwiftUI

/// The app's places, listed in the sidebar.
enum Destination: String, CaseIterable, Identifiable {
    case today, history, insights, growth, rhythm, settings

    var id: Self { self }

    /// The main places, listed at the top of the sidebar. Settings sits at the bottom.
    static let places: [Destination] = [.today, .history, .insights, .growth, .rhythm]

    var title: String {
        switch self {
        case .today: "Today"
        case .history: "History"
        case .insights: "Insights"
        case .growth: "Growth"
        case .rhythm: "Rhythm"
        case .settings: "Settings"
        }
    }

    var glyph: String {
        switch self {
        case .today: "sun.horizon"
        case .history: "list.bullet"
        case .insights: "chart.bar.xaxis"
        case .growth: "ruler"
        case .rhythm: "clock"
        case .settings: "gearshape"
        }
    }
}

extension EnvironmentValues {
    /// Opens the sidebar. Screens put a button for it in their toolbar with `SidebarButton()`.
    @Entry var openSidebar: @MainActor @Sendable () -> Void = {}
}

/// Leading toolbar button that opens the sidebar.
struct SidebarButton: ToolbarContent {
    @Environment(\.openSidebar) private var openSidebar

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("Menu", systemImage: "sidebar.left") { openSidebar() }
        }
    }
}

/// Holds the current screen and a sidebar that slides in from the left and pushes the screen over.
struct SidebarContainer: View {
    @SceneStorage("destination") private var destination: Destination = .today
    @State private var isOpen = false
    @State private var drag: CGFloat = 0

    private let width: CGFloat = 280

    var body: some View {
        let offset = min(max((isOpen ? width : 0) + drag, 0), width)
        let progress = offset / width

        ZStack(alignment: .leading) {
            SidebarPanel(selection: destination) { picked in
                destination = picked
                setOpen(false)
            }
            .frame(width: width)
            .offset(x: (offset - width) * 0.3)
            .opacity(0.4 + 0.6 * progress)
            .accessibilityHidden(!isOpen)

            screen
                .environment(\.openSidebar) { setOpen(true) }
                .accessibilityHidden(isOpen)
                .overlay {
                    // While open: dim the screen; tap or swipe left to close.
                    Theme.ink.opacity(0.08 * progress)
                        .ignoresSafeArea()
                        .contentShape(.rect)
                        .allowsHitTesting(isOpen)
                        .onTapGesture { setOpen(false) }
                }
                .overlay(alignment: .leading) {
                    if progress > 0 {
                        Rectangle().fill(Theme.hairline).frame(width: 1).ignoresSafeArea()
                    }
                }
                .offset(x: offset)
        }
        .background(Theme.sidebar.ignoresSafeArea())
        .simultaneousGesture(swipe)
        .onChange(of: AppRouter.shared.pendingOtherSide) { _, side in
            // A widget's off-turn side button: show Today, which asks first.
            guard side != nil else { return }
            destination = .today
            setOpen(false)
        }
        .onChange(of: AppRouter.shared.pendingDiaper) { _, kind in
            // A widget asked for the diaper sheet: show Today, which opens it.
            guard kind != nil else { return }
            destination = .today
            setOpen(false)
        }
    }

    @ViewBuilder
    private var screen: some View {
        switch destination {
        case .today: TodayView()
        case .history: HistoryView()
        case .insights: InsightsView()
        case .growth: GrowthView()
        case .rhythm: RhythmView()
        case .settings: SettingsView()
        }
    }

    /// Horizontal swipes: from the leading edge to open, anywhere to close. Drags that start
    /// elsewhere while closed (chart scrubbing, scrolling) are ignored.
    private var swipe: some Gesture {
        DragGesture(minimumDistance: 10, coordinateSpace: .global)
            .onChanged { value in
                guard isTracking(value) else { return }
                drag = isOpen ? min(0, value.translation.width) : max(0, value.translation.width)
            }
            .onEnded { value in
                guard isTracking(value) else { return finish(open: isOpen) }
                let projected = value.predictedEndTranslation.width
                finish(open: isOpen ? projected > -width / 2 : projected > width / 2)
            }
    }

    private func isTracking(_ value: DragGesture.Value) -> Bool {
        let horizontal = abs(value.translation.width) > abs(value.translation.height)
        return horizontal && (isOpen || value.startLocation.x < 24)
    }

    private func finish(open: Bool) {
        withAnimation(.snappy) {
            isOpen = open
            drag = 0
        }
    }

    private func setOpen(_ open: Bool) {
        withAnimation(.snappy) { isOpen = open }
    }
}

/// The sidebar itself: the app's name, its three places, and Settings at the bottom.
private struct SidebarPanel: View {
    let selection: Destination
    let select: (Destination) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                SprigMark().frame(width: 28, height: 28)
                Text("Sprig").font(.allo(.title2, .semibold))
            }
            .padding(.horizontal, 12)
            .padding(.top, 12)
            .padding(.bottom, 28)

            VStack(spacing: 2) {
                ForEach(Destination.places) { place in
                    row(place)
                }
            }

            Spacer()

            row(.settings).padding(.bottom, 8)
        }
        .padding(.horizontal, 12)
        .frame(maxHeight: .infinity, alignment: .top)
    }

    private func row(_ place: Destination) -> some View {
        let selected = place == selection
        return Button {
            select(place)
        } label: {
            HStack(spacing: 12) {
                Image(systemName: place.glyph)
                    .frame(width: 22)
                    .foregroundStyle(selected ? Theme.moss : .secondary)
                Text(place.title)
                    .foregroundStyle(selected ? Theme.moss : Theme.ink)
                Spacer()
            }
            .font(.allo(.body, selected ? .semibold : .medium))
            .padding(.horizontal, 12)
            .padding(.vertical, 11)
            .background {
                if selected {
                    RoundedRectangle(cornerRadius: Theme.corner, style: .continuous)
                        .fill(Theme.tint(Theme.moss))
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
