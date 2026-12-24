import "server-only";

import { createHash } from "crypto";
import { BlockList, isIP } from "node:net";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

type RateLimitOptions = {
  identifier: string;
  limit: number;
  namespace: string;
  windowMs: number;
};

type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
  resetAt: number;
};

/**
 * Raised when production rate limiting is requested without a shared backend
 * configured.
 */
class RateLimitConfigurationError extends Error {
  constructor(message = "Shared rate limiting is not configured.") {
    super(message);
    this.name = "RateLimitConfigurationError";
  }
}

declare global {
  var __appRateLimitStore: Map<string, RateLimitBucket> | undefined;
  var __appRateLimitLastPruneAt: number | undefined;
}

const rateLimitStore =
  globalThis.__appRateLimitStore ?? new Map<string, RateLimitBucket>();
globalThis.__appRateLimitStore = rateLimitStore;

/**
 * Builds the in-memory bucket key for a namespace and hashed identifier pair.
 */
function getStoreKey(namespace: string, identifier: string) {
  return `${namespace}:${identifier}`;
}

/**
 * Hashes potentially sensitive identifiers before they are used in caches,
 * logs, or third-party rate-limit backends.
 */
function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Removes expired in-memory buckets on a coarse interval to keep the local
 * development store bounded.
 */
function pruneExpiredBuckets(now: number) {
  const lastPruneAt = globalThis.__appRateLimitLastPruneAt ?? 0;
  if (now - lastPruneAt < 60_000) {
    return;
  }

  for (const [key, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }

  globalThis.__appRateLimitLastPruneAt = now;
}

const redisUrl =
  process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const redisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

const redis =
  redisUrl && redisToken
    ? new Redis({ url: redisUrl, token: redisToken })
    : null;

/**
 * Reports whether the current runtime should fail closed when shared rate
 * limiting is unavailable.
 */
function isProductionEnvironment() {
  return process.env.NODE_ENV === "production";
}

/**
 * Reports whether a shared Upstash/Redis rate-limit backend is configured.
 */
function hasSharedRateLimitBackend() {
  return redis !== null;
}

/**
 * Reports whether the app can enforce rate limiting in the current runtime,
 * either via the shared backend or via the local development fallback.
 */
export function hasAvailableRateLimitProtection() {
  return hasSharedRateLimitBackend() || !isProductionEnvironment();
}

/**
 * Reuse Upstash limiter instances for identical namespaces and windows instead
 * of rebuilding them on every request.
 */
const upstashRateLimiters = new Map<string, Ratelimit>();
const ratelimitCache = new Map<string, number>();

/**
 * Consumes one rate-limit token for the given namespace and identifier.
 * Uses the shared Upstash backend when configured, falls back to an in-memory
 * store during local development, and throws in production if no shared backend
 * is available so callers can fail closed.
 */
export async function consumeRateLimit({
  identifier,
  limit,
  namespace,
  windowMs,
}: RateLimitOptions): Promise<RateLimitResult> {
  const now = Date.now();

  if (redis) {
    const cacheKey = `${namespace}-${limit}-${windowMs}`;
    let upstashLimiter = upstashRateLimiters.get(cacheKey);

    if (!upstashLimiter) {
      upstashLimiter = new Ratelimit({
        redis,
        limiter: Ratelimit.fixedWindow(limit, `${windowMs} ms`),
        ephemeralCache: ratelimitCache,
        prefix: `ratelimit:${namespace}`,
      });
      upstashRateLimiters.set(cacheKey, upstashLimiter);
    }

    const { success, remaining, reset } =
      await upstashLimiter.limit(identifier);
    return {
      ok: success,
      remaining,
      retryAfterMs: Math.max(reset - now, 0),
      resetAt: reset,
    };
  }

  if (isProductionEnvironment()) {
    throw new RateLimitConfigurationError();
  }

  /**
   * Local development falls back to in-memory buckets when no shared backend is
   * configured.
   */
  pruneExpiredBuckets(now);
  const key = getStoreKey(namespace, identifier);
  const existingBucket = rateLimitStore.get(key);
  const activeBucket =
    existingBucket && existingBucket.resetAt > now
      ? existingBucket
      : { count: 0, resetAt: now + windowMs };

  if (activeBucket.count >= limit) {
    rateLimitStore.set(key, activeBucket);
    return {
      ok: false,
      remaining: 0,
      retryAfterMs: Math.max(activeBucket.resetAt - now, 0),
      resetAt: activeBucket.resetAt,
    };
  }

  activeBucket.count += 1;
  rateLimitStore.set(key, activeBucket);

  return {
    ok: true,
    remaining: Math.max(limit - activeBucket.count, 0),
    retryAfterMs: Math.max(activeBucket.resetAt - now, 0),
    resetAt: activeBucket.resetAt,
  };
}

/**
 * Official Cloudflare edge proxy CIDR ranges (`GET /client/v4/ips`).
 * Used to verify that `x-vercel-forwarded-for` genuinely originated from
 * Cloudflare before trusting `cf-connecting-ip`.
 */
const CLOUDFLARE_IPV4_CIDRS = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
] as const;

