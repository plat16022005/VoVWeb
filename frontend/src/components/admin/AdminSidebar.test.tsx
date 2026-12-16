// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminSidebar from "./AdminSidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/auth.service", () => ({
  useAuth: () => ({
    id: "admin-1",
    username: "Tổng Tư Lệnh",
    email: "admin@veyra.game",
    role: "Admin",
    level: 1,
  }),
}));

vi.mock("@/components/common/GameLogo", () => ({
  default: () => <span data-testid="game-logo">Logo</span>,
}));

describe("AdminSidebar", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("hiển thị đủ 8 mục điều hướng Admin và không hiển thị các badge label phụ", () => {
    render(<AdminSidebar isMobileOpen={false} onCloseMobile={vi.fn()} />);

    const expectedTitles = [
      "Quản Lý Tài Khoản",
      "Thống Kê & Báo Cáo",
      "Phân Quyền Quản Trị",
      "Phiếu Báo Lỗi",
      "Cấu Hình Hệ Thống",
      "Game WebGL",
      "Nhật Ký Hoạt Động",
      "Hạ Tầng & Máy Chủ",
    ];

    for (const title of expectedTitles) {
      expect(screen.getByText(title)).toBeTruthy();
    }

    const removedBadges = [
      "Chính",
      "KPI",
      "RBAC",
      "Hỗ Trợ",
      "Mới",
      "Game",
      "Audit",
      "24ms",
    ];
    for (const badge of removedBadges) {
      expect(screen.queryByText(badge)).toBeNull();
    }
  });
});
