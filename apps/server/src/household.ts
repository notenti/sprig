import {
  ASSISTANT_UNDO_MS,
  BABIES,
  babyOfTable,
  CAREGIVER_WINDOW_MS,
  CLOSE_NOT_A_MEMBER,
  DAY_NOTES,
  dayNoteId,
  entriesTableOf,
  entryToRow,
  isInstallId,
  MAX_TEXT,
  isUserId,
  isValidCell,
  isValidValue,
  MEDICINES,
  parseBaby,
  parseDayNote,
  parseEntry,
  parseMedicine,
  parseReminder,
  REMINDERS,
  type CaregiverLog,
  type CaregiverView,
  type Entry,
  type HouseholdId,
  type Medicine,
  type Reminder,
  type Side,
  type UserId,
} from '@sprig/shared';
import { createMergeableStore, type MergeableStore } from 'tinybase';
import { createDurableObjectSqlStoragePersister } from 'tinybase/persisters/persister-durable-object-sql-storage';
import { WsServerDurableObject } from 'tinybase/synchronizers/synchronizer-ws-server-durable-object';
import { feedIsRunning, type BabyInfo } from './assistant/view.ts';
import { DIRECTORY, type LiveLink } from './directory.ts';
import { parsePushConfig, wake } from './push.ts';

/** Set by the Worker on the upgrade request it forwards, after it checks the session. It overwrites any client value. */
export const USER_HEADER = 'X-Sprig-User';

/** `install`: the app install on the other end, named in the sync URL, so its own changes don't wake it. */
type Context = { user: UserId; install?: string };
type Access = { context: Context };

/** How long after a change the other phones are woken, so a burst of taps is one push. */
export const PUSH_DELAY_MS = 2_000;

/**
 * How big a household may grow, so a stranger can't fill the server's storage. Far past any family: a heavy year is
 * about 9,000 entries. Like any refused write, one past a limit is undone on the phone that made it, so the app never
 * lets text grow past MAX_TEXT, and the others are out of a family's reach.
 */
export const LIMITS = {
  /** Rows across every table: entries (soft-deleted ones too), babies and reminders. */
  rows: 100_000,
  /** Tables: one of entries per baby, plus babies and reminders. */
  tables: 25,
  /** Characters in one text cell or value: a note, a medicine, a name. */
  text: MAX_TEXT,
};
/** What a dropped write returns: a cursor with no rows. */
const MUTED = {
  toArray: () => [],
  [Symbol.iterator]: () => [][Symbol.iterator](),
} as unknown as SqlStorageCursor<never>;
/** What the baby is awake for: one of these logged now ends a running sleep, as on Today. */
/** What an assistant may change on an existing entry: when, how much, the dose and the note. */
const EDITABLE = new Set([
  'at',
  'segments',
  'endAt',
  'durationSeconds',
  'amountML',
  'leftML',
  'rightML',
  'temperatureC',
  'weightKG',
  'lengthCM',
  'headCM',
  'dose',
  'note',
]);
const AWAKE_KINDS = new Set<Entry['kind']>(['feed', 'bottle', 'diaper', 'potty', 'tummyTime']);
/** How far ahead of the server's clock a caregiver's entry may be: a phone's clock a little fast. */
const CLOCK_SLACK_MS = 5 * 60_000;

export type CaregiverWrite =
  | { id: string; created: boolean }
  | { error: 'link_not_found' | 'conflict' | 'bad_request' };

const userOf = (socket: WebSocket) => (socket.deserializeAttachment() as Access | null)?.context.user;

/**
 * One household's log: a TinyBase MergeableStore in this object's SQLite, synced with each member's phone over a
 * hibernating WebSocket. Every write a phone sends passes through canWriteCell and canWriteValue; a refused write is
 * corrected on that phone alone, so every phone converges on what the server holds.
 */
