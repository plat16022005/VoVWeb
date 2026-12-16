// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyProfileResponse } from "@/services/playerData.service";
import ProfileView from "./ProfileView";

const mockGetMyProfile = vi.fn();
const mockLogout = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
    playCelestialChime: vi.fn(),
  },
}));

vi.mock("@/services/auth.service", () => ({
  useIsMounted: () => true,
  useAuth: () => ({
    id: "RAW_SECRET_UID_999",
    username: "ChiHuyVeyra",
    email: "commander@veyra.game",
    level: 45,
    role: "Player",
    provider: "Email",
    hasPasswordProvider: true,
  }),
  authService: {
    hasPasswordProvider: () => true,
    logout: () => mockLogout(),
    changePassword: vi.fn().mockResolvedValue("Đổi mật khẩu thành công!"),
    forgotPassword: vi.fn().mockResolvedValue("Đã gửi thư khôi phục!"),
  },
}));

vi.mock("@/services/playerData.service", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/playerData.service")
  >("@/services/playerData.service");
  return {
    ...actual,
    playerDataService: {
      getMyProfile: () => mockGetMyProfile(),
    },
  };
});

const SAMPLE_PROFILE: MyProfileResponse = {
  account: {
    uid: "AUTH_UID_123456",
    username: "ChiHuyVeyra",
    email: "commander@veyra.game",
    playerCode: "VOV-202688",
    provider: "Email",
    role: "Player",
    status: "active",
    createdAt: "2026-10-15T00:00:00.000Z",
    lastLogin: "2026-12-15T10:00:00.000Z",
    lastServerId: "server-1",
    lastServerName: "Thánh Địa 01",
  },
  serverCharacters: [
    {
      serverId: "server-1",
      serverName: "Thánh Địa 01",
      inGameName: "KiemSiVeyra",
      level: 45,
      isLastServer: true,
    },
    {
      serverId: "server-2",
      serverName: "Veyra 02",
      inGameName: "TanBinh02",
      level: 10,
      isLastServer: false,
    },
  ],
};

describe("ProfileView", () => {
  beforeEach(() => {
    mockGetMyProfile.mockResolvedValue(SAMPLE_PROFILE);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("hiển thị thông tin tài khoản cơ bản thật, UID từ Authentication và không lộ tên database", async () => {
    const writeTextMock = vi.fn();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(<ProfileView />);

    await waitFor(() => {
      expect(screen.getByText("ChiHuyVeyra")).toBeTruthy();
    });

    expect(screen.getByText("commander@veyra.game")).toBeTruthy();
    expect(screen.getByText("AUTH_UID_123456")).toBeTruthy();
    expect(screen.getByText("VOV-202688")).toBeTruthy();
    expect(screen.getByText("Email & Mật Khẩu")).toBeTruthy();
    expect(screen.getAllByText("Thánh Địa 01").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("KiemSiVeyra")).toBeTruthy();
    expect(screen.getByText("LV.45")).toBeTruthy();
    expect(screen.getByText("Nhân Vật Đã Tạo (2)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Sao Chép/i }));
    expect(writeTextMock).toHaveBeenCalledWith("AUTH_UID_123456");

    // Không còn dữ liệu giả cũ, không rò rỉ tên database nội bộ
    const text = document.body.textContent || "";
    expect(text).not.toContain("Seraphina");
    expect(text).not.toContain("Vàng I");
    expect(text).not.toMatch(/firestore|firebase|collection|document id|\(default\)/i);

    // Mở Modal Đổi Mật Khẩu yêu cầu nhập lại mật khẩu hiện tại
    fireEvent.click(screen.getByRole("button", { name: /Đổi Mật Khẩu/i }));
    expect(screen.getByLabelText("Mật khẩu hiện tại")).toBeTruthy();
    expect(screen.getByLabelText("Mật khẩu mới")).toBeTruthy();
    expect(screen.getByLabelText("Nhập lại mật khẩu mới")).toBeTruthy();
  });

  it("hiển thị gọn gàng khi tài khoản chưa tạo nhân vật trên máy chủ nào", async () => {
    mockGetMyProfile.mockResolvedValueOnce({
      account: {
        ...SAMPLE_PROFILE.account,
        lastServerId: "",
        lastServerName: "",
      },
      serverCharacters: [],
    });

    render(<ProfileView />);

    await waitFor(() => {
      expect(screen.getByText("Chưa tham gia")).toBeTruthy();
    });

    expect(screen.queryByText(/Nhân Vật Đã Tạo/i)).toBeNull();
  });
});
