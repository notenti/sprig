// The MCP server an assistant talks to: a handful of tools over one household, built fresh for each request (the
// 2026-07-28 protocol is stateless) with the connection the OAuth token names. Read tools need `sprig:read`; the
// ones that change anything need `sprig:log`, and can only add entries, run Today's timers, and undo their own.
import {
  BOTTLE_CONTENTS,
  POOP_COLORS,
  POOP_CONSISTENCIES,
  POTTY_OUTCOMES,
  SIDES,
  SLEEP_PLACES,
  SLEEP_QUALITIES,
  SOLIDS_AMOUNTS,
  SOLIDS_REACTIONS,
  TEMPERATURE_METHODS,
  type AssistantScope,
  type Entry,
  type EntryId,
  type HouseholdId,
  type UserId,
} from '@sprig/shared';
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Household } from '../household.ts';
import { dayIn, isDay, isTimeZone, nextDay, offsetAt, startOfDayIn } from './time.ts';
import { describe, status, STATUS_DAYS, summary, type BabyInfo } from './view.ts';

/** Who is asking: the member who allowed this assistant, the household they allowed it for, and the grant. */
export type Connection = {
  user: UserId;
  household: HouseholdId;
  /** The connection's own id, made when the parent allowed it: what it logged is remembered under it, for undo. */
  connection: string;
  scopes: AssistantScope[];
};

const DAY = 86_400_000;
/** How far ahead of the server's clock a time may be: a client's clock a little fast. */
const SLACK_MS = 5 * 60_000;
const MAX_ENTRIES = 200;
const MAX_SUMMARY_DAYS = 62;

const INSTRUCTIONS = `Sprig is a baby tracker shared by a household. These tools read one baby's entries (feeds, diapers, sleep and more) and log new ones, as the parent who connected you.
- Start with get_status for "when did she last eat", "which side is next", "is he asleep".
- Amounts are metric, with the unit in the field name (amountML, weightKG, lengthCM, temperatureC). Convert what the parent says (1 fl oz = 29.57 mL, 1 lb = 0.4536 kg, 1 in = 2.54 cm, °C = (°F − 32) × 5/9) and answer in the units they use.
- Times are ISO 8601 in the household's time zone. When logging something that just happened, leave time out.
- Bottles count as feeds but never change the next nursing side.
- Sprig doesn't give medical advice. If something looks worrying (a fever of 38 °C / 100.4 °F or more in a young baby, red, white or black poop), say it's worth calling the baby's doctor; don't diagnose.
- If the household has more than one baby, name the baby in each call.`;

const ok = (value: unknown): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value) }],
  structuredContent: value,
});
const fail = (message: string): CallToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

/** An ISO time: with an offset it's that instant; without one ("2026-12-17T20:30"), a wall clock in the zone. */
export function parseTime(value: string, zone: string): number | undefined {
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    const t = Date.parse(value);
    return Number.isNaN(t) ? undefined : t;
  }
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, se] = m.map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi, se || 0);
  return wall - offsetAt(wall - offsetAt(wall, zone), zone);
}

const babyArg = z
  .string()
  .max(100)
  .optional()
  .describe("The baby's name. Needed only when the household has more than one baby.");
const zoneArg = z
  .string()
  .max(64)
  .optional()
  .describe(
    'IANA time zone for times in and out, e.g. "America/New_York". Defaults to where the last entry was logged.',
  );

