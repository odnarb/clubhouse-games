import { useLayoutEffect } from "react";
import { getWorld, openTab } from "../online/world";
import { AppShell } from "./AppShell";

export default function OfflineLodge({ openLodgeOnEntry }: { openLodgeOnEntry: boolean }) {
  useLayoutEffect(() => {
    const { nav } = getWorld();
    if (openLodgeOnEntry && (nav.tab !== "lodge" || nav.stack.length)) openTab("lodge");
  }, [openLodgeOnEntry]);
  return <div className="fs-stage" style={{ height: "var(--app-height)" }}><AppShell framed={false} /></div>;
}
