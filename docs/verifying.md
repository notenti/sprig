# Verifying a change

Before a pull request, check the change in the running app the way a parent would meet it, and keep proof: screenshots,
and the app's own state showing the entries were written and synced. `npm run verify -- <command>`
(`apps/mobile/scripts/verify.mts`) does the setup, so an agent can run the whole loop by itself.

It never touches anyone else's setup. Each checkout gets its own simulator ("Sprig Verify <folder>"), Metro on
:8091, a local Worker on :8797 (its storage is this checkout's `apps/server/.cloudflare/`), and a debug build kept in `apps/mobile/.verify/`. Your Metro on
:8081, your booted simulator, the deployed Worker and the family's phones are left alone.

## The loop

```bash
npm run verify -- up             # Worker + Metro + simulator + debug build; opens the app
npm run verify -- reset          # a fresh install: empty log, signed out, the Welcome, no local household
# … set up what the change needs, look, act …
npm run verify -- shot today     # prints the PNG's path: open it and look
npm run verify -- state tables   # what the app holds, as JSON
npm run verify -- down           # stops it all and shuts the simulator down
```

`up` builds the app only when the simulator doesn't have it. After a native change (`app.json`, `plugins/`,
`modules/`, `targets/`, a new native package) run `npm run verify -- build`. JavaScript changes reach the app
through Metro: `npm run verify -- open /` reloads the screen.

## Getting the app into a state

| To                                     | Run                                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start from a fresh install             | `reset`                                                                                                                                                |
| Five weeks of made-up history          | `demo`                                                                                                                                                 |
| A screen                               | `open /log`, `open /settings`, `open /trends` (any route in `src/app/`)                                                                                |
| A link from a widget or a notification | `open "sprig://…"`                                                                                                                                     |
| "While you were away"                  | `open sprig://away` (`sprig://away?clear=1` undoes it)                                                                                                 |
| Dark mode                              | `appearance dark` (and back with `appearance light`)                                                                                                   |
| Another time zone                      | `zone America/Los_Angeles` relaunches the app on that clock (`zone off` goes back); `partner parent-b diaper pee Europe/London` logs from another zone |
| Signed in, sharing                     | `signin`, then `share`                                                                                                                                 |
| A second parent                        | `partner parent-b join`, then `partner parent-b diaper poop` (it syncs to the app) and `partner parent-b show` (what the app synced up)                |

`signin` signs in with a session the local Worker accepts (`session <user>` prints one), so no Google or Apple account is
needed. Users are made up: `parent-a` is the app, any other name is another phone.

## Acting like a user

Deep links and `sprig://dev` set the scene; the change itself should be exercised by tapping, as a parent would. In
the Claude desktop app, drive the simulator with the iOS Simulator tool (`device: "Sprig Verify <folder>"`, as
`status` prints it): tap, type, swipe, screenshot. A tap can take a second to show, so look again before tapping a second time, and close React Native's
warnings toast first if it covers what you need. Then confirm with `state` that the tap wrote what it should
(`state tables` holds the log rows, `state sharing` the account and sync status).

## What counts as proof

- Screenshots of the change in light and dark, at the moment it matters (the sheet open, the row added).
- `state` output showing the entry as stored: right kind, cells, units in metric.
- For sharing: the entry in `partner <user> show` after the app logged it, and the partner's entry in the app's
  `state` and on screen.
- Warnings and errors: `logs metro` (React Native's `onAnimatedValueUpdate` warnings were there before this
  tooling and are harmless).
- For motion: `record start <name>`, act, then `record stop [ms] [from s] [to s]` cuts the recording into a contact
  sheet in `.verify/motion/`, one frame every `ms`, each labelled with its time (`docs/motion.md`). The motion lab is
  `open /motion`.
- The checks: `npm run typecheck`, `npm test`, `npm run check` at the repo root.

Android isn't covered yet: the same `sprig://dev` links work there (`adb shell am start -a android.intent.action.VIEW
-d "sprig://dev?do=state"`, then `adb exec-out run-as com.notenti.sprig cat files/verify-state.json`), but the script
only drives the iOS Simulator.

## `sprig://dev`

Debug builds only (`src/app/dev.tsx`). Every action writes `Documents/verify-state.json` in the app's container:
the log's tables and values, the settings, the sharing state, and `error` if the action failed.

| Link                                     | Does                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------- |
| `sprig://dev?do=state`                   | Only writes the state file                                           |
| `sprig://dev?do=reset`                   | Signs out, empties the log, shows the Welcome                        |
| `sprig://dev?do=signin&server=…&token=…` | Signs in with a session, past the Welcome                            |
| `sprig://dev?do=share`                   | Starts a household                                                   |
| `sprig://dev?do=signout`                 | Signs out                                                            |
| `sprig://dev?do=crash`                   | Throws while drawing, to show the crash screen (Try again goes back) |

Add `&to=/route` to land somewhere other than Today, and `&nonce=…` to tell this answer from an earlier one.