const logShape = z.object({
  kind: z
    .enum([
      'nursing',
      'bottle',
      'diaper',
      'sleep',
      'pump',
      'solids',
      'medicine',
      'temperature',
      'growth',
      'tummyTime',
      'bath',
      'potty',
      'question',
      'vaccine',
      'other',
    ])
    .describe('What to log. "question" is something to ask the doctor; "other" is anything else, named.'),
  time: z
    .string()
    .max(40)
    .optional()
    .describe(
      'When it happened or started, ISO 8601. Leave out for something happening now. For nursing, sleep, ' +
        'tummy time or pumping without a time, it is taken to have just ended.',
    ),
  endTime: z.string().max(40).optional().describe('Sleep only: when it ended, ISO 8601.'),
  durationMinutes: z
    .number()
    .positive()
    .max(24 * 60)
    .optional()
    .describe('How long: sleep, tummy time, pumping, a bottle, or nursing on one side.'),
  side: z.enum(SIDES).optional().describe('Nursing on one side: which.'),
  leftMinutes: z.number().min(0).max(240).optional().describe('Nursing: minutes on the left.'),
  rightMinutes: z.number().min(0).max(240).optional().describe('Nursing: minutes on the right.'),
  firstSide: z.enum(SIDES).optional().describe('Nursing on both sides: which came first (left if not said).'),
  amountML: z.number().positive().max(1000).optional().describe('Bottle: how much was drunk, mL.'),
  contents: z.enum(BOTTLE_CONTENTS).optional().describe('Bottle: breast milk or formula.'),
  pee: z.boolean().optional().describe('Diaper or potty: wet.'),
  poop: z.boolean().optional().describe('Diaper or potty: dirty.'),
  poopColor: z.enum(POOP_COLORS).optional(),
  poopConsistency: z.enum(POOP_CONSISTENCIES).optional(),
  outcome: z.enum(POTTY_OUTCOMES).optional().describe('Potty: a sit on the potty, or an accident.'),
  leftML: z.number().min(0).max(1000).optional().describe('Pumping: mL from the left.'),
  rightML: z.number().min(0).max(1000).optional().describe('Pumping: mL from the right.'),
  foods: z.string().max(500).optional().describe('Solids: foods, comma-separated.'),
  solidsAmount: z.enum(SOLIDS_AMOUNTS).optional(),
  reaction: z.enum(SOLIDS_REACTIONS).optional(),
  name: z.string().max(200).optional().describe('Medicine, vaccine or "other": its name.'),
  dose: z.string().max(200).optional().describe('Medicine: the dose as said, e.g. "2.5 mL".'),
  temperatureC: z.number().optional().describe('Temperature in °C.'),
  method: z.enum(TEMPERATURE_METHODS).optional(),
  weightKG: z.number().positive().optional(),
  lengthCM: z.number().positive().optional(),
  headCM: z.number().positive().optional(),
  place: z.enum(SLEEP_PLACES).optional().describe('Sleep: where.'),
  sleepQuality: z.enum(SLEEP_QUALITIES).optional(),
  text: z.string().max(2000).optional().describe('Question: what to ask the doctor.'),
  lot: z.string().max(100).optional().describe('Vaccine: lot number.'),
  note: z.string().max(2000).optional().describe('A note on the entry.'),
  baby: babyArg,
  timeZone: zoneArg,
});
type LogInput = z.infer<typeof logShape>;

const newId = () => crypto.randomUUID() as EntryId;

/**
 * The entry a log_entry call describes, or what's wrong with it. `live`: no time was given, so it's happening now (or
 * just ended), and the baby is awake for it.
 */
