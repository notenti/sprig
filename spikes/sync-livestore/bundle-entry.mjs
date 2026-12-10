// What the phone app would import, for a bundle size check. Needs the Expo adapter, whose peers clash:
// npm i --no-save --legacy-peer-deps @livestore/adapter-expo@0.5.1 (then npm install to restore), and
// esbuild bundle-entry.mjs --bundle --minify --format=esm --platform=neutral --conditions=react-native,import
//   --external:expo-sqlite --external:expo-application --external:react-native --external:expo --external:"node:*"
import { makePersistedAdapter } from "@livestore/adapter-expo";
import { createStorePromise, queryDb } from "@livestore/livestore";
import { makeWsSync } from "@livestore/sync-cf/client";
import { events, schema, tables } from "./schema.mjs";

const adapter = makePersistedAdapter({ sync: { backend: makeWsSync({ url: "wss://example.invalid" }) } });
const store = await createStorePromise({ schema, adapter, storeId: "h" });
store.commit(events.entryLogged({ id: "x", kind: "diaper", at: 0 }));
console.log(store.query(queryDb(tables.entries)));
