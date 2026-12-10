# Spike: iOS widgets in TypeScript with expo-widgets

**No-go as the main path. Keep the SwiftUI widgets.** expo-widgets (SDK 58) drew "Since Last" in TypeScript almost exactly like the Swift copy, and its Log pee button worked with the app killed. But a widget button can only change the widget's own props, a Live Activity button drops the tap that wakes the app, and there are no Control Center controls. Throwaway code: `mobile/widgets/`, `src/expoWidgets.ts`, `plugins/withExpoWidgetsFont.js`, `app.config.js`.

![light](img/ios-expo-widgets-light.png) ![dark](img/ios-expo-widgets-dark.png) ![Live Activity](img/ios-expo-widgets-live-activity.png)

In each widget pair, the left one is expo-widgets and the right one is the Swift widget from [ios.md](ios.md). One Feed now tap filled both.

## What worked
- The layout is JSX from `@expo/ui/swift-ui`. Woodland hex colors switch on `env.colorScheme`, and Allo comes in through `font({ family })`, with `minimumScaleFactor` and `containerBackground`. Light and dark match the Swift widget except for the time wording.
- Feed now in App.tsx updates both widgets: `SinceLast.updateSnapshot` for TS, `ExtensionStorage` for Swift.
- Log pee with the app killed (absent from `launchctl list`) took the count from 0 to 1 and stored the tap's time in the widget's props in the App Group. On next open the app logged "imported 1 pee from widget props".
- The Live Activity has a nursing timer (`timerInterval`) and Switch and Done buttons. With the app suspended, Switch flipped sides, and Done ended the activity and logged a feed, which redrew the widget.

## What fought back
- **Widget buttons can't write data.** `onPress` runs in JavaScriptCore inside the extension and can only return new props: no storage, no network, no app. I used the props as an outbox (`pendingPee`) that the app drains on foreground. That isn't atomic: a tap between the app's `getTimeline` and `updateSnapshot` is lost. `addUserInteractionListener` never fired for widget taps, even with the app suspended.
- **Live Activity buttons lose the first tap.** They only emit `{ source, target }` to JS. With the app killed, Switch launched it ("launched, AppState background"), but the event came before the listener and the side stayed put. The next tap worked.
- **No controls.** expo-widgets has no `ControlWidget`. `expo-app-intents` is alpha, declares intents in Swift, and lists "run without opening the app" as coming.
- @bacons/apple-targets 5 crashes on a prebuild that finds a widget target it didn't make, or its own on `--no-clean`. With both plugins it takes two passes (see `app.config.js`).
- There's no font option. Allo needs a config plugin that copies the file into the extension and adds it to `UIAppFonts`.
- A `null` prop crashes the app ("Exception in HostFunction") because props are stored in UserDefaults. Leave the key out instead.
- One timeline entry only: a tap merges into the current entry, so per-minute entries would undo it. That leaves SwiftUI's relative style, "Fed 1 min, 7 sec ago", where Sprig says "Fed just now" or "Fed 20m ago".
- The extension is 21 MB (React and Expo core), against 4.1 MB for the Swift one.

## Side by side
| | expo-widgets (TS) | SwiftUI via apple-targets |
|---|---|---|
| Look | Near match; time wording differs | Exact: the shipping views |
| Widget buttons | Props outbox, imported later, racy | AppIntent in the extension can write the shared store (not built yet) |
| Live Activity | Draws well; buttons need JS running; first cold tap lost | Same view code as today; intent runs native code |
| Controls | None | `ControlWidget`, as today |
| Swift that remains | Font plugin, plus Swift for controls and any intent that writes data | 1,487 copied lines, plus the intents |

## Recommendation
Keep the hand-written SwiftUI widgets on apple-targets. Write their intents in Swift so they record straight into the shared store in the App Group, which works with the app killed and never waits for JS. TS widgets would replace 1,487 lines with about 356, but Sprig's buttons, Live Activity and controls would still need Swift. Look again when `onPress` can write storage and expo-widgets gains controls.

Unverified: a device build, Debug with Metro, the Lock Screen sizes (supported, not placed), and Android.

The prototype code (mobile/widgets/, mobile/src/expoWidgets.ts, app.config.js) is on branch `spike/ios-expo-widgets`, kept out of this branch because the verdict is no-go.
