import { afterEach, describe, expect, it, vi } from "vitest";

import { parseServerEnv } from "@/server/config/env-schema";

const start = vi.fn();
vi.mock("@opentelemetry/sdk-node", () => ({
  NodeSDK: vi.fn(function NodeSDK(this: { start: typeof start }) {
    this.start = start;
  }),
}));

const serverEnv = vi.fn();
vi.mock("@/server/config/env", () => ({ getServerEnv: () => serverEnv() }));

describe("webapp telemetry (step 7)", () => {
  afterEach(() => {
    vi.resetModules();
    start.mockReset();
  });

  it("reads the OTLP endpoint and keeps it empty by default", () => {
    expect(parseServerEnv({ NODE_ENV: "development" }).otlpEndpoint).toBeUndefined();
    expect(
      parseServerEnv({ NODE_ENV: "development", OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318" }).otlpEndpoint,
    ).toBe("http://collector:4318");
  });

  it("exports nothing unless both the flag and the endpoint are set", async () => {
    const { startTelemetry } = await import("@/lib/observability/tracing/otel.server");
    serverEnv.mockReturnValue(parseServerEnv({ NODE_ENV: "development", OTEL_ENABLED: "true" }));
    expect(await startTelemetry()).toBe(false);
    serverEnv.mockReturnValue(
      parseServerEnv({ NODE_ENV: "development", OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318" }),
    );
    expect(await startTelemetry()).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it("starts once when enabled with an endpoint", async () => {
    const { startTelemetry } = await import("@/lib/observability/tracing/otel.server");
    serverEnv.mockReturnValue(
      parseServerEnv({
        NODE_ENV: "development",
        OTEL_ENABLED: "true",
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318/",
      }),
    );
    expect(await startTelemetry()).toBe(true);
    expect(await startTelemetry()).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("sends the common tags", async () => {
    const { telemetryAttributes } = await import("@/lib/observability/tracing/otel.server");
    expect(telemetryAttributes("escalia-webapp", "staging", "1.2.3")).toEqual({
      "service.name": "escalia-webapp",
      "service.namespace": "escalia",
      "service.version": "1.2.3",
      "deployment.environment.name": "staging",
      application: "escalia-webapp",
      environment: "staging",
    });
  });
});
