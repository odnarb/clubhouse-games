import { lastItem } from "../last-item";
import { useWorld } from "../online/world";
import { AppShell } from "./AppShell";

export default function PracticeView({ onExit }: { onExit: () => void }) {
  const world = useWorld();
  const atTable = lastItem(world.nav.stack)?.kind === "table";
  return (
    <div className="club-practice" aria-label="Offline practice">
      {!atTable && (
        <div className="club-practice-bar">
          <button onClick={onExit}>‹ Online clubhouse</button>
          <span>Offline practice</span>
        </div>
      )}
      <div className="fs-stage">
        <AppShell framed={false} />
      </div>
    </div>
  );
}