export function buildEntry(
  input: LogInput,
  zone: string,
  now: number,
): { entry: Entry; live: boolean } | { error: string } {
  let at = now;
  if (input.time !== undefined) {
    const t = parseTime(input.time, zone);
    if (t === undefined) return { error: `Couldn't read the time "${input.time}". Use ISO 8601.` };
    if (t > now + SLACK_MS) return { error: "That time is in the future. Sprig logs what's happened." };
    at = t;
  }
  const live = input.time === undefined;
  const base = { id: newId(), deleted: false, note: input.note?.trim() ?? '' };
  /** For things that last: given a duration and no time, they just ended. */
  const startOf = (ms: number) => (live ? now - ms : at);
  switch (input.kind) {
    case 'nursing': {
      const left = input.leftMinutes ?? (input.side === 'left' ? input.durationMinutes : undefined) ?? 0;
      const right = input.rightMinutes ?? (input.side === 'right' ? input.durationMinutes : undefined) ?? 0;
      if (left + right <= 0)
        return { error: 'Nursing needs minutes: side with durationMinutes, or leftMinutes and rightMinutes.' };
      const order =
        (input.firstSide ?? (left > 0 ? 'left' : 'right')) === 'left' ? ['left', 'right'] : ['right', 'left'];
      const start = startOf((left + right) * 60_000);
      let t = start;
      const segments = [];
      for (const side of order as ('left' | 'right')[]) {
        const minutes = side === 'left' ? left : right;
        if (minutes <= 0) continue;
        segments.push({ side, start: Math.round(t), end: Math.round(t + minutes * 60_000) });
        t += minutes * 60_000;
      }
      return { entry: { ...base, kind: 'feed', at: Math.round(start), segments, endAt: Math.round(t) }, live };
    }
    case 'bottle':
      if (!input.amountML) return { error: 'A bottle needs amountML (convert ounces: 1 fl oz = 29.57 mL).' };
      return {
        entry: {
          ...base,
          kind: 'bottle',
          at,
          amountML: Math.round(input.amountML),
          ...(input.contents ? { contents: input.contents } : {}),
          ...(input.durationMinutes ? { durationSeconds: Math.round(input.durationMinutes * 60) } : {}),
        },
        live,
      };
    case 'diaper':
    case 'potty': {
      const pee = input.pee ?? false;
      const poop = input.poop ?? false;
      if (input.kind === 'diaper' && !pee && !poop) return { error: 'A diaper needs pee, poop or both set to true.' };
      const details = poop
        ? {
            ...(input.poopColor && input.kind === 'diaper' ? { poopColor: input.poopColor } : {}),
            ...(input.poopConsistency && input.kind === 'diaper' ? { poopConsistency: input.poopConsistency } : {}),
          }
        : {};
      if (input.kind === 'diaper') return { entry: { ...base, kind: 'diaper', at, pee, poop, ...details }, live };
      return { entry: { ...base, kind: 'potty', at, pee, poop, outcome: input.outcome ?? 'potty' }, live };
    }
    case 'sleep': {
      let end: number | undefined;
      if (input.endTime !== undefined) end = parseTime(input.endTime, zone);
      else if (input.durationMinutes !== undefined)
        end = (live ? now : at) + (live ? 0 : input.durationMinutes * 60_000);
      if (end === undefined)
        return { error: 'A past sleep needs endTime or durationMinutes. For a sleep starting now, use start_timer.' };
      const start = live && input.durationMinutes !== undefined ? now - input.durationMinutes * 60_000 : at;
      if (end <= start) return { error: 'The sleep has to end after it starts.' };
      if (end > now + SLACK_MS)
        return { error: "That sleep hasn't ended yet. Use start_timer for a sleep going on now." };
      return {
        entry: {
          ...base,
          kind: 'sleep',
          at: Math.round(start),
          durationSeconds: Math.round((end - start) / 1000),
          ...(input.place ? { place: input.place } : {}),
          ...(input.sleepQuality ? { sleepQuality: input.sleepQuality } : {}),
        },
        live: false,
      };
    }
    case 'tummyTime':
      if (!input.durationMinutes) return { error: 'Tummy time needs durationMinutes.' };
      return {
        entry: {
          ...base,
          kind: 'tummyTime',
          at: Math.round(startOf(input.durationMinutes * 60_000)),
          durationSeconds: Math.round(input.durationMinutes * 60),
        },
        live,
      };
    case 'pump':
      if (input.leftML === undefined && input.rightML === undefined)
        return { error: 'Pumping needs leftML, rightML or both.' };
      return {
        entry: {
          ...base,
          kind: 'pump',
          at: Math.round(startOf((input.durationMinutes ?? 0) * 60_000)),
          ...(input.leftML !== undefined ? { leftML: Math.round(input.leftML) } : {}),
          ...(input.rightML !== undefined ? { rightML: Math.round(input.rightML) } : {}),
          ...(input.durationMinutes ? { durationSeconds: Math.round(input.durationMinutes * 60) } : {}),
        },
        live: false,
      };
    case 'solids':
      if (!input.foods?.trim()) return { error: 'Solids need foods.' };
      return {
        entry: {
          ...base,
          kind: 'solids',
          at,
          foods: input.foods.trim(),
          ...(input.solidsAmount ? { solidsAmount: input.solidsAmount } : {}),
          ...(input.reaction ? { reaction: input.reaction } : {}),
        },
        live: false,
      };
    case 'medicine':
      if (!input.name?.trim() || !input.dose?.trim()) return { error: 'Medicine needs name and dose.' };
      return {
        entry: { ...base, kind: 'medicine', at, name: input.name.trim(), dose: input.dose.trim() },
        live: false,
      };
    case 'temperature': {
      const c = input.temperatureC;
      if (c === undefined) return { error: 'A temperature needs temperatureC.' };
      if (c < 30 || c > 45)
        return { error: `${c} °C isn't a body temperature. If it was in °F, convert: °C = (°F − 32) × 5/9.` };
      return {
        entry: {
          ...base,
          kind: 'temperature',
          at,
          temperatureC: Math.round(c * 100) / 100,
          ...(input.method ? { method: input.method } : {}),
        },
        live: false,
      };
    }
    case 'growth': {
      const { weightKG, lengthCM, headCM } = input;
      if (weightKG === undefined && lengthCM === undefined && headCM === undefined)
        return { error: 'Growth needs weightKG, lengthCM or headCM.' };
      if ((weightKG ?? 0) > 40 || (lengthCM ?? 0) > 150 || (headCM ?? 0) > 70)
        return {
          error: 'That looks too big for a baby. Check the units: kg and cm (1 lb = 0.4536 kg, 1 in = 2.54 cm).',
        };
      return {
        entry: {
          ...base,
          kind: 'growth',
          at,
          ...(weightKG !== undefined ? { weightKG } : {}),
          ...(lengthCM !== undefined ? { lengthCM } : {}),
          ...(headCM !== undefined ? { headCM } : {}),
        },
        live: false,
      };
    }
    case 'bath':
      return { entry: { ...base, kind: 'bath', at }, live: false };
    case 'question':
      if (!input.text?.trim()) return { error: 'A question needs text.' };
      return { entry: { ...base, kind: 'question', at, text: input.text.trim() }, live: false };
    case 'vaccine':
      if (!input.name?.trim()) return { error: 'A vaccine needs name.' };
      return {
        entry: { ...base, kind: 'vaccine', at, name: input.name.trim(), ...(input.lot ? { lot: input.lot } : {}) },
        live: false,
      };
    case 'other':
      if (!input.name?.trim()) return { error: '"other" needs name: what it was.' };
      return { entry: { ...base, kind: 'other', at, name: input.name.trim() }, live: false };
  }
}

