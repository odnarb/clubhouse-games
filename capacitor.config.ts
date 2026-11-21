import type { CapacitorConfig } from "@capacitor/cli";
import { privateLanOrigin } from "./src/mvp/config";

// Deliberately separate local-test package. Normal builds always bundle their assets.
const localServer = process.env.TABLE121_LOCAL_SERVER_URL;
let localUrl: URL | undefined;
if (localServer) {
  const origin = privateLanOrigin(localServer);
  if (!origin) {
    throw new Error(
      "Local Android builds require a private IPv4 server origin without credentials or a path.",
    );
  }
  localUrl = new URL(origin);
}

const config: CapacitorConfig = {
  appId: "com.table121.cribbage",
  appName: "Table121",
  webDir: "dist",
  android: {
    backgroundColor: "#0e0d0c",
  },
  server: {
    hostname: "localhost",
    androidScheme: "https",
    ...(localUrl ? { url: localUrl.origin, cleartext: localUrl.protocol === "http:" } : {}),
  },
  plugins: {
    SystemBars: {
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      style: "DARK",
    },
  },
};

export default config;
