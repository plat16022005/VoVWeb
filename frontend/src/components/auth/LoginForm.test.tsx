import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LoginForm from "./LoginForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
    playCelestialChime: vi.fn(),
  },
}));

vi.mock("@/services/auth.service", () => ({
  authService: {
    loginWithEmail: vi.fn(),
    registerWithEmail: vi.fn(),
    loginWithGoogle: vi.fn(),
    logout: vi.fn(),
  },
  useAuth: () => null,
  useIsMounted: () => true,
  BannedAccountError: class BannedAccountError extends Error {},
}));

vi.mock("@/components/modals/TermsModal", () => ({
  default: () => null,
}));

vi.mock("@/components/modals/BannedNotificationModal", () => ({
  default: () => null,
}));

describe("LoginForm", () => {
  it("hiển thị đăng nhập Google nhưng không hiển thị nút đăng nhập Khách", () => {
    render(<LoginForm />);

    expect(screen.getByText("Đăng nhập nhanh với Google")).toBeTruthy();
    expect(screen.queryByText(/dưới dạng Khách/i)).toBeNull();
    expect(screen.queryByText(/Đăng Nhập Khách/i)).toBeNull();
  });
});
