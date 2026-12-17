// Everything an agent needs to check a change in the running app, the way a parent would see it, without touching
// anyone else's simulator, Metro or data. Run from the repository root: `npm run verify -- <command>`.
// docs/verifying.md explains the loop; this is the reference.
//
//   up                      start Metro and a local Worker, boot this checkout's own simulator, install the debug
//                           build (building it if there isn't one), and open the app
//   down                    stop all of that
//   status                  what's running
//   build                   prebuild if needed, pod install, build the debug app, install it on the simulator
//   open <url|route>        open a link in the app: sprig://log, /settings, https://…
//   shot [name]             screenshot to apps/mobile/.verify/shots/<name>.png and print the path
//   record start [name]     start recording the simulator's screen (motion: docs/motion.md)
//   record stop [ms] [from s] [to s]   stop, and cut the video into a contact sheet, a frame every `ms` (33), from
//                           `from` to `to` seconds in; prints the sheet's and the video's paths
//   appearance light|dark   the simulator's appearance
//   state [jq-ish path]     what the app holds (log tables, settings, sharing), as JSON
//   reset                   sign out, empty the log, default settings, back to the Welcome; deletes the local household too
//   demo                    reset, then load the made-up five weeks (sprig://demo)
//   signin [user]           sign the app in to the local Worker as google:<user> (default: parent-a)
//   share                   start a household for the signed-in app
//   partner <user> join     a second parent (google:<user>) joins the app's household
//   partner <user> show     that parent's copy of the household's log, after syncing
//   partner <user> diaper [pee|poop|both] [zone]   that parent logs a diaper now (in that IANA time zone, if
//                           given); it syncs to the app
//   zone <IANA zone|off>    relaunch the app as if the phone were in that time zone (TZ); off: the Mac's own
//   session [user]          print a session token for the local Worker
//   logs [metro|worker|build]  the last lines of a service's log
//
// Ports and the simulator are this checkout's own: Metro 8091, Worker 8797, a simulator named "Sprig Verify <dir>".
// Override with SPRIG_METRO_PORT, SPRIG_WORKER_PORT and SPRIG_SIM. State, logs, screenshots and the build live in
// apps/mobile/.verify/ (git-ignored).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTRIES, entryToRow, type Entry, type EntryId, type MeResponse } from '@sprig/shared';
import { createMergeableStore } from 'tinybase';
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client';
import WebSocket from 'ws';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(MOBILE, '..', '..');
const SERVER_DIR = join(ROOT, 'apps', 'server');
const DIR = join(MOBILE, '.verify');
const STATE_FILE = join(DIR, 'state.json');
const BUNDLE_ID = 'dev.local.sprig.expo';
const METRO_PORT = Number(process.env.SPRIG_METRO_PORT ?? 8091);
const WORKER_PORT = Number(process.env.SPRIG_WORKER_PORT ?? 8797);
const SIM_NAME = process.env.SPRIG_SIM ?? `Sprig Verify ${basename(ROOT)}`;
const WORKER = `http://localhost:${WORKER_PORT}`;

mkdirSync(join(DIR, 'logs'), { recursive: true });
mkdirSync(join(DIR, 'shots'), { recursive: true });

