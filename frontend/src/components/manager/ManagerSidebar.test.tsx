import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import ManagerSidebar from "./ManagerSidebar";

let mockPathname = "/manager";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/auth.service", () => ({
  useAuth: () => ({
    uid: "manager-1",
    username: "Tuấn Manager",
    email: "manager.tuan@vov.plat",
    role: "Admin",
  }),
}));

vi.mock("@/components/common/GameLogo", () => ({
  default: () => <span data-testid="game-logo" />,
}));

const FORBIDDEN_PER_TAB_ACCENT_CLASSES = [
  "text-[#3fe9d6]",
  "border-[#3fe9d6]",
  "from-[#3fe9d6]/15",
  "bg-[#3fe9d6]/12",
  "text-emerald-300",
  "border-emerald-400",
  "from-emerald-400/15",
  "bg-emerald-500/15",
];

describe("ManagerSidebar", () => {
  afterEach(() => {
    cleanup();
  });

  it("applies unified gold active style on the overview tab (/manager)", () => {
    mockPathname = "/manager";
    render(<ManagerSidebar isMobileOpen={false} onCloseMobile={vi.fn()} />);

    const overviewLink = screen.getByRole("link", { name: /Tổng Quan Vận Hành/i });
    expect(overviewLink.className).toContain("text-[#f5c767]");
    expect(overviewLink.className).toContain("border-[#f5c767]");

    for (const cls of FORBIDDEN_PER_TAB_ACCENT_CLASSES) {
      expect(overviewLink.className).not.toContain(cls);
    }

    const indicatorDot = overviewLink.querySelector("span.w-2.h-2.rounded-full");
    expect(indicatorDot?.className).toContain("bg-[#f5c767]");
    expect(indicatorDot?.className).not.toContain("bg-[#3fe9d6]");
  });

  it("applies unified gold active style on the analytics link (/manager/analytics)", () => {
    mockPathname = "/manager/analytics";
    render(<ManagerSidebar isMobileOpen={false} onCloseMobile={vi.fn()} />);

    const analyticsLink = screen.getByRole("link", {
      name: /Thống Kê & Báo Cáo/i,
    });
    expect(analyticsLink.className).toContain("text-[#f5c767]");
    expect(analyticsLink.className).toContain("border-[#f5c767]");

    for (const cls of FORBIDDEN_PER_TAB_ACCENT_CLASSES) {
      expect(analyticsLink.className).not.toContain(cls);
    }

    const overviewLink = screen.getByRole("link", { name: /Tổng Quan Vận Hành/i });
    const overviewDot = overviewLink.querySelector("span.w-2.h-2.rounded-full");
    expect(overviewDot?.className).toContain("bg-slate-600");
  });

  it.each([
    {
      pathname: "/manager/contents",
      parentLabel: "Quản Lý Nội Dung",
      childLabel: "Tổng Quan Nội Dung",
    },
    {
      pathname: "/manager/gamedata",
      parentLabel: "Dữ Liệu Game",
      childLabel: "Chiến Binh Valkyria",
    },
    {
      pathname: "/manager/events",
      parentLabel: "Quản Lý Sự Kiện",
      childLabel: "Minigame & Sự Kiện Web",
    },
    {
      pathname: "/manager/support",
      parentLabel: "Hỗ Trợ Người Chơi",
      childLabel: "Hòm Thư Hệ Thống",
    },
  ])(
    "applies unified gold active style on $parentLabel and $childLabel at $pathname",
    ({ pathname, parentLabel, childLabel }) => {
      mockPathname = pathname;
      render(<ManagerSidebar isMobileOpen={false} onCloseMobile={vi.fn()} />);

      const parentButton = screen.getByRole("button", { name: new RegExp(parentLabel, "i") });
      expect(parentButton.className).toContain("text-[#f5c767]");
      expect(parentButton.className).toContain("border-[#f5c767]");

      const childLink = screen.getByRole("link", { name: new RegExp(childLabel, "i") });
      expect(childLink.className).toContain("text-[#f5c767]");
      expect(childLink.className).toContain("border-[#f5c767]/30");

      const childDot = childLink.querySelector("span.rounded-full");
      expect(childDot?.className).toContain("bg-[#f5c767]");

      for (const cls of FORBIDDEN_PER_TAB_ACCENT_CLASSES) {
        expect(parentButton.className).not.toContain(cls);
        expect(childLink.className).not.toContain(cls);
      }

      // Overview indicator dot should be neutral slate when another tab is active
      const overviewLink = screen.getByRole("link", { name: /Tổng Quan Vận Hành/i });
      const overviewDot = overviewLink.querySelector("span.w-2.h-2.rounded-full");
      expect(overviewDot?.className).toContain("bg-slate-600");
      expect(overviewDot?.className).not.toContain("bg-[#3fe9d6]");
    }
  );
});
