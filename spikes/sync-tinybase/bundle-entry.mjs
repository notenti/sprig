// What the phone app would import, for a bundle size check:
// esbuild bundle-entry.mjs --bundle --minify --format=esm --platform=neutral --conditions=react-native,import
//   --external:expo-sqlite --external:react-native --external:expo --external:"node:*"
import { openDatabaseSync } from "expo-sqlite";
import { createMergeableStore } from "tinybase";
import { createExpoSqlitePersister } from "tinybase/persisters/persister-expo-sqlite";
import { createWsSynchronizer } from "tinybase/synchronizers/synchronizer-ws-client";

const store = createMergeableStore();
await createExpoSqlitePersister(store, openDatabaseSync("sprig.db"), "sprig").startAutoPersisting();
await (await createWsSynchronizer(store, new WebSocket("wss://example.invalid"))).startSync();
store.setRow("entries", "x", { kind: "diaper", at: 0 });
console.log(store.getTables());
