import type { Instrumentation } from "next";

/**
 * Server instrumentation. Node runtime only. Step 7: an OTLP exporter is registered only when
 * OTEL_ENABLED=true and OTEL_EXPORTER_OTLP_ENDPOINT is set; Next.js then emits its own spans to it.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logServerStartup } = await import("./lib/observability/startup.server");
    logServerStartup();
    const { startTelemetry } = await import("./lib/observability/tracing/otel.server");
    await startTelemetry();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logUnhandledRequestError } = await import("./lib/observability/startup.server");
    logUnhandledRequestError(error, request, context);
  }
};
