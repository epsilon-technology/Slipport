export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(maxRequestsPerMinute: number) {
    this.windowMs = 60_000;
    this.maxRequests = Math.max(10, maxRequestsPerMinute);
  }

  check(key: string): { allowed: boolean; remaining: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const list = (this.hits.get(key) || []).filter((t) => t > cutoff);
    if (list.length >= this.maxRequests) {
      this.hits.set(key, list);
      return { allowed: false, remaining: 0 };
    }
    list.push(now);
    this.hits.set(key, list);
    return { allowed: true, remaining: this.maxRequests - list.length };
  }
}
