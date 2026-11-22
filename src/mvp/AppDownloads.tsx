import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import QRCode from "qrcode";
import { privateLanHost } from "./config";
import "./app-downloads.css";

type Build = {
  url: string;
  version: string;
  bytes: number;
  sha256: string;
  builtAt: string;
  localServerUrl: string | null;
  localRuntime?: "bundled";
};
const storeSetting = String(import.meta.env.VITE_PLAY_STORE_URL ?? "");
const storeUrl =
  /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.table121\.cribbage(?:&[^#]*)?$/.test(
    storeSetting,
  )
    ? storeSetting
    : null;
const storePublished = import.meta.env.VITE_PLAY_STORE_PUBLISHED === "true" && Boolean(storeUrl);
const localPage =
  import.meta.env.DEV &&
  import.meta.env.VITE_DEV_LAN === "true" &&
  privateLanHost(location.hostname);

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M10 5h4M10 19h4" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
    </svg>
  );
}

export function AppDownloadTeaser() {
  if (Capacitor.isNativePlatform()) return null;
  return (
    <a className="app-download-teaser" href="/download">
      <PhoneIcon />
      <span>
        <strong>Your next game, in your hand.</strong>
        <small>Get Table121 for Android phones and tablets</small>
      </span>
      <span aria-hidden="true">→</span>
    </a>
  );
}