const CLOUDFLARE_IPV6_CIDRS = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
] as const;

const cloudflareProxyBlockList = (() => {
  const list = new BlockList();
  for (const cidr of CLOUDFLARE_IPV4_CIDRS) {
    const [network, prefix] = cidr.split("/");
    if (network && prefix) {
      list.addSubnet(network, Number(prefix), "ipv4");
    }
  }
  for (const cidr of CLOUDFLARE_IPV6_CIDRS) {
    const [network, prefix] = cidr.split("/");
    if (network && prefix) {
      list.addSubnet(network, Number(prefix), "ipv6");
    }
  }
  return list;
})();

function normalizeIpLiteral(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (trimmed.startsWith("::ffff:")) {
    const candidateIpv4 = trimmed.slice("::ffff:".length);
    if (isIP(candidateIpv4) === 4) {
      return candidateIpv4;
    }
  }

  return trimmed;
}

export function isCloudflareProxyIp(rawIp: string): boolean {
  if (!rawIp) {
    return false;
  }

  const normalized = normalizeIpLiteral(rawIp);
  const family = isIP(normalized);
  if (family === 4) {
    return cloudflareProxyBlockList.check(normalized, "ipv4");
  }
  if (family === 6) {
    return cloudflareProxyBlockList.check(normalized, "ipv6");
  }

  return false;
}

function extractFirstHeaderIp(headerValue: string | null): string {
  if (!headerValue) {
    return "";
  }

  return normalizeIpLiteral(headerValue.split(",")[0] ?? "");
}

/**
 * Builds a privacy-preserving identifier for anonymous clients from trusted
 * platform IP headers. Direct requests to `*.vercel.app` cannot spoof
 * `cf-connecting-ip` because `cf-connecting-ip` is honored automatically only
 * when `x-vercel-forwarded-for` (set by Vercel from the TCP peer) belongs to an
 * official Cloudflare proxy CIDR, or when `TRUST_CF_CONNECTING_IP=true` is
 * explicitly configured (`TRUST_CF_CONNECTING_IP=false` force-disables it).
 */
export async function getClientRateLimitIdentifier() {
  const headerList = await headers();
  const vercelForwardedIp = extractFirstHeaderIp(
    headerList.get("x-vercel-forwarded-for"),
  );
  const cfConnectingIp = extractFirstHeaderIp(
    headerList.get("cf-connecting-ip"),
  );
  const trustSetting = process.env.TRUST_CF_CONNECTING_IP?.trim().toLowerCase();
  const shouldTrustCloudflareHeader =
    trustSetting === "true" ||
    (trustSetting !== "false" && isCloudflareProxyIp(vercelForwardedIp));
  const validCfClientIp =
    shouldTrustCloudflareHeader && isIP(cfConnectingIp) !== 0
      ? cfConnectingIp
      : "";

  const ip =
    validCfClientIp ||
    vercelForwardedIp ||
    extractFirstHeaderIp(headerList.get("x-real-ip")) ||
    extractFirstHeaderIp(headerList.get("x-forwarded-for"));

  return hashValue(ip || "unknown");
}

/**
 * Hashes a stable user id before it is used as a rate-limit key so caches and
 * logs do not need to retain the raw identifier.
 */
export function getUserRateLimitIdentifier(userId: string) {
  return getSensitiveRateLimitIdentifier(userId);
}

/** Hashes any stable sensitive value before it is used as a rate-limit key. */
export function getSensitiveRateLimitIdentifier(value: string) {
  return hashValue(value);
}
