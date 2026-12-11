import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkAuthActionRateLimit,
  resetClientAuthRateLimits,
} from "./authRateLimit";

describe("authRateLimit", () => {
  beforeEach(() => {
    resetClientAuthRateLimits();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetClientAuthRateLimits();
  });

  it("cho phép tiếp tục khi backend trả về 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ allowed: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      checkAuthActionRateLimit("register", "User@Veyra.io")
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/guard"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          action: "register",
          identifier: "user@veyra.io",
        }),
      })
    );
  });

  it("ném lỗi tiếng Việt khi backend trả về 429", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        message:
          "Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút. (Thử lại sau 14 phút)",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      checkAuthActionRateLimit("register", "spam@veyra.io")
    ).rejects.toThrow("Bạn đã tạo tài khoản quá nhiều lần liên tiếp.");
  });

  it("dùng fallback localStorage chặn spam sau 3 lượt khi backend không khả dụng", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);

    await checkAuthActionRateLimit("register", "a@veyra.io");
    await checkAuthActionRateLimit("register", "b@veyra.io");
    await checkAuthActionRateLimit("register", "c@veyra.io");

    await expect(
      checkAuthActionRateLimit("register", "d@veyra.io")
    ).rejects.toThrow(/quá nhiều lần/i);
  });
});
