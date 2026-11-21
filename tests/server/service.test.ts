import { MemoryStore } from "../../server/store";
import { registerConformance } from "./conformance";
registerConformance("memory", async () => new MemoryStore());
