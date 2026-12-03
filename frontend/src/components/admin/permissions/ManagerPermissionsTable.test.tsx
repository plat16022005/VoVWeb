import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ManagerPermissionsTable from "./ManagerPermissionsTable";
import { AdminAccount } from "@/data/adminAccounts";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

const MOCK_MANAGERS: AdminAccount[] = [
  {
    id: "mgr-1",
    username: "Tuấn Manager",
    email: "manager.tuan@vov.plat",
    role: "Manager",
    status: "active",
    createdAt: "2026-10-01",
    createdAtTimestamp: 1,
    lastLogin: "2026-12-03",
    lastLoginTimestamp: 1,
    permissionGroups: ["content_management", "game_data"],
    permissions: [
      "content.blog.view",
      "content.blog.edit",
      "gamedata.character.view",
    ],
  },
  {
    id: "mgr-2",
    username: "Manager 002",
    email: "002.manager@vov.plat",
    role: "Manager",
    status: "active",
    createdAt: "2026-10-02",
    createdAtTimestamp: 2,
    lastLogin: "2026-12-03",
    lastLoginTimestamp: 2,
    permissionGroups: [],
    permissions: [],
  },
];

describe("ManagerPermissionsTable", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders manager rows compactly by default and hides sub-permission titles until expanded", () => {
    render(
      <ManagerPermissionsTable
        managers={MOCK_MANAGERS}
        onConfigurePermissions={vi.fn()}
      />
    );

    expect(screen.getByText("Tuấn Manager")).toBeTruthy();
    expect(screen.getByText("Manager 002")).toBeTruthy();

    // Detailed Vietnamese permission titles should not appear before expanding
    expect(screen.queryByText("Xem Danh Sách & Bài Viết Blog")).toBeNull();
    // Raw UID should not be exposed in the table
    expect(screen.queryByText(/UID:/i)).toBeNull();
  });

  it("expands and collapses the detail drawer when clicking Chi tiết / Thu gọn", () => {
    render(
      <ManagerPermissionsTable
        managers={MOCK_MANAGERS}
        onConfigurePermissions={vi.fn()}
      />
    );

    const expandButton = screen.getByRole("button", { name: /Chi tiết/i });
    fireEvent.click(expandButton);

    expect(screen.getByText("Xem Danh Sách & Bài Viết Blog")).toBeTruthy();
    expect(screen.getByText("Xem Danh Sách & Hồ Sơ Valkyria")).toBeTruthy();

    const collapseButton = screen.getByRole("button", { name: /Thu gọn$/i });
    fireEvent.click(collapseButton);

    expect(screen.queryByText("Xem Danh Sách & Bài Viết Blog")).toBeNull();
  });

  it("filters managers by search term and group filter badges", () => {
    render(
      <ManagerPermissionsTable
        managers={MOCK_MANAGERS}
        onConfigurePermissions={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(
      /Tìm kiếm Quản Lý theo tên hoặc email/i
    );
    fireEvent.change(searchInput, { target: { value: "002" } });

    expect(screen.queryByText("Tuấn Manager")).toBeNull();
    expect(screen.getByText("Manager 002")).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Đã Cấp Quyền/i }));

    expect(screen.getByText("Tuấn Manager")).toBeTruthy();
    expect(screen.queryByText("Manager 002")).toBeNull();
  });

  it("calls onConfigurePermissions with the selected manager", () => {
    const onConfigure = vi.fn();
    render(
      <ManagerPermissionsTable
        managers={MOCK_MANAGERS}
        onConfigurePermissions={onConfigure}
      />
    );

    const configButtons = screen.getAllByRole("button", { name: /Phân Quyền/i });
    // First button matching "Phân Quyền" could be filter "Chưa Phân Quyền"; pick the table action buttons with exact text "Phân Quyền"
    const actionButtons = configButtons.filter(
      (btn) => btn.textContent?.trim() === "Phân Quyền"
    );
    fireEvent.click(actionButtons[1]);

    expect(onConfigure).toHaveBeenCalledTimes(1);
    expect(onConfigure).toHaveBeenCalledWith(MOCK_MANAGERS[1]);
  });
});
