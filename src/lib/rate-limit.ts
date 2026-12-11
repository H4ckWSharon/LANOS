import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "./redis";

interface Bucket {
  timestamps: number[];
}

const globalBuckets = globalThis as unknown as {
  __lanosRateLimitBuckets?: Map<string, Bucket>;
  __lanosUpstashLimiters?: Map<string, Ratelimit>;
};

const buckets =
  globalBuckets.__lanosRateLimitBuckets ??
  (globalBuckets.__lanosRateLimitBuckets = new Map<string, Bucket>());

const upstashLimiters =
  globalBuckets.__lanosUpstashLimiters ??
  (globalBuckets.__lanosUpstashLimiters = new Map<string, Ratelimit>());

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function getUpstashLimiter(maxRequests: number, windowMs: number): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;

  const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
  const limiterKey = `${maxRequests}:${windowSeconds}s`;
  let limiter = upstashLimiters.get(limiterKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(maxRequests, `${windowSeconds} s`),
      prefix: "lanos:rl",
      analytics: false,
    });
    upstashLimiters.set(limiterKey, limiter);
  }
  return limiter;
}

function checkLocalMemoryLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);

  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Distributed sliding-window rate limiter backed by Upstash Redis on Vercel,
 * with automatic fallback to local sliding window if Redis env vars are absent.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const upstash = getUpstashLimiter(maxRequests, windowMs);
  if (upstash) {
    try {
      const res = await upstash.limit(key);
      const retryAfterSeconds = res.success
        ? 0
        : Math.max(1, Math.ceil((res.reset - Date.now()) / 1000));
      return {
        allowed: res.success,
        remaining: Math.max(0, res.remaining),
        retryAfterSeconds,
      };
    } catch {
      // Fail over cleanly to local memory limiter if Redis has transient network error
    }
  }
  return checkLocalMemoryLimit(key, maxRequests, windowMs);
}