export class Household extends WsServerDurableObject<Env> {
  // Assigned in createPersister, which the base constructor calls before this class's fields are initialized.
  declare private store: MergeableStore;
  /** A deleted household keeps one row in `sprig_deleted`, so no socket can open on it and re-upload a phone's copy. */
  private deleted: boolean;
  /** Since the last push: whether anything changed, and which installs changed it. */
  private changed = false;
  private changedBy = new Set<string>();
  /** LIMITS, here so a test can lower them for one household. */
  limits = { ...LIMITS };
  /** Rows let in by the message being checked, which the store holds only once it's applied. */
  private newRows = new Map<string, Set<string>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS sprig_deleted (at INTEGER NOT NULL)');
    // Which entries each caregiver link logged, so it can undo its own and nothing else. Kept 48 hours.
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS sprig_caregiver_entries (link_id TEXT NOT NULL, table_id TEXT NOT NULL, row_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (table_id, row_id))',
    );
    // Which entries each assistant connection logged, so it can undo its own and nothing else. Kept 48 hours.
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS sprig_assistant_entries (connection_id TEXT NOT NULL, table_id TEXT NOT NULL, row_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (table_id, row_id))',
    );
    this.deleted = ctx.storage.sql.exec('SELECT 1 FROM sprig_deleted').toArray().length > 0;
  }

  createPersister() {
    this.store = createMergeableStore();
    // TinyBase's startAutoSave begins by saving the whole store, which here means deleting and re-inserting every
    // stored row of the log just after loading it unchanged. The household wakes many times a day (each hibernated
    // socket's next message), so that full rewrite alone used up the free plan's daily rows_written. Writes are
    // dropped while it runs; every change after it is saved as before, one changed row at a time.
    let muted = false;
    const sql = this.ctx.storage.sql;
    const storage = {
      exec: (query: string, ...bindings: unknown[]) => (muted ? MUTED : sql.exec(query, ...bindings)),
    } as SqlStorage;
    // No TinyBase schema here: a schema would drop cells it doesn't know when loading old data.
    const persister = createDurableObjectSqlStoragePersister(this.store, storage, {
      mode: 'fragmented',
    });
    return {
      ...persister,
      startAutoSave: async () => {
        muted = true;
        try {
          return await persister.startAutoSave();
        } finally {
          muted = false;
        }
      },
    };
  }

  async authorize(_pathId: string, request: Request): Promise<Access | undefined> {
    // TinyBase starts the server's own synchronizer on a timer once the store loads, and ignores sync messages
    // until then, so the first phone on a just-woken household waited out a 1 s request timeout. Yielding once lets
    // that timer run first.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const user = request.headers.get(USER_HEADER);
    const install = new URL(request.url).searchParams.get('install');
    if (!isUserId(user) || this.deleted) return undefined;
    return { context: isInstallId(install) ? { user, install } : { user } };
  }

  // The Worker checked membership before forwarding the socket, but the user may have left since. Checking again
  // once the socket is accepted closes that gap: a leave that lands after this check closes the socket (disconnect).
  onClientId(pathId: string, clientId: string, addedOrRemoved: 1 | -1) {
    const socket = addedOrRemoved === 1 ? this.ctx.getWebSockets(clientId)[0] : undefined;
    const user = socket && userOf(socket);
    if (!socket || !user) return;
    this.ctx.waitUntil(
      this.ctx.exports.Directory.getByName(DIRECTORY)
        .householdOf(user)
        .then(
          (household) => household !== (pathId as HouseholdId) && socket.close(CLOSE_NOT_A_MEMBER, 'not a member'),
          () => socket.close(1011, 'membership check failed'),
        ),
    );
  }

  /** Only valid cells of a baby's entries, of `babies` or of `reminders`. No removals, so deletes stay soft, and an entry's kind
   * never changes. */
  canWriteCell(_pathId: string, tableId: string, rowId: string, cellId: string, cell: unknown, context?: Context) {
    if (this.deleted || !isValidCell(tableId, rowId, cellId, cell) || this.tooLong(cell)) return false;
    if (!this.roomFor(tableId, rowId)) return false;
    if (cellId === 'kind') {
      const kind = this.store.getCell(tableId, rowId, 'kind');
      if (kind !== undefined && kind !== cell) return false;
    }
    this.changedFrom(context);
    return true;
  }

  /** The baby's profile values. Clearing one writes null; removing it is refused. */
  canWriteValue(_pathId: string, valueId: string, value: unknown, context?: Context) {
    if (this.deleted || !isValidValue(valueId, value) || this.tooLong(value)) return false;
    this.changedFrom(context);
    return true;
  }

  private tooLong(cell: unknown) {
    return typeof cell === 'string' && cell.length > this.limits.text;
  }

  /** Whether a cell of this row fits: the row exists, or a new one stays within the row and table limits. */
  private roomFor(tableId: string, rowId: string): boolean {
    if (this.store.hasRow(tableId, rowId) || this.newRows.get(tableId)?.has(rowId)) return true;
    const tables = new Set([...this.store.getTableIds(), ...this.newRows.keys()]);
    if (!tables.has(tableId) && tables.size >= this.limits.tables) return false;
    let rows = 0;
    for (const table of this.store.getTableIds()) rows += this.store.getRowCount(table);
    for (const pending of this.newRows.values()) rows += pending.size;
    if (rows >= this.limits.rows) return false;
    // The message's checks all run before it's applied; by the next task its rows are in the store.
    if (this.newRows.size === 0) setTimeout(() => this.newRows.clear(), 0);
    this.newRows.set(tableId, (this.newRows.get(tableId) ?? new Set()).add(rowId));
    return true;
  }

  /** A phone's change was accepted: wake the household's other phones shortly (alarm). */
  private changedFrom(context?: Context) {
    if (context?.install) this.changedBy.add(context.install);
    if (this.changed) return;
    this.changed = true;
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + PUSH_DELAY_MS));
  }

  /**
   * Wakes every member's other phones, so their widgets catch up. A phone that's open gets the change over its socket
   * anyway; the push just makes it sync once more.
   */
  async alarm() {
    const skip = this.changedBy;
    this.changed = false;
    this.changedBy = new Set();
    // Named by its household (getByName). getPathId() is only known while a socket is open.
    const household = (this.ctx.id.name ?? this.getPathId()) as HouseholdId;
    if (this.deleted || !household) return;
    const config = parsePushConfig(this.env);
    if (!config.apns && !config.fcm) return;
    const directory = this.ctx.exports.Directory.getByName(DIRECTORY);
    const devices = (await directory.devicesOf(household)).filter((device) => !skip.has(device.install));
    const gone = await wake(devices, config);
    if (gone.length > 0) await directory.forgetTokens(gone);
  }

  // MARK: Caregiver links. The Worker has checked the link is live; these act on its baby only.

  /** The baby's table for a link, or null if that baby was removed. */
  private tableFor(baby: string | null): string | null {
    if (this.deleted) return null;
    if (baby !== null && !parseBaby(baby, this.store.getRow(BABIES, baby))) return null;
    return entriesTableOf(baby);
  }

  /** What a link's page shows: the baby's last 48 hours, reminders to come in the next 48, its medicines in use. */
  caregiverView(link: LiveLink, now = Date.now()): CaregiverView | null {
    const table = this.tableFor(link.baby);
    if (table === null) return null;
    const since = now - CAREGIVER_WINDOW_MS;
    const entries: Entry[] = [];
    for (const [id, row] of Object.entries(this.store.getTable(table))) {
      const parsed = parseEntry(id, row);
      if (parsed.ok && !parsed.entry.deleted && parsed.entry.at >= since && parsed.entry.at <= now + CLOCK_SLACK_MS)
        entries.push(parsed.entry);
    }
    entries.sort((a, b) => a.at - b.at);
    const reminders = Object.entries(this.store.getTable(REMINDERS))
      .map(([id, row]) => parseReminder(id, row))
      .filter((r) => r !== null && r.at >= now - 3600_000 && r.at <= now + CAREGIVER_WINDOW_MS)
      .sort((a, b) => a!.at - b!.at) as NonNullable<ReturnType<typeof parseReminder>>[];
    const medicines = Object.entries(this.store.getTable(MEDICINES))
      .map(([id, row]) => parseMedicine(id, row))
      .filter((m) => m !== null && (m.babyId ?? null) === link.baby && !m.finished) as NonNullable<
      ReturnType<typeof parseMedicine>
    >[];
    const name = link.baby === null ? this.store.getValue('babyName') : this.store.getCell(BABIES, link.baby, 'name');
    return {
      caregiver: link.name,
      baby: { name: typeof name === 'string' && name.trim() ? name.trim() : null },
      now,
      expiresAt: link.expiresAt,
      entries,
      reminders,
      medicines,
    };
  }

  /**
   * Logs a caregiver's feed, diaper or sleep (running, until a wake) as a new entry marked with their name. Every cell passes the same checks as a
   * phone's write. Logging the same id again is a no-op; an id another entry has is refused.
   */
  caregiverLog(link: LiveLink, log: CaregiverLog, now = Date.now()): CaregiverWrite {
    const table = this.tableFor(link.baby);
    if (table === null) return { error: 'link_not_found' };
    const at = log.at ?? now;
    if (at < now - CAREGIVER_WINDOW_MS || at > now + CLOCK_SLACK_MS) return { error: 'bad_request' };
    if (this.store.hasRow(table, log.id)) {
      const mine = this.ctx.storage.sql
        .exec(
          'SELECT 1 FROM sprig_caregiver_entries WHERE link_id = ? AND table_id = ? AND row_id = ?',
          link.id,
          table,
          log.id,
        )
        .toArray().length;
      return mine ? { id: log.id, created: false } : { error: 'conflict' };
    }
    if (log.kind === 'sleep' && this.runningSleep(table) !== null) return { error: 'conflict' };
    const base = { id: log.id, at, deleted: false, note: '' };
    const entry: Entry =
      log.kind === 'bottle'
        ? { ...base, kind: 'bottle', amountML: log.amountML, contents: log.contents }
        : log.kind === 'diaper'
          ? { ...base, kind: 'diaper', pee: log.pee, poop: log.poop }
          : { ...base, kind: 'sleep' };
    const row = { ...entryToRow(entry), loggedByName: link.name, ...(log.zone ? { zone: log.zone } : {}) };
    for (const [cellId, cell] of Object.entries(row)) {
      if (!isValidCell(table, log.id, cellId, cell) || this.tooLong(cell)) return { error: 'bad_request' };
    }
    if (!this.roomFor(table, log.id)) return { error: 'bad_request' };
    this.ctx.storage.sql.exec('DELETE FROM sprig_caregiver_entries WHERE at < ?', now - CAREGIVER_WINDOW_MS);
    this.ctx.storage.sql.exec('INSERT INTO sprig_caregiver_entries VALUES (?, ?, ?, ?)', link.id, table, log.id, now);
    this.store.setPartialRow(table, log.id, row);
    this.changedFrom();
    return { id: log.id, created: true };
  }

  /** The id of the baby's running sleep (no duration yet), if there is one. */
  private runningSleep(table: string): string | null {
    for (const [id, row] of Object.entries(this.store.getTable(table))) {
      const parsed = parseEntry(id, row);
      if (
        parsed.ok &&
        parsed.entry.kind === 'sleep' &&
        !parsed.entry.deleted &&
        parsed.entry.durationSeconds === undefined
      )
        return id;
    }
    return null;
  }

  /**
   * Ends the baby's running sleep: a caregiver's Woke up. Any running sleep of the link's baby, whoever started it,
   * as a parent's Woke up would. Its duration runs from its start to `at` (now by default), in whole seconds.
   */
  caregiverWake(
    link: LiveLink,
    id: string,
    at = Date.now(),
    now = Date.now(),
  ): { ok: true } | { error: 'link_not_found' | 'conflict' | 'bad_request' } {
    const table = this.tableFor(link.baby);
    if (table === null) return { error: 'link_not_found' };
    if (at < now - CAREGIVER_WINDOW_MS || at > now + CLOCK_SLACK_MS) return { error: 'bad_request' };
    const parsed = parseEntry(id, this.store.getRow(table, id));
    if (!parsed.ok || parsed.entry.kind !== 'sleep' || parsed.entry.deleted) return { error: 'conflict' };
    if (parsed.entry.durationSeconds !== undefined) return { ok: true };
    const seconds = Math.round((at - parsed.entry.at) / 1000);
    if (seconds < 0) return { error: 'bad_request' };
    this.store.setCell(table, id, 'durationSeconds', seconds);
    this.changedFrom();
    return { ok: true };
  }

  /** Deletes (softly) an entry this link logged in the last 48 hours: a caregiver's Undo. */
  caregiverUndo(link: LiveLink, id: string, now = Date.now()): { ok: true } | { error: 'link_not_found' | 'conflict' } {
    const table = this.tableFor(link.baby);
    if (table === null) return { error: 'link_not_found' };
    const mine = this.ctx.storage.sql
      .exec(
        'SELECT 1 FROM sprig_caregiver_entries WHERE link_id = ? AND table_id = ? AND row_id = ? AND at >= ?',
        link.id,
        table,
        id,
        now - CAREGIVER_WINDOW_MS,
      )
      .toArray().length;
    if (!mine || !this.store.hasRow(table, id)) return { error: 'conflict' };
    if (this.store.getCell(table, id, 'deleted') !== true) {
      this.store.setCell(table, id, 'deleted', true);
      this.changedFrom();
    }
    return { ok: true };
  }

  // MARK: Assistants (MCP). The Worker has checked the token, and that its user is still in this household. An
  // assistant acts as that member: what it logs is theirs (`loggedBy`), checked as a phone's change is.

  /** The household's babies: the first (id null), then the rest, in the order they were added. */
  babies(): BabyInfo[] {
    if (this.deleted) return [];
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const first: BabyInfo = {
      id: null,
      name: text(this.store.getValue('babyName')),
      birthDate: text(this.store.getValue('babyBirthDate')),
      dueDate: text(this.store.getValue('babyDueDate')),
      sex: text(this.store.getValue('babySex')),
    };
    const rest = Object.entries(this.store.getTable(BABIES))
      .map(([id, row]) => parseBaby(id, row))
      .filter((b) => b !== null && !b.deleted)
      .sort((a, b) => a!.createdAt - b!.createdAt)
      .map((b) => ({
        id: b!.id as string,
        name: b!.name.trim() || null,
        birthDate: b!.birthDate ?? null,
        dueDate: b!.dueDate ?? null,
        sex: b!.sex ?? null,
      }));
    return [first, ...rest];
  }

  /** A baby's entries that started in [since, until), deleted ones left out, newest first. Null: no such baby. */
  assistantEntries(baby: string | null, since: number, until: number): Entry[] | null {
    const table = this.tableFor(baby);
    if (table === null) return null;
    return this.entriesOf(table).filter((e) => e.at >= since && e.at < until);
  }

  /** The zone the newest entry with one was logged in, across the babies: where the household is, most likely. */
  latestZone(): string | null {
    let latest: { at: number; zone: string } | null = null;
    for (const table of this.store.getTableIds()) {
      if (babyOfTable(table) === undefined) continue;
      for (const row of Object.values(this.store.getTable(table))) {
        const { at, zone, deleted } = row;
        if (typeof at === 'number' && typeof zone === 'string' && !deleted && (!latest || at > latest.at))
          latest = { at, zone };
      }
    }
    return latest?.zone ?? null;
  }

  private entriesOf(table: string): Entry[] {
    const entries: Entry[] = [];
    for (const [id, row] of Object.entries(this.store.getTable(table))) {
      const parsed = parseEntry(id, row);
      if (parsed.ok && !parsed.entry.deleted) entries.push(parsed.entry);
    }
    return entries.sort((a, b) => b.at - a.at);
  }

  /** Writes cells of one row as a phone's change would be checked: each valid, within the limits. */
  private writeChecked(table: string, id: string, cells: Record<string, string | number | boolean | null>): boolean {
    for (const [cellId, cell] of Object.entries(cells)) {
      if (!isValidCell(table, id, cellId, cell) || this.tooLong(cell)) return false;
    }
    if (!this.roomFor(table, id)) return false;
    this.store.setPartialRow(table, id, cells);
    this.changedFrom();
    return true;
  }

  /** The baby is awake from `at` (a feed, a bottle, a diaper, the potty or tummy time just now): a sleep running
   *  since before then ends there, as a tap on Today ends it. */
  private wake(table: string, at: number) {
    const sleep = this.entriesOf(table).find((e) => e.kind === 'sleep' && e.durationSeconds === undefined);
    if (!sleep || at <= sleep.at) return;
    this.writeChecked(table, sleep.id, { durationSeconds: Math.max(1, Math.round((at - sleep.at) / 1000)) });
  }

  private remember(connection: string, table: string, id: string, now: number) {
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM sprig_assistant_entries WHERE at < ?', now - ASSISTANT_UNDO_MS);
    sql.exec('INSERT OR REPLACE INTO sprig_assistant_entries VALUES (?, ?, ?, ?)', connection, table, id, now);
  }

  /**
   * A new entry from an assistant, as `user`. `live`: it's happening now (no time was given), so a feed, a bottle, a
   * diaper, the potty or tummy time ends a running sleep, as a tap on Today does; one logged from earlier doesn't.
   */
  assistantLog(
    connection: string,
    user: UserId,
    baby: string | null,
    entry: Entry,
    options: { live: boolean; zone: string | null },
    now = Date.now(),
  ): { id: string } | { error: string } {
    const table = this.tableFor(baby);
    if (table === null) return { error: 'That baby is no longer in the household.' };
    if (this.store.hasRow(table, entry.id)) return { error: 'An entry with that id already exists.' };
    const entries = this.entriesOf(table);
    if (entry.kind === 'feed' && entry.endAt === undefined && entries.some(feedIsRunning))
      return { error: 'A feed is already running. Stop it first with stop_timer.' };
    if ((entry.kind === 'sleep' || entry.kind === 'tummyTime') && entry.durationSeconds === undefined) {
      if (entries.some((e) => e.kind === entry.kind && e.durationSeconds === undefined))
        return { error: `A ${entry.kind === 'sleep' ? 'sleep' : 'tummy time'} is already running.` };
    }
    const row = { ...entryToRow(entry), loggedBy: user, ...(options.zone ? { zone: options.zone } : {}) };
    let ok = false;
    this.store.transaction(() => {
      ok = this.writeChecked(table, entry.id, row);
      if (!ok) return;
      this.remember(connection, table, entry.id, now);
      if (options.live && AWAKE_KINDS.has(entry.kind)) this.wake(table, entry.at);
    });
    return ok ? { id: entry.id } : { error: 'Sprig refused that entry: a value is out of range or too long.' };
  }

  /**
   * Starts nursing on a side (or switches the running feed to it), or a sleep, as Today's buttons do. Returns the
   * entry it started or changed.
   */
  assistantStart(
    connection: string,
    user: UserId,
    baby: string | null,
    timer: { kind: 'nursing'; side: Side } | { kind: 'sleep' },
    zone: string | null,
    now = Date.now(),
  ): { id: string; switched?: boolean; already?: boolean } | { error: string } {
    const table = this.tableFor(baby);
    if (table === null) return { error: 'That baby is no longer in the household.' };
    const entries = this.entriesOf(table);
    if (timer.kind === 'nursing') {
      const feed = entries.find(feedIsRunning);
      if (feed && feed.kind === 'feed') {
        const running = feed.segments.find((s) => s.end === undefined);
        if (running?.side === timer.side) return { id: feed.id, already: true };
        const segments = [
          ...feed.segments.map((s) => (s.end === undefined ? { ...s, end: now } : s)),
          { side: timer.side, start: now },
        ];
        if (!this.writeChecked(table, feed.id, { segments: JSON.stringify(segments) }))
          return { error: 'Sprig refused that change.' };
        return { id: feed.id, switched: true };
      }
      const entry: Entry = {
        id: crypto.randomUUID() as Entry['id'],
        kind: 'feed',
        at: now,
        deleted: false,
        note: '',
        segments: [{ side: timer.side, start: now }],
      };
      return this.assistantLog(connection, user, baby, entry, { live: true, zone }, now);
    }
    const sleep: Entry = { id: crypto.randomUUID() as Entry['id'], kind: 'sleep', at: now, deleted: false, note: '' };
    return this.assistantLog(connection, user, baby, sleep, { live: false, zone }, now);
  }

  /** Ends the running feed or sleep, whoever started it, as Done or Woke up on Today. */
  assistantStop(
    baby: string | null,
    kind: 'nursing' | 'sleep',
    now = Date.now(),
  ): { entry: Entry } | { error: string } {
    const table = this.tableFor(baby);
    if (table === null) return { error: 'That baby is no longer in the household.' };
    const entries = this.entriesOf(table);
    if (kind === 'nursing') {
      const feed = entries.find(feedIsRunning);
      if (!feed || feed.kind !== 'feed') return { error: 'No feed is running.' };
      const segments = feed.segments.map((s) => (s.end === undefined ? { ...s, end: Math.max(now, s.start) } : s));
      const endAt = Math.max(now, feed.at);
      if (!this.writeChecked(table, feed.id, { segments: JSON.stringify(segments), endAt }))
        return { error: 'Sprig refused that change.' };
      return { entry: { ...feed, segments, endAt } };
    }
    const sleep = entries.find((e) => e.kind === 'sleep' && e.durationSeconds === undefined);
    if (!sleep || sleep.kind !== 'sleep') return { error: 'No sleep is running.' };
    const durationSeconds = Math.max(1, Math.round((now - sleep.at) / 1000));
    if (!this.writeChecked(table, sleep.id, { durationSeconds })) return { error: 'Sprig refused that change.' };
    return { entry: { ...sleep, durationSeconds } };
  }

  /** Deletes (softly) an entry this connection logged in the last 48 hours. Nothing else can be undone. */
  assistantUndo(
    connection: string,
    baby: string | null,
    id: string,
    now = Date.now(),
  ): { ok: true } | { error: string } {
    const table = this.tableFor(baby);
    if (table === null) return { error: 'That baby is no longer in the household.' };
    const mine = this.ctx.storage.sql
      .exec(
        'SELECT 1 FROM sprig_assistant_entries WHERE connection_id = ? AND table_id = ? AND row_id = ? AND at >= ?',
        connection,
        table,
        id,
        now - ASSISTANT_UNDO_MS,
      )
      .toArray().length;
    if (!mine || !this.store.hasRow(table, id))
      return {
        error: 'Only an entry this assistant logged in the last 48 hours can be undone. Others are changed in the app.',
      };
    if (this.store.getCell(table, id, 'deleted') !== true) this.writeChecked(table, id, { deleted: true });
    return { ok: true };
  }

  /** One of a baby's entries, deleted ones left out. Null: no such baby or entry. */
  assistantEntry(baby: string | null, id: string): Entry | null {
    const table = this.tableFor(baby);
    if (table === null || !this.store.hasRow(table, id)) return null;
    const parsed = parseEntry(id, this.store.getRow(table, id));
    return parsed.ok && !parsed.entry.deleted ? parsed.entry : null;
  }

  /**
   * Changes an existing entry, whoever logged it: its times, amounts, dose or note only (EDITABLE). Never its kind, who
   * logged it, or whether it's deleted, so a mistake can't remove anything from the baby's record.
   */
  assistantEdit(
    baby: string | null,
    id: string,
    cells: Record<string, string | number | null>,
  ): { entry: Entry } | { error: string } {
    const table = this.tableFor(baby);
    if (table === null) return { error: 'That baby is no longer in the household.' };
    if (!this.assistantEntry(baby, id)) return { error: 'No entry with that id. list_entries gives the ids.' };
    if (Object.keys(cells).some((cellId) => !EDITABLE.has(cellId)))
      return { error: 'Only times, amounts, the dose and the note can be changed.' };
    if (!this.writeChecked(table, id, cells)) return { error: 'Sprig refused that change: a value is out of range.' };
    return { entry: this.assistantEntry(baby, id)! };
  }

  /** A baby's medicines, oldest first; a name set up twice (two phones offline) is listed once, as the app does. */
  assistantMedicines(baby: string | null): Medicine[] {
    if (this.tableFor(baby) === null) return [];
    const seen = new Set<string>();
    return Object.entries(this.store.getTable(MEDICINES))
      .map(([id, row]) => parseMedicine(id, row))
      .filter((m): m is Medicine => m !== null && (m.babyId ?? null) === baby)
      .sort((a, b) => a.createdAt - b.createdAt)
      .filter((m) => {
        const key = m.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  /** The household's reminders still to come, soonest first. */
  assistantReminders(now = Date.now()): Reminder[] {
    if (this.deleted) return [];
    return Object.entries(this.store.getTable(REMINDERS))
      .map(([id, row]) => parseReminder(id, row))
      .filter((r): r is Reminder => r !== null && r.at > now)
      .sort((a, b) => a.at - b.at);
  }

  /** A one-off reminder for the household, as To do's Remind me adds: every phone reminds at `at`. */
  assistantRemind(at: number, title: string, now = Date.now()): { id: string } | { error: string } {
    if (this.deleted) return { error: 'This household has been deleted.' };
    const id = crypto.randomUUID();
    const ok = this.writeChecked(REMINDERS, id, { at, title, createdAt: now, deleted: false });
    return ok ? { id } : { error: 'Sprig refused that reminder: the title is too long.' };
  }

  /** A baby's note for a day (yyyy-mm-dd), or null. */
  assistantDayNote(baby: string | null, day: string): string | null {
    const id = dayNoteId(baby, day);
    return parseDayNote(id, this.store.getRow(DAY_NOTES, id))?.text ?? null;
  }

  /** A baby's notes for these days, by day; days without one left out. */
  assistantDayNotes(baby: string | null, days: string[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const day of days) {
      const text = this.assistantDayNote(baby, day);
      if (text) out[day] = text;
    }
    return out;
  }

  /** Sets a baby's note for a day, as History's day note does: one row per baby and day. Empty text clears it. */
  assistantSetDayNote(
    baby: string | null,
    day: string,
    text: string,
    now = Date.now(),
  ): { ok: true } | { error: string } {
    if (this.tableFor(baby) === null) return { error: 'That baby is no longer in the household.' };
    const id = dayNoteId(baby, day);
    const cleared = text.trim() === '';
    const ok = this.store.hasRow(DAY_NOTES, id)
      ? this.writeChecked(DAY_NOTES, id, { text, deleted: cleared })
      : cleared || this.writeChecked(DAY_NOTES, id, { day, text, babyId: baby, createdAt: now, deleted: false });
    return ok ? { ok: true } : { error: 'Sprig refused that note: it is too long.' };
  }

  /** Closes the user's sockets after they leave. */
  disconnect(user: UserId) {
    for (const socket of this.ctx.getWebSockets()) {
      if (userOf(socket) === user) socket.close(CLOSE_NOT_A_MEMBER, 'not a member');
    }
  }

  /** Deletes the log and leaves the tombstone in one transaction, then closes every socket. Safe to repeat. */
  wipe() {
    const sql = this.ctx.storage.sql;
    this.ctx.storage.transactionSync(() => {
      // Every table but the tombstone: TinyBase's, whatever their names. `_cf_` and `sqlite_` tables are internal.
      const tables = sql
        .exec<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'sprig_deleted'
					AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'`,
        )
        .toArray();
      for (const { name } of tables) sql.exec(`DELETE FROM "${name}"`);
      sql.exec('DELETE FROM sprig_deleted');
      sql.exec('INSERT INTO sprig_deleted VALUES (?)', Date.now());
    });
    this.deleted = true;
    for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_NOT_A_MEMBER, 'household deleted');
  }
}
