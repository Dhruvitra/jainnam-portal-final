import { HttpException, HttpStatus } from '@nestjs/common';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

// Clean up expired keys every 5 minutes to prevent memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now > entry.resetAt) {
      rateLimitStore.delete(key);
    }
  }
}, 5 * 60 * 1000).unref?.();

/**
 * Enforce rate limits on sensitive public endpoints (e.g. login, contact forms, enquiries).
 * @param key Unique identifier (e.g. `login:${ip}` or `enquiry:${ip}`)
 * @param maxAttempts Max allowed attempts within the window
 * @param windowMs Time window in milliseconds (default: 60 seconds)
 */
export function checkPublicRateLimit(key: string, maxAttempts = 10, windowMs = 60 * 1000): void {
  const now = Date.now();
  const existing = rateLimitStore.get(key);

  if (!existing || now > existing.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  existing.count += 1;
  if (existing.count > maxAttempts) {
    const retrySec = Math.ceil((existing.resetAt - now) / 1000);
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Too many requests. Please slow down and try again in ${retrySec} second(s).`,
        error: 'Too Many Requests',
        retryAfter: retrySec,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
