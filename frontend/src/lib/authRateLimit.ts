const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export type AuthRateLimitAction =
  | "register"
  | "guest"
  | "login"
  | "forgot_password"
  | "change_password";

const CLIENT_FALLBACK_RULES: Record<
  AuthRateLimitAction,
  { limit: number; windowMs: number; message: string }
> = {
  register: {
    limit: 3,
    windowMs: 15 * 60 * 1000,
    message:
      "Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.",
  },
  guest: {
    limit: 3,
    windowMs: 15 * 60 * 1000,
    message:
      "Bạn đã khởi tạo tài khoản Khách quá nhiều lần liên tiếp. Vui lòng chờ ít phút.",
  },
  login: {
    limit: 10,
    windowMs: 15 * 60 * 1000,
    message:
      "Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.",
  },
  forgot_password: {
    limit: 3,
    windowMs: 15 * 60 * 1000,
    message:
      "Bạn đã yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng chờ ít phút.",
  },
  change_password: {
    limit: 5,
    windowMs: 15 * 60 * 1000,
    message:
      "Bạn đã thử đổi mật khẩu quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.",
  },
};

const STORAGE_PREFIX = "vov_auth_rl_";
const memoryFallbackBuckets = new Map<string, number[]>();

function formatWaitVi(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return `${s} giây`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${mins} phút` : `${mins} phút ${rem} giây`;
}

function checkClientFallbackRateLimit(
  action: AuthRateLimitAction,
  now = Date.now()
): void {
  const rule = CLIENT_FALLBACK_RULES[action];
  const cutoff = now - rule.windowMs;
  const storageKey = `${STORAGE_PREFIX}${action}`;

  let timestamps: number[] = [];
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          timestamps = parsed.filter(
            (n): n is number => typeof n === "number" && Number.isFinite(n)
          );
        }
      }
    } catch {
      timestamps = memoryFallbackBuckets.get(storageKey) || [];
    }
  } else {
    timestamps = memoryFallbackBuckets.get(storageKey) || [];
  }

  const active = timestamps.filter((t) => t > cutoff);
  if (active.length >= rule.limit) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + rule.windowMs - now) / 1000)
    );
    throw new Error(`${rule.message} (Thử lại sau ${formatWaitVi(retryAfterSec)})`);
  }

  active.push(now);
  memoryFallbackBuckets.set(storageKey, active);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(active));
    } catch {
      // ignore storage quota errors
    }
  }
}

/**
 * Kiểm tra giới hạn tốc độ phía máy chủ trước khi thực hiện tạo tài khoản, đăng nhập,
 * tạo tài khoản Khách hoặc gửi email quên mật khẩu.
 * Nếu backend tạm không phản hồi, tự động áp dụng bộ đếm dự phòng trên trình duyệt.
 */
export async function checkAuthActionRateLimit(
  action: AuthRateLimitAction,
  identifier?: string
): Promise<void> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/guard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        identifier: identifier ? identifier.trim().toLowerCase() : undefined,
      }),
    });

    if (res.status === 429) {
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      throw new Error(
        payload.message || CLIENT_FALLBACK_RULES[action].message
      );
    }

    if (res.ok) {
      return;
    }

    // Các lỗi 5xx / 404 (backend chưa triển khai route) -> dùng fallback client
    if (res.status >= 500 || res.status === 404) {
      checkClientFallbackRateLimit(action);
      return;
    }
  } catch (err: unknown) {
    // Nếu đây là lỗi 429 vừa throw ở trên -> ném thẳng ra UI
    if (
      err instanceof Error &&
      (err.message.includes("Thử lại sau") ||
        err.message.includes("quá nhiều lần"))
    ) {
      throw err;
    }
    // Lỗi mạng khi dev / offline -> dùng fallback client
    checkClientFallbackRateLimit(action);
  }
}

export function resetClientAuthRateLimits(): void {
  memoryFallbackBuckets.clear();
  if (typeof window !== "undefined") {
    try {
      for (const action of Object.keys(CLIENT_FALLBACK_RULES)) {
        window.localStorage.removeItem(`${STORAGE_PREFIX}${action}`);
      }
    } catch {
      // ignore
    }
  }
}
