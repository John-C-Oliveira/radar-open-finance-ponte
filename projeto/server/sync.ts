import { rebuildMarketSnapshotFromPayloads, refreshMarketSnapshot } from "./openFinance";

const requested = process.argv[2];
const verticals = requested === "conta" || requested === "investimentos" ? [requested] as const : ["conta", "investimentos"] as const;

for (const vertical of verticals) {
  const result = process.env.OPENFINANCE_REBUILD_ONLY
    ? await rebuildMarketSnapshotFromPayloads(vertical)
    : await refreshMarketSnapshot(vertical, { rediscover: false });
  console.log(JSON.stringify({ vertical, cooldown: result.cooldown ?? false, message: result.message ?? null, source: result.meta.source, fetchedAt: result.meta.fetchedAt, endpoints: { discovered: result.meta.endpointsDiscovered ?? 0, succeeded: result.meta.endpointsSucceeded ?? 0, failed: result.meta.endpointsFailed ?? 0 } }));
}
