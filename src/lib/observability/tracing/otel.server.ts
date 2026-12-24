import "server-only";

import type { NodeSDK } from "@opentelemetry/sdk-node";

import { getAppMetadata } from "@/lib/app-metadata";
import { getServerEnv } from "@/server/config/env";

/** Seconds between metric exports; matches the core and BFF OTLP step. */
const METRIC_EXPORT_INTERVAL_MS = 60_000;

let started: NodeSDK | undefined;

/**
 * Step 7: OpenTelemetry export for the webapp server. Off unless OTEL_ENABLED=true and
 * OTEL_EXPORTER_OTLP_ENDPOINT is set, so nothing leaves the process until the Tisseria collector is
 * approved. When on, Next.js's own request and render spans and the `withSpan` spans go out as
 * traces, with the same common tags (application, environment, version) as the core and the BFF.
 * No request body, header, cookie or query string is recorded.
 */
export async function startTelemetry(): Promise<boolean> {
  const env = getServerEnv();
  if (!env.otelEnabled || !env.otlpEndpoint || started) return false;
  const [{ NodeSDK }, { OTLPTraceExporter }, { OTLPMetricExporter }, { PeriodicExportingMetricReader }, resources] =
    await Promise.all([
      import("@opentelemetry/sdk-node"),
      import("@opentelemetry/exporter-trace-otlp-http"),
      import("@opentelemetry/exporter-metrics-otlp-http"),
      import("@opentelemetry/sdk-metrics"),
      import("@opentelemetry/resources"),
    ]);
  const base = env.otlpEndpoint.replace(/\/+$/, "");
  const app = getAppMetadata();
  const sdk = new NodeSDK({
    resource: resources.resourceFromAttributes(telemetryAttributes(env.serviceName, env.appEnv, app.version)),
    traceExporter: new OTLPTraceExporter({ url: `${base}/v1/traces` }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${base}/v1/metrics` }),
        exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
      }),
    ],
    instrumentations: [],
  });
  sdk.start();
  started = sdk;
  return true;
}

/** The common tags every Escalia service sends (see escalia-specs metrics catalogue). */
export function telemetryAttributes(serviceName: string, environment: string, version: string) {
  return {
    "service.name": serviceName,
    "service.namespace": "escalia",
    "service.version": version,
    "deployment.environment.name": environment,
    application: serviceName,
    environment,
  };
}
