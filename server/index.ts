import { createApp } from "./app";
import { readConfig } from "./config";
import { FirestoreStore, MemoryStore } from "./store";

const config = readConfig();
const store = config.storageDriver === "memory" ? new MemoryStore() : new FirestoreStore();
const server = createApp(config, store).listen(config.port, config.host, () =>
  console.log(
    JSON.stringify({
      message: "Table121 API listening",
      port: config.port,
      storage: store.kind,
      auth: config.devAuth ? "development" : "auth0",
    }),
  ),
);
const stop = () => server.close(() => process.exit(0));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
