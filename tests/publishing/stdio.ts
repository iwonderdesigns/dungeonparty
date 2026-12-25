import { bridge } from "../../scripts/mcp-bridge";
await bridge(process.env.TEST_ORIGIN!, async () => process.env.TEST_AGENT!);
