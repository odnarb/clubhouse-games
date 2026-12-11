import { useEffect, useState } from "react";
import { failureMessage } from "./api";
import { checkClubhouseUpdate, installClubhouseUpdate, type InstallStatus, type UpdateCheck } from "./local-server";
import { ClubDialog, ErrorNotice } from "./ui";
import { UpdateAlertSettings } from "./club-alerts";

function buildLabel(version: string, code: number) {
  return `${version.replace(/-mvp$/, "")} (build ${code})`;
}

export function UpdateDialog({ connected, onConnect, onClose, initial }: {
  connected: boolean; onConnect: () => void; onClose: () => void; initial?: UpdateCheck;
}) {
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<UpdateCheck | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [install, setInstall] = useState<"idle" | "installing" | InstallStatus>("idle");
  useEffect(() => {
    if (!connected || (initial && attempt === 0)) return;
    let active = true;
    void checkClubhouseUpdate().then(result => {
      if (active) setChecked(result);
    }).catch(failure => {
      if (active) setError(failureMessage(failure));
    });
    return () => { active = false; };
  }, [connected, attempt, initial]);

  const checkAgain = () => {
    setChecked(null);
    setError(null);
    setInstall("idle");
    setAttempt(previous => previous + 1);
  };
  const latest = checked?.latest;
  const available = Boolean(checked && latest && latest.versionCode > checked.installedCode);
  const installUpdate = async () => {
    if (!latest || !available || install === "installing") return;
    setError(null);
    setInstall("installing");
    try {
      const result = await installClubhouseUpdate(latest);
      setInstall(result.status);
    } catch (failure) {
      setError(failureMessage(failure));
      setInstall("idle");
    }
  };

  return <ClubDialog title={initial ? "ClubHouse update available" : "App updates"} onClose={onClose}>
    <div className="club-update-content">
      {!connected ? <>
        <p>Enter your clubhouse’s Wi-Fi address to check for updates.</p>
        <button type="button" className="fs-btn" onClick={onConnect}>Set clubhouse address</button>
      </> : <>
        {checked && <p>Installed: {buildLabel(checked.installedVersion, checked.installedCode)}</p>}
        <div role="status" aria-atomic="true">
          {!checked && !error && "Checking your clubhouse…"}
          {checked && !latest && "Your clubhouse hasn’t published an Android build yet."}
          {checked && latest && latest.versionCode < checked.installedCode && "Your phone already has a newer build than the clubhouse."}
          {checked && latest && latest.versionCode === checked.installedCode && "You’re up to date."}
          {available && latest && <><strong>Version {buildLabel(latest.version, latest.versionCode)} is available.</strong>
            <p>{(latest.bytes / 1024 / 1024).toFixed(1)} MB · Compiled {new Date(latest.builtAt).toLocaleDateString()}</p>
          </>}
          {install === "installing" && <p>Preparing the update. Android will ask you to confirm.</p>}
          {install === "permission-required" && <p>Turn on “Allow from this source” for ClubHouse in Android Settings, then return here and tap Continue installation.</p>}
          {install === "installer-opened" && <p>Confirm the update in the Android installer.</p>}
        </div>
        <ErrorNotice message={error} />
        {available && !error && <button type="button" className="fs-btn" disabled={install === "installing"} onClick={() => void installUpdate()}>
          {install === "installing" ? "Preparing…" : install === "permission-required" ? "Continue installation" : install === "installer-opened" ? "Open installer again" : "Install update"}
        </button>}
        {initial && install !== "installing" && <button type="button" className="club-text-button" onClick={onClose}>Later</button>}
        {(!initial || error) && (checked || error) && install !== "installing" && <button type="button" className="club-text-button" onClick={checkAgain}>
          Check again
        </button>}
        {install === "idle" && <UpdateAlertSettings />}
      </>}
    </div>
  </ClubDialog>;
}