/** The baby a call names: by name, or the only one. */
function pickBaby(babies: BabyInfo[], name: string | undefined): BabyInfo | string {
  if (babies.length === 0) return 'This household has been deleted.';
  if (name === undefined || name.trim() === '') {
    if (babies.length === 1) return babies[0];
    return `This household has ${babies.length} babies: ${babies.map((b) => b.name ?? 'unnamed').join(', ')}. Say which with baby.`;
  }
  const wanted = name.trim().toLowerCase();
  const found = babies.filter((b) => (b.name ?? '').toLowerCase() === wanted);
  if (found.length === 1) return found[0];
  if (babies.length === 1 && !babies[0].name) return babies[0];
  return `No baby named "${name}". The household's babies: ${babies.map((b) => b.name ?? 'unnamed').join(', ')}.`;
}

/** A fresh server for one request. `now` is fixed for the request, so every tool in it agrees on the time. */
export function assistantServer(
  connection: Connection,
  household: DurableObjectStub<Household>,
  now = Date.now(),
): McpServer {
  const server = new McpServer({ name: 'sprig', title: 'Sprig', version: '1.0.0' }, { instructions: INSTRUCTIONS });
  const canLog = connection.scopes.includes('sprig:log');

  /** The baby and zone a call is about, or the message saying what's wrong. */
  async function scope(args: { baby?: string; timeZone?: string }) {
    if (args.timeZone !== undefined && !isTimeZone(args.timeZone))
      return { error: `Unknown time zone "${args.timeZone}". Use an IANA name like "America/New_York".` };
    const babies = await household.babies();
    const baby = pickBaby(babies, args.baby);
    if (typeof baby === 'string') return { error: baby };
    const zone = args.timeZone ?? (await household.latestZone()) ?? 'UTC';
    return { baby, zone, babies };
  }
  const readOnly = () =>
    fail(
      'This connection can only read. To let it log too, disconnect it in Sprig › Settings › Assistants and connect again with Log entries on.',
    );

  server.registerTool(
    'get_status',
    {
      title: 'What Today shows',
      description:
        "The baby's status now: what's running (a feed and its side, a sleep), the last feed and how long ago, the next nursing side, the last diaper, the last sleep, and the baby's age. Answers most questions in one call.",
      inputSchema: z.object({ baby: babyArg, timeZone: zoneArg }),
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const entries = (await household.assistantEntries(s.baby.id, now - STATUS_DAYS * DAY, now + SLACK_MS)) ?? [];
      return ok({
        ...status(entries, s.baby, s.zone, now, connection.user),
        ...(s.babies.length > 1 ? { otherBabies: s.babies.filter((b) => b !== s.baby).map((b) => b.name) } : {}),
      });
    },
  );

  server.registerTool(
    'list_entries',
    {
      title: 'List entries',
      description:
        'Entries newest first, between two times (default: the last 24 hours), optionally of some kinds only. Growth measurements, medicines, temperatures and questions for the doctor are entries too. At most 200 per call; narrow the range for more.',
      inputSchema: z.object({
        from: z.string().max(40).optional().describe('Start, ISO 8601. Default: 24 hours ago.'),
        to: z.string().max(40).optional().describe('End, ISO 8601. Default: now.'),
        kinds: z
          .array(
            z.enum([
              'nursing',
              'bottle',
              'diaper',
              'sleep',
              'pump',
              'solids',
              'medicine',
              'temperature',
              'growth',
              'tummyTime',
              'bath',
              'potty',
              'question',
              'vaccine',
              'other',
            ]),
          )
          .max(15)
          .optional(),
        baby: babyArg,
        timeZone: zoneArg,
      }),
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const from = args.from === undefined ? now - DAY : parseTime(args.from, s.zone);
      const to = args.to === undefined ? now + SLACK_MS : parseTime(args.to, s.zone);
      if (from === undefined || to === undefined) return fail('Use ISO 8601 times for from and to.');
      const kinds = args.kinds?.map((k) => (k === 'nursing' ? 'feed' : k));
      const all = (await household.assistantEntries(s.baby.id, from, to)) ?? [];
      const matching = kinds ? all.filter((e) => kinds.includes(e.kind)) : all;
      return ok({
        baby: s.baby.name,
        timeZone: s.zone,
        from: new Date(from).toISOString(),
        to: new Date(to).toISOString(),
        count: matching.length,
        ...(matching.length > MAX_ENTRIES ? { truncated: `Only the newest ${MAX_ENTRIES} shown.` } : {}),
        entries: matching.slice(0, MAX_ENTRIES).map((e) => describe(e, s.zone, now, connection.user)),
      });
    },
  );

  server.registerTool(
    'get_summary',
    {
      title: 'Daily totals',
      description: `Totals per day (feeds, nursing minutes per side, bottles and mL, pumped mL, wet and dirty diapers, sleep minutes and longest stretch, solids, tummy time) and the average per logged day, from one day to another (yyyy-mm-dd, both included, at most ${MAX_SUMMARY_DAYS} days). Days with nothing logged are marked, not counted as zero. Compare like with like: same number of days.`,
      inputSchema: z.object({
        from: z.string().max(10).describe('First day, yyyy-mm-dd.'),
        to: z.string().max(10).optional().describe('Last day, yyyy-mm-dd. Default: today.'),
        baby: babyArg,
        timeZone: zoneArg,
      }),
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const to = args.to ?? dayIn(now, s.zone);
      if (!isDay(args.from) || !isDay(to) || args.from > to)
        return fail('from and to are days, yyyy-mm-dd, from first.');
      const start = startOfDayIn(args.from, s.zone);
      const end = startOfDayIn(nextDay(to), s.zone);
      if (end - start > MAX_SUMMARY_DAYS * DAY + 2 * 3600_000)
        return fail(`At most ${MAX_SUMMARY_DAYS} days per call.`);
      // From a day earlier: a sleep or feed that began before `from` still counts its minutes after midnight.
      const entries = (await household.assistantEntries(s.baby.id, start - DAY, end)) ?? [];
      return ok({ baby: s.baby.name, ...summary(entries, args.from, to, s.zone, now) });
    },
  );

  server.registerTool(
    'log_entry',
    {
      title: 'Log an entry',
      description:
        'Adds an entry as the parent who connected you: it shows on every phone in the household at once. Leave time out for something happening now. For a feed or sleep that is still going, use start_timer instead. Amounts in metric (convert ounces, pounds, inches, °F). Fill only the fields the kind uses.',
      inputSchema: logShape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (args) => {
      if (!canLog) return readOnly();
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const built = buildEntry(args, s.zone, now);
      if ('error' in built) return fail(built.error);
      const result = await household.assistantLog(
        connection.connection,
        connection.user,
        s.baby.id,
        built.entry,
        { live: built.live, zone: s.zone },
        now,
      );
      if ('error' in result) return fail(result.error);
      return ok({ logged: describe(built.entry, s.zone, now, connection.user), undo: 'undo_entry with this id' });
    },
  );

  server.registerTool(
    'start_timer',
    {
      title: 'Start nursing or a sleep',
      description:
        "Starts a timer, as Today's buttons do: nursing on a side (or switches a running feed to the other side), or a sleep. Starting a feed ends a running sleep. Leave side out to use the suggested next side.",
      inputSchema: z.object({
        timer: z.enum(['nursing', 'sleep']),
        side: z.enum(SIDES).optional().describe('Nursing: which side. Default: the next side Sprig suggests.'),
        baby: babyArg,
        timeZone: zoneArg,
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      if (!canLog) return readOnly();
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      let side = args.side;
      if (args.timer === 'nursing' && !side) {
        const st = status(
          (await household.assistantEntries(s.baby.id, now - STATUS_DAYS * DAY, now + SLACK_MS)) ?? [],
          s.baby,
          s.zone,
          now,
          connection.user,
        );
        side = st.nextNursingSide as 'left' | 'right';
      }
      const timer = args.timer === 'nursing' ? { kind: 'nursing' as const, side: side! } : { kind: 'sleep' as const };
      const result = await household.assistantStart(
        connection.connection,
        connection.user,
        s.baby.id,
        timer,
        s.zone,
        now,
      );
      if ('error' in result) return fail(result.error);
      const said =
        args.timer === 'sleep'
          ? 'Sleep started.'
          : result.already
            ? `Already nursing on the ${side}.`
            : result.switched
              ? `Switched to the ${side}.`
              : `Nursing started on the ${side}.`;
      return ok({ result: said, id: result.id, at: new Date(now).toISOString() });
    },
  );

  server.registerTool(
    'stop_timer',
    {
      title: 'Finish nursing or a sleep',
      description: 'Ends the running feed (Done) or sleep (Woke up), whoever started it.',
      inputSchema: z.object({ timer: z.enum(['nursing', 'sleep']), baby: babyArg, timeZone: zoneArg }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      if (!canLog) return readOnly();
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const result = await household.assistantStop(s.baby.id, args.timer, now);
      if ('error' in result) return fail(result.error);
      return ok({ finished: describe(result.entry, s.zone, now, connection.user) });
    },
  );

  server.registerTool(
    'undo_entry',
    {
      title: 'Undo an entry you logged',
      description:
        'Deletes an entry this connection logged in the last 48 hours, to fix a mistake (then log it again correctly). Entries anyone else logged can only be changed in the app.',
      inputSchema: z.object({
        id: z.string().max(40).describe('The id log_entry or start_timer returned.'),
        baby: babyArg,
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    async (args) => {
      if (!canLog) return readOnly();
      const s = await scope(args);
      if ('error' in s) return fail(s.error!);
      const result = await household.assistantUndo(connection.connection, s.baby.id, args.id.toLowerCase(), now);
      if ('error' in result) return fail(result.error);
      return ok({ undone: args.id });
    },
  );

  return server;
}