type State = {
  metroPid?: number;
  workerPid?: number;
  udid?: string;
  secret?: string;
  appUser?: string;
  recording?: { pid: number; name: string };
};
const load = (): State => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {});
const save = (s: State) => writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (...m: unknown[]) => console.error('›', ...m);
const die = (m: string): never => {
  console.error(`✗ ${m}`);
  process.exit(1);
};
const sh = (cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
const alive = (pid?: number) => {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function waitFor(what: string, check: () => Promise<boolean> | boolean, seconds = 120) {
  for (let i = 0; i < seconds * 2; i++) {
    if (
      await Promise.resolve()
        .then(check)
        .catch(() => false)
    )
      return;
    await sleep(500);
  }
  die(`${what} did not come up in ${seconds}s (npm run verify -- logs)`);
}
const answers = (url: string) =>
  fetch(url).then(
    (r) => r.status > 0,
    () => false,
  );

// ---- The simulator ----

function simctl(...args: string[]) {
  return sh('xcrun', ['simctl', ...args]);
}

/** This checkout's simulator: made on first use from the newest iOS and an iPhone 17 (or the newest iPhone). */
function simulator(): string {
  const { devices } = JSON.parse(simctl('list', 'devices', '-j')) as {
    devices: Record<string, { name: string; udid: string; isAvailable: boolean }[]>;
  };
  const found = Object.values(devices)
    .flat()
    .find((d) => d.name === SIM_NAME && d.isAvailable);
  if (found) return found.udid;
  const { runtimes } = JSON.parse(simctl('list', 'runtimes', '-j')) as {
    runtimes: { identifier: string; platform: string; isAvailable: boolean }[];
  };
  const runtime =
    runtimes.filter((r) => r.platform === 'iOS' && r.isAvailable).at(-1) ??
    die('No iOS simulator runtime installed (Xcode › Settings › Components)');
  const { devicetypes } = JSON.parse(simctl('list', 'devicetypes', '-j')) as {
    devicetypes: { identifier: string; name: string }[];
  };
  const type =
    devicetypes.find((t) => t.name === 'iPhone 17') ?? devicetypes.filter((t) => t.name.startsWith('iPhone')).at(-1)!;
  say(`Creating simulator "${SIM_NAME}" (${type.name}, ${runtime.identifier.split('.').at(-1)})`);
  return simctl('create', SIM_NAME, type.identifier, runtime.identifier);
}

function bootSimulator(): string {
  const udid = simulator();
  const state = load();
  save({ ...state, udid });
  const info = simctl('list', 'devices', udid);
  if (!info.includes('(Booted)')) {
    say(`Booting ${SIM_NAME}`);
    simctl('boot', udid);
  }
  simctl('bootstatus', udid, '-b');
  // simctl's links to sprig:// otherwise wait on an "Open in Sprig?" alert. Only on this checkout's own simulator,
  // once; it takes effect after a reboot.
  const approval = ['com.apple.launchservices.schemeapproval', 'com.apple.CoreSimulator.CoreSimulatorBridge-->sprig'];
  try {
    simctl('spawn', udid, 'defaults', 'read', ...approval);
  } catch {
    simctl('spawn', udid, 'defaults', 'write', ...approval, '-string', BUNDLE_ID);
    simctl('shutdown', udid);
    simctl('boot', udid);
    simctl('bootstatus', udid, '-b');
  }
  return udid;
}

const udid = () => load().udid ?? bootSimulator();
const installed = (id: string) => {
  try {
    simctl('get_app_container', id, BUNDLE_ID);
    return true;
  } catch {
    return false;
  }
};

// ---- Building ----

function build() {
  const id = bootSimulator();
  const ios = join(MOBILE, 'ios');
  const utf8 = { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' };
  if (!existsSync(join(ios, 'Podfile'))) {
    say('Prebuilding ios/');
    run('npx', ['expo', 'prebuild', '--platform', 'ios', '--no-install'], MOBILE);
  }
  if (!existsSync(join(ios, 'Pods'))) {
    say('pod install');
    run('pod', ['install'], ios, utf8);
  }
  const workspace = readdir(ios).find((f) => f.endsWith('.xcworkspace')) ?? die('No .xcworkspace in apps/mobile/ios');
  const scheme = workspace.replace('.xcworkspace', '');
  const log = join(DIR, 'logs', 'build.log');
  say(`Building ${scheme} (Debug, simulator). Log: ${log}`);
  // Signed ad hoc so the simulator grants the App Group (CLAUDE.md); Metro's port baked in; products out of ios/.
  const result = spawnSync(
    'xcodebuild',
    [
      '-workspace',
      join(ios, workspace),
      '-scheme',
      scheme,
      '-configuration',
      'Debug',
      '-destination',
      `id=${id}`,
      '-derivedDataPath',
      join(DIR, 'build'),
      'CODE_SIGN_IDENTITY=-',
      'CODE_SIGN_STYLE=Manual',
      `RCT_METRO_PORT=${METRO_PORT}`,
      'build',
    ],
    { cwd: ios, env: utf8, stdio: ['ignore', openSync(log, 'w'), openSync(log, 'a')] },
  );
  if (result.status !== 0) {
    const tail = readFileSync(log, 'utf8')
      .split('\n')
      .filter((l) => /error:|BUILD FAILED/.test(l))
      .slice(-15)
      .join('\n');
    die(`Build failed:\n${tail}`);
  }
  const app = join(DIR, 'build', 'Build', 'Products', 'Debug-iphonesimulator', `${scheme}.app`);
  say('Installing');
  simctl('install', id, app);
}

function readdir(dir: string) {
  return sh('ls', ['-1', dir]).split('\n');
}

function run(cmd: string, args: string[], cwd: string, env = process.env) {
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit' });
  if (r.status !== 0) die(`${cmd} ${args.join(' ')} failed`);
}

// ---- Services ----

function startDetached(
  cmd: string,
  args: string[],
  cwd: string,
  logName: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const out = openSync(join(DIR, 'logs', `${logName}.log`), 'w');
  const p = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', out, out] });
  p.unref();
  return p.pid!;
}

/** The Worker's secrets for local runs: a session secret made once for this checkout; every provider and push off. */
function workerEnv(secret: string): NodeJS.ProcessEnv {
  const off = [
    'APPLE_CLIENT_IDS',
    'APNS_KEY',
    'APNS_KEY_ID',
    'APNS_TEAM_ID',
    'APNS_TOPIC',
    'FCM_SERVICE_ACCOUNT',
    'APPLE_SIGNIN_KEY',
    'APPLE_SIGNIN_KEY_ID',
    'APPLE_TEAM_ID',
  ];
  return {
    ...process.env,
    SESSION_SECRET: secret,
    GOOGLE_CLIENT_IDS: 'local.invalid',
    ...Object.fromEntries(off.map((k) => [k, ''])),
  };
}

async function up() {
  let state = load();
  state.secret ??= randomBytes(32).toString('base64url');
  save(state);

  if (!(await answers(WORKER + '/me'))) {
    say(`Starting the Worker on :${WORKER_PORT}`);
    const pid = startDetached(
      'npx',
      ['cf', 'dev', '--port', String(WORKER_PORT)],
      SERVER_DIR,
      'worker',
      workerEnv(state.secret),
    );
    save((state = { ...load(), workerPid: pid }));
  }
  if (!(await answers(`http://localhost:${METRO_PORT}/status`))) {
    say(`Starting Metro on :${METRO_PORT}`);
    const pid = startDetached('npx', ['expo', 'start', '--port', String(METRO_PORT)], MOBILE, 'metro');
    save((state = { ...load(), metroPid: pid }));
  }
  const id = bootSimulator();
  if (!installed(id)) build();
  await waitFor('The Worker', () => answers(WORKER + '/me'));
  await waitFor('Metro', () =>
    fetch(`http://localhost:${METRO_PORT}/status`)
      .then((r) => r.text())
      .then((t) => t.includes('running')),
  );
  say('Opening the app (the first bundle takes a while)');
  try {
    simctl('terminate', id, BUNDLE_ID);
  } catch {}
  simctl('launch', id, BUNDLE_ID);
  await waitForApp();
  await status();
}

/** Waits until the JavaScript is running: the app answers sprig://dev. */
async function waitForApp(seconds = 180) {
  const nonce = randomUUID();
  let opened = 0;
  await waitFor(
    'The app',
    () => {
      // Ask again every 10s: a link sent before the bundle loads can be lost.
      if (opened++ % 20 === 0) openUrl(`sprig://dev?do=state&nonce=${nonce}`);
      return readState()?.nonce === nonce;
    },
    seconds,
  );
}

function down() {
  const state = load();
  for (const [name, pid] of [
    ['Metro', state.metroPid],
    ['Worker', state.workerPid],
  ] as const) {
    if (alive(pid)) {
      say(`Stopping ${name}`);
      try {
        process.kill(-pid!, 'SIGTERM');
      } catch {
        process.kill(pid!, 'SIGTERM');
      }
    }
  }
  if (state.udid) {
    say(`Shutting down ${SIM_NAME}`);
    try {
      simctl('shutdown', state.udid);
    } catch {}
  }
  // Keeps appUser: the local Worker keeps its household, and `reset` needs the user to delete it.
  save({ secret: state.secret, appUser: state.appUser });
}

async function status() {
  const s = load();
  const report = {
    simulator: s.udid
      ? `${SIM_NAME} (${s.udid})${s.udid && simctl('list', 'devices', s.udid).includes('(Booted)') ? ', booted' : ', off'}`
      : 'none yet',
    appInstalled: s.udid ? installed(s.udid) : false,
    metro: (await answers(`http://localhost:${METRO_PORT}/status`)) ? `http://localhost:${METRO_PORT}` : 'off',
    worker: (await answers(WORKER + '/me')) ? WORKER : 'off',
    lastSignedInAs: s.appUser ?? null,
  };
  console.log(JSON.stringify(report, null, 2));
}

// ---- Driving the app ----

function openUrl(url: string) {
  const full = url.startsWith('/') ? `sprig://${url.slice(1)}` : url;
  simctl('openurl', udid(), full);
}

function readState(): Record<string, any> | null {
  try {
    const data = simctl('get_app_container', udid(), BUNDLE_ID, 'data');
    return JSON.parse(readFileSync(join(data, 'Documents', 'verify-state.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** Runs a sprig://dev action, waits for the app to report back, and returns what it holds. */
async function dev(action: string, params: Record<string, string> = {}) {
  const nonce = randomUUID();
  const query = new URLSearchParams({ do: action, nonce, ...params });
  openUrl(`sprig://dev?${query}`);
  await waitFor(`sprig://dev?do=${action}`, () => readState()?.nonce === nonce, 30);
  const state = readState()!;
  if (state.error) die(`${action}: ${state.error}`);
  return state;
}

function pick(value: any, path?: string) {
  if (!path) return value;
  return path
    .split('.')
    .filter(Boolean)
    .reduce((v, k) => v?.[k], value);
}

async function shot(name = new Date().toISOString().replace(/[:.]/g, '-')) {
  const file = join(DIR, 'shots', `${name}.png`);
  simctl('io', udid(), 'screenshot', file);
  console.log(file);
}

/** Recording the screen, to look at motion a frame at a time (scripts/frames.swift draws the contact sheet). */
async function record(what: string, args: string[]) {
  mkdirSync(join(DIR, 'motion'), { recursive: true });
  if (what === 'start') {
    const name = args[0] ?? new Date().toISOString().replace(/[:.]/g, '-');
    const video = join(DIR, 'motion', `${name}.mp4`);
    const child = spawn('xcrun', ['simctl', 'io', udid(), 'recordVideo', '--codec=h264', '--force', video], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    save({ ...load(), recording: { pid: child.pid!, name } });
    // recordVideo needs a moment before its first frame.
    await new Promise((r) => setTimeout(r, 1200));
    say(`Recording ${video}: act, then \`record stop\``);
    return;
  }
  const rec = load().recording ?? die('Nothing is recording: `record start` first');
  process.kill(rec.pid, 'SIGINT');
  save({ ...load(), recording: undefined });
  const video = join(DIR, 'motion', `${rec.name}.mp4`);
  await waitFor('the video to be written', () => spawnSync('lsof', [video]).status !== 0 && existsSync(video), 20);
  const sheet = join(DIR, 'motion', `${rec.name}.png`);
  run(
    'swift',
    [join(ROOT, 'apps/mobile/scripts/frames.swift'), video, sheet, args[0] ?? '33', args[1] ?? '0', args[2] ?? '9999'],
    ROOT,
  );
  console.log(sheet);
  console.log(video);
}

// ---- The Worker, as other phones ----

const b64 = (v: object | Buffer) => Buffer.from(v instanceof Buffer ? v : JSON.stringify(v)).toString('base64url');

/** A session the local Worker accepts, as src/auth.ts issues them. */
function session(user: string) {
  const secret = load().secret ?? die('No local Worker yet: run `npm run verify -- up` first');
  const sub = user.includes(':') ? user : `google:${user}`;
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'HS256' });
  const body = b64({ iss: 'sprig', aud: 'sprig-session', sub, iat: now, exp: now + 30 * 86400 });
  const sig = createHmac('sha256', Buffer.from(secret)).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

async function api<T>(user: string, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(WORKER + path, {
    method,
    headers: { Authorization: `Bearer ${session(user)}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) die(`${method} ${path} as ${user}: ${r.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

/** That user's copy of the household's store, synced; `change` runs on it before it syncs back. */
async function partner(user: string, change?: (store: ReturnType<typeof createMergeableStore>) => void) {
  const me = await api<MeResponse>(user, 'GET', '/me');
  if (!me.household) die(`${user} isn't in a household: npm run verify -- partner ${user} join`);
  const store = createMergeableStore();
  const ws = new WebSocket(`${WORKER.replace(/^http/, 'ws')}/household/sync?household=${me.household}`, {
    headers: { Authorization: `Bearer ${session(user)}` },
  });
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  const sync = await createWsSynchronizer(store, ws as never, 1);
  await sync.startSync();
  await sleep(1500);
  if (change) {
    change(store);
    await sleep(1500);
  }
  await sync.destroy();
  return store;
}

async function partnerCommand(user: string, what: string, arg?: string, zone?: string) {
  const appUser = load().appUser ?? die('Sign the app in first: npm run verify -- signin');
  if (what === 'join') {
    const { code } = await api<{ code: string }>(appUser, 'POST', '/household/invite');
    await api(user, 'POST', '/household/join', { code });
    say(`google:${user} joined ${appUser}'s household`);
    return;
  }
  if (what === 'show') {
    const store = await partner(user);
    console.log(JSON.stringify({ values: store.getValues(), tables: store.getTables() }, null, 2));
    return;
  }
  if (what === 'diaper') {
    const type = arg ?? 'pee';
    const id = randomUUID().toLowerCase() as EntryId;
    await partner(user, (store) => {
      const table = store.getTableIds().find((t) => t.startsWith(ENTRIES)) ?? ENTRIES;
      const pee = type !== 'poop';
      const poop = type !== 'pee';
      const entry = {
        id,
        kind: 'diaper',
        at: Date.now(),
        deleted: false,
        note: '',
        pee,
        poop,
      } as Entry;
      store.setRow(table, id, { ...entryToRow(entry), loggedBy: `google:${user}`, ...(zone ? { zone } : {}) });
    });
    console.log(id);
    return;
  }
  die(`partner ${user} ${what}: expected join, show or diaper`);
}

/** Deletes the app user's household on the local Worker, so a reset starts sharing from nothing too. */
async function wipeHousehold() {
  const user = load().appUser;
  if (!user || !(await answers(WORKER + '/me'))) return;
  await fetch(WORKER + '/household', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session(user)}` },
  }).catch(() => undefined);
}

// ---- Main ----

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'up':
    await up();
    break;
  case 'down':
    down();
    break;
  case 'status':
    await status();
    break;
  case 'build':
    build();
    break;
  case 'open':
    openUrl(args[0] ?? die('open what? A sprig:// link or a route such as /log'));
    break;
  case 'shot':
    await shot(args[0]);
    break;
  case 'record':
    await record(args[0] ?? die('record start [name] or record stop [ms] [from] [to]'), args.slice(1));
    break;
  case 'appearance':
    simctl('ui', udid(), 'appearance', args[0] ?? die('appearance light or dark'));
    break;
  case 'state':
    console.log(JSON.stringify(pick(await dev('state'), args[0]), null, 2));
    break;
  case 'reset':
    await wipeHousehold();
    await dev('reset');
    save({ ...load(), appUser: undefined });
    say('Signed out and emptied: the Welcome is showing');
    break;
  case 'demo':
    await wipeHousehold();
    await dev('reset');
    save({ ...load(), appUser: undefined });
    openUrl('sprig://demo');
    break;
  case 'signin': {
    const user = `google:${args[0] ?? 'parent-a'}`;
    // The simulator reaches the Mac at localhost.
    await dev('signin', { server: WORKER, token: session(user) });
    save({ ...load(), appUser: user });
    say(`The app is signed in to ${WORKER} as ${user}`);
    break;
  }
  case 'share':
    console.log(JSON.stringify((await dev('share')).sharing, null, 2));
    break;
  case 'partner':
    await partnerCommand(args[0] ?? die('partner <user> join|show|diaper'), args[1] ?? 'show', args[2], args[3]);
    break;
  case 'zone': {
    // The simulator's clock follows the Mac's; TZ in the app's environment puts the app in another zone, as a phone
    // that has flown there.
    const zone = args[0] ?? die('zone <IANA zone, like America/Los_Angeles> or zone off');
    const id = udid();
    try {
      simctl('terminate', id, BUNDLE_ID);
    } catch {}
    sh('xcrun', ['simctl', 'launch', id, BUNDLE_ID], {
      env: zone === 'off' ? process.env : { ...process.env, SIMCTL_CHILD_TZ: zone },
    });
    await waitForApp();
    say(zone === 'off' ? "The app is on the Mac's time zone" : `The app is on ${zone} time`);
    break;
  }
  case 'session':
    console.log(session(args[0] ?? 'parent-a'));
    break;
  case 'logs': {
    const file = join(DIR, 'logs', `${args[0] ?? 'metro'}.log`);
    console.log(existsSync(file) ? readFileSync(file, 'utf8').split('\n').slice(-80).join('\n') : `No ${file} yet`);
    break;
  }
  default:
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]);
    process.exit(cmd ? 1 : 0);
}
process.exit(0);