export function AppDownloads({ standalone = false }: { standalone?: boolean }) {
  const [builds, setBuilds] = useState<Build[]>([]);
  const [loading, setLoading] = useState(localPage);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [qr, setQr] = useState("");
  const [qrError, setQrError] = useState(false);
  useEffect(() => {
    if (!localPage) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch("/downloads/latest.json", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Downloads are temporarily unavailable.");
        const result = await response.json();
        if (!Array.isArray(result.builds))
          throw new Error("Downloads are temporarily unavailable.");
        setBuilds(
          result.builds.filter(
            (build: Build) =>
              ["/downloads/Table121-Local.apk", "/downloads/Table121-Offline.apk"].includes(
                build.url,
              ) &&
              typeof build.bytes === "number" &&
              /^[a-f0-9]{64}$/.test(build.sha256),
          ),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("The download server could not be reached. Try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const local = builds.find(
    (build) =>
      build.url === "/downloads/Table121-Local.apk" &&
      (build.localRuntime === "bundled" || build.localServerUrl === location.origin),
  );
  const offline = builds.find((build) => build.url === "/downloads/Table121-Offline.apk");
  const primary = local ?? offline;
  const href = primary
    ? new URL(primary.url, location.origin).href
    : storePublished
      ? storeUrl!
      : null;
  useEffect(() => {
    let active = true;
    setQr("");
    setQrError(false);
    if (href)
      void QRCode.toDataURL(href, {
        errorCorrectionLevel: "M",
        margin: 4,
        width: 264,
        color: { dark: "#14251aff", light: "#ffffffff" },
      })
        .then((value) => {
          if (active) setQr(value);
        })
        .catch(() => {
          if (active) setQrError(true);
        });
    return () => {
      active = false;
    };
  }, [href]);
  if (Capacitor.isNativePlatform()) return null;
  return (
    <section
      className={`app-download ${standalone ? "is-standalone" : ""}`}
      aria-labelledby="app-download-title"
    >
      <div className="app-download-copy">
        <h2 id="app-download-title">
          Take your seat
          <br />
          on Android.
        </h2>
        <p className="app-download-intro">
          The wooden board. A familiar hand of cards. Your clubhouse, on your phone or tablet.
        </p>
        {loading ? (
          <p role="status">Checking the latest Android build…</p>
        ) : error ? (
          <div role="alert">
            <p>{error}</p>
            <button className="club-text-button" onClick={() => setAttempt((value) => value + 1)}>
              Retry downloads
            </button>
          </div>
        ) : primary ? (
          <>
            <a className="fs-btn app-download-primary" href={primary.url} download>
              <DownloadIcon />
              {local ? "Download Android app" : "Download offline practice"}
            </a>
            <p className="app-build-meta">
              {primary.version.replace("-mvp", "")} · {(primary.bytes / 1024 / 1024).toFixed(1)} MB
              · Android 12+
            </p>
            <p className="app-download-condition">
              {local
                ? local.localRuntime === "bundled"
                  ? "Offline practice and local multiplayer in one app. Keep this PC awake and use the same Wi-Fi for connected games."
                  : "Local test edition. Keep this PC running and connect your phone or tablet to the same Wi-Fi."
                : "Standalone practice edition. Play the bot offline; connected accounts are not configured in this build."}
            </p>
            {local && offline && (
              <a className="app-secondary-download" href={offline.url} download>
                Prefer standalone offline practice? Download that APK
              </a>
            )}
          </>
        ) : (
          <p className="app-download-condition">
            {localPage
              ? "The Android build is being prepared. You can continue in the browser below."
              : "Android downloads will open when the app is published."}
          </p>
        )}
        <div className="app-store-row">
          {storePublished ? (
            <a className="app-store-button" href={storeUrl!} target="_blank" rel="noreferrer">
              <PhoneIcon />
              <span>
                Download on<strong>Google Play</strong>
              </span>
            </a>
          ) : (
            <div
              className="app-store-button is-unavailable"
              role="group"
              aria-label="Google Play, coming soon"
            >
              <PhoneIcon />
              <span>
                Coming soon to<strong>Google Play</strong>
              </span>
            </div>
          )}
          {!storePublished && (
            <p>
              Not published on Google Play yet.
              <br />
              Use the local APK while we test.
            </p>
          )}
        </div>
        {standalone && (
          <div className="app-download-links">
            <a href="/">Continue in this browser</a>
            <a href="/membership">Explore Club Plus &amp; Pro</a>
          </div>
        )}
      </div>
      <aside className="app-qr-panel" aria-label="Download on another device">
        <h3>Scan. Download. Pull up a chair.</h3>
        {qr ? (
          <a
            href={href!}
            className="app-qr-link"
            aria-label="Download the APK shown in this QR code"
          >
            <img src={qr} width="264" height="264" alt="QR code for the Android download" />
          </a>
        ) : (
          <div className="app-qr-placeholder">
            <PhoneIcon />
            <p>
              {loading
                ? "Preparing your download…"
                : qrError
                  ? "Use the download button instead."
                  : "Your download QR code will appear here when a build is available."}
            </p>
          </div>
        )}
        <p>
          Open your phone’s camera and point it at the code.
          {localPage ? " Both devices need the same Wi-Fi." : ""}
        </p>
        {href && (
          <a className="app-qr-address" href={href}>
            {href.replace(/^https?:\/\//, "")}
          </a>
        )}
      </aside>
      {standalone && primary && (
        <details className="app-install-help">
          <summary>Installing the local test app</summary>
          <ol>
            <li>Download the APK on your Android phone or tablet.</li>
            <li>
              Open it from Downloads. If Android asks, allow this browser or Files app to install
              it.
            </li>
            <li>
              Choose Install or Update, then open Table121.{" "}
              {local
                ? local.localRuntime === "bundled"
                  ? `Open Local server and connect to ${location.origin}, then choose a local player name. Reuse it to return to your saved games.`
                  : "Choose a local player name; reuse it to return to your saved games."
                : "Choose offline practice to play."}
            </li>
          </ol>
          <p>
            The local and offline editions update the same app. You can switch by installing the
            other APK. Local player names are test identities, not password-protected accounts.
          </p>
          {local?.localRuntime === "bundled" && (
            <p>
              The app opens even when the computer is off. Choose offline practice, or reconnect
              when your server is available. If the PC’s address changes, update Local server in the
              app.
            </p>
          )}
          <p className="app-apk-hash">SHA-256: {primary.sha256}</p>
        </details>
      )}
    </section>
  );
}

export function AppDownloadPage() {
  return (
    <main className="club-app app-download-page">
      <header>
        <a href="/" aria-label="Table121 clubhouse">
          Table<span>121</span>
        </a>
        <span>Android · Phone &amp; tablet</span>
      </header>
      <AppDownloads standalone />
    </main>
  );
}
