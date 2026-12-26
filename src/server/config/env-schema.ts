import { z } from "zod";

/**
 * Pure environment schema (no `server-only` import) so it can be unit-tested.
 * Runtime access goes through `getServerEnv()` in `env.ts`.
 */

export const APP_ENVIRONMENTS = ["local", "development", "test", "staging", "production"] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

/** Legacy allowlist kept for documentation; runtime demo uses `resolveDemoModeEnabled`. */
export const DEMO_ALLOWED_ENVIRONMENTS: readonly AppEnvironment[] = ["local", "development", "test", "staging"];

export const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const emptyToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const booleanFlag = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
);

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_ENV: z.preprocess(emptyToUndefined, z.enum(APP_ENVIRONMENTS).optional()),
  DEMO_MODE_ENABLED: booleanFlag,
  DEMO_SESSION_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  LOG_LEVEL: z.preprocess(emptyToUndefined, z.enum(LOG_LEVELS).optional()),
  LOG_FORMAT: z.preprocess(emptyToUndefined, z.enum(["pretty", "json"]).optional()),
  CLIENT_LOG_LEVEL: z.preprocess(emptyToUndefined, z.enum(LOG_LEVELS).default("warn")),
  NEXT_PUBLIC_CLIENT_LOGGING_ENABLED: booleanFlag,
  OTEL_ENABLED: booleanFlag,
  OTEL_SERVICE_NAME: z.preprocess(emptyToUndefined, z.string().min(1).default("escalia-webapp")),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
  ESCALIA_BFF_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  ESCALIA_SIGN_IN: z.preprocess(emptyToUndefined, z.enum(["tisseria"]).optional()),
  SESSION_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  BFF_IMPORT_UPLOAD_TIMEOUT_MS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(100).max(120_000).default(35_000),
  ),
  BFF_UPSTREAM_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(100).max(60_000).default(5000)),
});

export interface ServerEnv {
  nodeEnv: "development" | "production" | "test";
  appEnv: AppEnvironment;
  isProduction: boolean;
  /**
   * Cookies set by the webapp carry `Secure`: every production build except APP_ENV=test, which serves a production
   * build over plain http://localhost (e2e stack), where WebKit drops `Secure` cookies.
   */
  secureCookies: boolean;
  /** Demo fixtures and entry: on by default except real production; opt out with DEMO_MODE_ENABLED=false. */
  demoModeEnabled: boolean;
  demoSessionSecret: string | undefined;
  logLevel: LogLevel;
  logFormat: "pretty" | "json";
  clientLogLevel: LogLevel;
  clientLoggingEnabled: boolean;
  otelEnabled: boolean;
  /** Base URL of the OTLP collector (traces and metrics go to `/v1/traces` and `/v1/metrics`). */
  otlpEndpoint?: string;
  serviceName: string;
  upstreamTimeoutMs: number;
  importUploadTimeoutMs: number;
  /** Base URL of escalia-bff. Without it, pages that need the real domain data say so instead of faking it. */
  bffBaseUrl: string | undefined;
  /**
   * Email and password sign-in on Escalia's own screens, through the BFF in Tisseria mode (ESCALIA_SIGN_IN=tisseria).
   * Needs the BFF; in production it also needs SESSION_SECRET, or the forms stay closed.
   */
  accountSignInEnabled: boolean;
  /** Signs the webapp's own account-session cookie. Required in production for account sign-in. */
  sessionSecret: string | undefined;
}

export class EnvironmentConfigError extends Error {
  readonly invalidVariables: string[];
  constructor(invalidVariables: string[], message: string) {
    super(message);
    this.name = "EnvironmentConfigError";
    this.invalidVariables = invalidVariables;
  }
}

/**
 * Parse and validate environment variables. Error messages list variable NAMES only, never values.
 * Self-hosted APP_ENV=production stays fail-closed; every Vercel deployment keeps demo on unless DEMO_MODE_ENABLED=false.
 */
function isVercelRuntime(source: Record<string, string | undefined>): boolean {
  return source.VERCEL === "1" || Boolean(source.VERCEL_ENV?.trim());
}

function resolveDemoModeEnabled(appEnv: AppEnvironment, source: Record<string, string | undefined>): boolean {
  const raw = source.DEMO_MODE_ENABLED?.trim().toLowerCase();
  if (raw === "false") return false;

  if (isVercelRuntime(source)) return true;

  if (appEnv === "production") return false;

  return true;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "unknown")))];
    throw new EnvironmentConfigError(names, `Invalid environment configuration: ${names.join(", ")}`);
  }

  const data = parsed.data;
  const appEnv: AppEnvironment = data.APP_ENV ?? (data.NODE_ENV === "production" ? "production" : "local");

  if (data.NODE_ENV === "production" && (appEnv === "local" || appEnv === "development")) {
    throw new EnvironmentConfigError(
      ["APP_ENV"],
      "Invalid environment configuration: APP_ENV=local|development is not allowed with NODE_ENV=production " +
        "(use APP_ENV=test to run a production build locally)",
    );
  }

  const isProduction = appEnv === "production";
  const isLocal = appEnv === "local";

  return {
    nodeEnv: data.NODE_ENV,
    appEnv,
    isProduction,
    secureCookies: data.NODE_ENV === "production" && appEnv !== "test",
    demoModeEnabled: resolveDemoModeEnabled(appEnv, source),
    demoSessionSecret: data.DEMO_SESSION_SECRET,
    logLevel: data.LOG_LEVEL ?? (isLocal ? "debug" : "info"),
    logFormat: data.LOG_FORMAT ?? (isLocal ? "pretty" : "json"),
    clientLogLevel: data.CLIENT_LOG_LEVEL,
    clientLoggingEnabled: data.NEXT_PUBLIC_CLIENT_LOGGING_ENABLED,
    otelEnabled: data.OTEL_ENABLED,
    serviceName: data.OTEL_SERVICE_NAME,
    otlpEndpoint: data.OTEL_EXPORTER_OTLP_ENDPOINT,
    upstreamTimeoutMs: data.BFF_UPSTREAM_TIMEOUT_MS,
    importUploadTimeoutMs: data.BFF_IMPORT_UPLOAD_TIMEOUT_MS,
    bffBaseUrl: data.ESCALIA_BFF_URL,
    accountSignInEnabled:
      data.ESCALIA_SIGN_IN === "tisseria" &&
      data.ESCALIA_BFF_URL !== undefined &&
      (!isProduction || data.SESSION_SECRET !== undefined),
    sessionSecret: data.SESSION_SECRET,
  };
}
