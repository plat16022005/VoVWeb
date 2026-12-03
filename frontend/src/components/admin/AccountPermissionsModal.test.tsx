import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AccountPermissionsModal from "./AccountPermissionsModal";
import { AdminAccount } from "@/data/adminAccounts";
import { PERMISSION_GROUPS } from "@/data/permissions";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
    playCelestialChime: vi.fn(),
  },
}));

const mockGetUserPermissions = vi.fn();

vi.mock("@/services/admin.service", () => ({
  adminService: {
    getUserPermissions: (...args: unknown[]) => mockGetUserPermissions(...args),
  },
}));

const MOCK_ACCOUNT: AdminAccount = {
  id: "mgr-1",
  username: "Tuấn Manager",
  email: "manager.tuan@vov.plat",
  role: "Manager",
  status: "active",
  createdAt: "2026-10-01",
  createdAtTimestamp: 1,
  lastLogin: "2026-12-03",
  lastLoginTimestamp: 1,
  permissionGroups: ["content_management"],
  permissions: ["content.blog.view", "content.blog.edit"],
};

describe("AccountPermissionsModal", () => {
  afterEach(() => {
    cleanup();
    mockGetUserPermissions.mockReset();
  });

  it("renders a 2-pane layout showing all groups on the left and only the active group on the right", () => {
    mockGetUserPermissions.mockResolvedValue({
      permissionGroups: ["content_management"],
      permissions: ["content.blog.view", "content.blog.edit"],
    });

    render(
      <AccountPermissionsModal
        isOpen={true}
        onClose={vi.fn()}
        account={MOCK_ACCOUNT}
        onSave={vi.fn()}
      />
    );

    // All 4 major groups appear in the left pane
    for (const group of PERMISSION_GROUPS) {
      expect(screen.getAllByText(group.title).length).toBeGreaterThanOrEqual(1);
    }

    // Active group (content_management) sub-permissions are visible on the right
    expect(screen.getByText("Xem Danh Sách & Bài Viết Blog")).toBeTruthy();
    // Other groups' sub-permissions are NOT rendered simultaneously
    expect(screen.queryByText("Xem Mùa & Cấu Hình Banner Gacha")).toBeNull();
    // Raw UID is hidden
    expect(screen.queryByText(/UID:/i)).toBeNull();
  });

  it("switches focused group when clicking a group in the left pane", () => {
    mockGetUserPermissions.mockResolvedValue({
      permissionGroups: ["content_management"],
      permissions: ["content.blog.view", "content.blog.edit"],
    });

    render(
      <AccountPermissionsModal
        isOpen={true}
        onClose={vi.fn()}
        account={MOCK_ACCOUNT}
        onSave={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText("Dữ Liệu Game & Nhân Vật"));

    expect(screen.getByText(/Kích hoạt nhóm Dữ Liệu Game & Nhân Vật/i)).toBeTruthy();
    expect(screen.queryByText("Xem Danh Sách & Bài Viết Blog")).toBeNull();
  });

  it("supports cross-group instant search across all permission groups", () => {
    mockGetUserPermissions.mockResolvedValue({
      permissionGroups: ["content_management"],
      permissions: ["content.blog.view", "content.blog.edit"],
    });

    render(
      <AccountPermissionsModal
        isOpen={true}
        onClose={vi.fn()}
        account={MOCK_ACCOUNT}
        onSave={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(
      /Tìm nhanh quyền theo tên, nhóm hoặc mô tả/i
    );
    fireEvent.change(searchInput, { target: { value: "Giftcode" } });

    expect(
      screen.getByText("Tạo Mới, Sinh Hàng Loạt & Chỉnh Sửa Giftcode")
    ).toBeTruthy();
    expect(screen.queryByText("Xem Danh Sách & Bài Viết Blog")).toBeNull();
  });

  it("collapses and expands category accordions and toggles only that category", () => {
    mockGetUserPermissions.mockResolvedValue({
      permissionGroups: ["content_management"],
      permissions: ["content.blog.view", "content.blog.edit"],
    });

    render(
      <AccountPermissionsModal
        isOpen={true}
        onClose={vi.fn()}
        account={MOCK_ACCOUNT}
        onSave={vi.fn()}
      />
    );

    const blogHeader = screen.getByRole("button", {
      name: /Quản Lý Blog & Tin Tức/i,
    });
    expect(blogHeader.getAttribute("aria-expanded")).toBe("true");

    // Collapse blog category
    fireEvent.click(blogHeader);
    expect(blogHeader.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Xem Danh Sách & Bài Viết Blog")).toBeNull();

    // Expand back
    fireEvent.click(blogHeader);
    expect(blogHeader.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Xem Danh Sách & Bài Viết Blog")).toBeTruthy();

    // Click "Chọn hết" on Blog category only
    const selectAllButtons = screen.getAllByRole("button", { name: "Chọn hết" });
    fireEvent.click(selectAllButtons[0]);

    const blogDeleteCheckbox = screen.getByRole("checkbox", {
      name: "Xóa Bài Viết Khỏi Cơ Sở Dữ Liệu",
    }) as HTMLInputElement;
    const fbViewCheckbox = screen.getByRole("checkbox", {
      name: "Xem Tương Tác & Bài Viết Fanpage",
    }) as HTMLInputElement;

    expect(blogDeleteCheckbox.checked).toBe(true);
    expect(fbViewCheckbox.checked).toBe(false);
  });

  it("submits updated permissionGroups and permissions via onSave", async () => {
    mockGetUserPermissions.mockResolvedValue({
      permissionGroups: ["content_management"],
      permissions: ["content.blog.view", "content.blog.edit"],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <AccountPermissionsModal
        isOpen={true}
        onClose={onClose}
        account={MOCK_ACCOUNT}
        onSave={onSave}
      />
    );

    // Wait for async getUserPermissions sync
    await waitFor(() => {
      expect(mockGetUserPermissions).toHaveBeenCalledWith("mgr-1");
    });

    // Grant content.blog.publish
    fireEvent.click(screen.getByText("Xuất Bản / Gỡ Trạng Thái Công Khai"));

    // Save
    fireEvent.click(screen.getByRole("button", { name: /Lưu Phân Quyền/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave).toHaveBeenCalledWith({
      permissionGroups: ["content_management"],
      permissions: [
        "content.blog.view",
        "content.blog.edit",
        "content.blog.publish",
      ],
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
