import { Events, makeSchema, Schema, State } from "@livestore/livestore";

// Read model: one row per log entry, rebuilt from the event log.
export const tables = {
	entries: State.SQLite.table({
		name: "entries",
		columns: {
			id: State.SQLite.text({ primaryKey: true }),
			kind: State.SQLite.text(),
			at: State.SQLite.integer(),
			pee: State.SQLite.boolean({ default: false }),
			poop: State.SQLite.boolean({ default: false }),
			segments: State.SQLite.text({ default: "[]" }),
			note: State.SQLite.text({ default: "" }),
			deletedAt: State.SQLite.integer({ nullable: true }),
		},
	}),
};

const Fields = {
	pee: Schema.optional(Schema.Boolean),
	poop: Schema.optional(Schema.Boolean),
	segments: Schema.optional(Schema.String),
	note: Schema.optional(Schema.String),
};

export const events = {
	entryLogged: Events.synced({
		name: "v1.EntryLogged",
		schema: Schema.Struct({ id: Schema.String, kind: Schema.String, at: Schema.Number, ...Fields }),
	}),
	entryEdited: Events.synced({ name: "v1.EntryEdited", schema: Schema.Struct({ id: Schema.String, ...Fields }) }),
	entryDeleted: Events.synced({ name: "v1.EntryDeleted", schema: Schema.Struct({ id: Schema.String, deletedAt: Schema.Number }) }),
};

const materializers = State.SQLite.materializers(events, {
	"v1.EntryLogged": (entry) => tables.entries.insert(entry).onConflict("id", "ignore"),
	"v1.EntryEdited": ({ id, ...fields }) => tables.entries.update(fields).where({ id }),
	"v1.EntryDeleted": ({ id, deletedAt }) => tables.entries.update({ deletedAt }).where({ id }),
});

export const schema = makeSchema({ events, state: State.SQLite.makeState({ tables, materializers }) });
