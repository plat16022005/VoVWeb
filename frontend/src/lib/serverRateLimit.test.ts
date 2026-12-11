import { afterEach, describe, expect, it } from "vitest";
import {
  applyRouteRateLimit,
  extractNextRequestIp,
  resetServerRouteRateLimits,
} from "./serverRateLimit";

describe("serverRateLimit", () => {
  afterEach(() => {
    resetServerRouteRateLimits();
  });

  it("trích xuất IP ưu tiên x-forwarded-for, x-real-ip, cf-connecting-ip", () => {
    const req1 = new Request("http://localhost/api/test", {
      headers: { "x-forwarded-for": "203.0.113.1, 10.0.0.1" },
    });
    expect(extractNextRequestIp(req1)).toBe("203.0.113.1");

    const req2 = new Request("http://localhost/api/test", {
      headers: { "cf-connecting-ip": "198.51.100.9" },
    });
    expect(extractNextRequestIp(req2)).toBe("198.51.100.9");
  });

  it("cho phép trong ngưỡng, trả về 429 kèm Retry-After khi vượt và mở lại sau cửa sổ", async () => {
    const baseTime = 1_700_000_000_000;
    const makeReq = () =>
      new Request("http://localhost/api/upload/r2", {
        method: "POST",
        headers: { "x-forwarded-for": "192.0.2.50" },
      });

    const r1 = applyRouteRateLimit(makeReq(), {
      name: "test-r2",
      limit: 2,
      windowSeconds: 60,
      now: baseTime,
    });
    expect(r1.allowed).toBe(true);
    expect(r1.headers["X-RateLimit-Remaining"]).toBe("1");

    const r2 = applyRouteRateLimit(makeReq(), {
      name: "test-r2",
      limit: 2,
      windowSeconds: 60,
      now: baseTime + 5_000,
    });
    expect(r2.allowed).toBe(true);
    expect(r2.headers["X-RateLimit-Remaining"]).toBe("0");

    const r3 = applyRouteRateLimit(makeReq(), {
      name: "test-r2",
      limit: 2,
      windowSeconds: 60,
      message: "Upload quá nhanh.",
      now: baseTime + 10_000,
    });
    expect(r3.allowed).toBe(false);
    expect(r3.response?.status).toBe(429);
    expect(r3.headers["Retry-After"]).toBe("50");

    const body = (await r3.response?.json()) as { error?: string };
    expect(body.error).toContain("Upload quá nhanh.");
    expect(body.error).toContain("50 giây");

    // Sau 61 giây cửa sổ trượt mở lại
    const r4 = applyRouteRateLimit(makeReq(), {
      name: "test-r2",
      limit: 2,
      windowSeconds: 60,
      now: baseTime + 61_000,
    });
    expect(r4.allowed).toBe(true);
  });
});
