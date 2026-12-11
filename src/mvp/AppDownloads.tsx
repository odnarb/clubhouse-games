import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import QRCode from "qrcode";
import { privateLanHost } from "./config";

type Build = {
  url: string;
  version: string;
  versionCode?: number;
  bytes: number;
  sha256: string;
  builtAt: string;
};
const apkPath = "/downloads/Table121.apk";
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
  const { build } = useAndroidBuild();
  if (Capacitor.isNativePlatform()) return null;
  return (
    <a className="app-download-teaser" href="/download">
      <PhoneIcon />
      <span>
        <strong>Get ClubHouse for Android</strong>
        <small>{build ? <BuildTime build={build} /> : "Phones and tablets · Android 12+"}</small>
      </span>
      <span aria-hidden="true">→</span>
    </a>
  );
}

function BuildTime({ build }: { build: Build }) {
  const when = new Date(build.builtAt);
  return <time dateTime={build.builtAt}>Compiled {when.toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  })}</time>;
}

function useAndroidBuild() {
  const [build, setBuild] = useState<Build | null>(null);
  const [loading, setLoading] = useState(localPage);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!localPage) return;
    const refresh = () => { if (!document.hidden) setAttempt(value => value + 1); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  useEffect(() => {
    if (!localPage) return;
    const controller = new AbortController();
    setError(null);
    fetch("/downloads/latest.json", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Downloads are temporarily unavailable.");
        const result = await response.json();
        if (!Array.isArray(result.builds))
          throw new Error("Downloads are temporarily unavailable.");
        const current = result.builds.find((item: Build | null) =>
          item?.url === apkPath && typeof item.version === "string" &&
          Number.isSafeInteger(item.bytes) && item.bytes > 0 &&
          Number.isFinite(Date.parse(item.builtAt)) && /^[a-f0-9]{64}$/.test(item.sha256),
        );
        if (!controller.signal.aborted) setBuild(current ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBuild(null);
          setError("The download server could not be reached. Try again.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  return { build, loading, error, retry: () => { setLoading(true); setAttempt(value => value + 1); } };
}

export function AppDownloads({ standalone = false }: { standalone?: boolean }) {
  const { build, loading, error, retry } = useAndroidBuild();
  const [qr, setQr] = useState<{ href: string; image: string } | null>(null);
  const [qrError, setQrError] = useState(false);
  const href = build
    ? new URL(build.url, location.origin).href
    : storePublished
      ? storeUrl!
      : null;
  useEffect(() => {
    let active = true;
    setQrError(false);
    if (href)
      void QRCode.toDataURL(href, {
        errorCorrectionLevel: "M",
        margin: 4,
        width: 264,
        color: { dark: "#14251aff", light: "#ffffffff" },
      })
        .then((value) => {
          if (active) setQr({ href, image: value });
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
          ClubHouse for Android
        </h2>
        {loading ? (
          <p role="status">Checking the latest Android build…</p>
        ) : error ? (
          <div role="alert">
            <p>{error}</p>
            <button className="club-text-button" onClick={retry}>
              Try again
            </button>
          </div>
        ) : build ? (
          <>
            <a className="fs-btn app-download-primary" href={build.url} download>
              <DownloadIcon />
              Download APK
            </a>
            <p className="app-build-meta">
              {build.version.replace("-mvp", "")}{build.versionCode && ` (build ${build.versionCode})`} · {(build.bytes / 1024 / 1024).toFixed(1)} MB
              · Android 12+
              <br /><BuildTime build={build} />
            </p>
            <p className="app-download-condition">
              Play Table 121 cribbage and Brasswick Poker with friends on Wi-Fi or against bots offline.
            </p>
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
        </div>
        {standalone && (
          <div className="app-download-links">
            <a href="/clubhouse">Choose a game in this browser</a>
            <a href="/membership">Explore Club Plus &amp; Pro</a>
          </div>
        )}
      </div>
      <aside className="app-qr-panel" aria-label="Download on another device">
        <h3>Scan with your phone</h3>
        {qr && qr.href === href ? (
          <a
            href={qr.href}
            className="app-qr-link"
            aria-label={build ? "Download ClubHouse for Android" : "Get ClubHouse on Google Play"}
          >
            <img src={qr.image} width="264" height="264" alt="QR code for the Android download" />
          </a>
        ) : (
          <div className="app-qr-placeholder">
            <PhoneIcon />
            <p>
              {loading
                ? "Preparing your download…"
                : qrError
                  ? "The QR code couldn’t load."
                  : "The QR code will appear when the app is available."}
            </p>
          </div>
        )}
        {localPage && <p>Use the same Wi-Fi as this computer.</p>}
        {href && (
          <a className="app-qr-address" href={href}>
            {href.replace(/^https?:\/\//, "")}
          </a>
        )}
      </aside>
      {standalone && build && (
        <details className="app-install-help">
          <summary>Installation help</summary>
          <ol>
            <li>Download the APK on your Android phone or tablet.</li>
            <li>
              Open it from Downloads. If Android asks, allow this browser or Files app to install
              it.
            </li>
            <li>
              Choose Install or Update. Open ClubHouse and pick Table 121 Cribbage or Brasswick Poker.
            </li>
          </ol>
          <p>Keep this computer awake for Wi-Fi games. For solo play, choose Play offline in poker or turn on Offline mode in cribbage settings.</p>
          <p className="app-apk-hash">SHA-256: {build.sha256}</p>
        </details>
      )}
    </section>
  );
}

export function AppDownloadPage() {
  return (
    <main className="club-app app-download-page">
      <header>
        <a href="/clubhouse" aria-label="ClubHouse game chooser">
          Club<span>House</span>
        </a>
        <span>Android · Phone &amp; tablet</span>
      </header>
      <AppDownloads standalone />
    </main>
  );
}
