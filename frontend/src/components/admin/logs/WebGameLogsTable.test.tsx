import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import WebGameLogsTable from "./WebGameLogsTable";
import type { WebGameActivityLog } from "@/services/webGame.service";

const { mockGetLogs } = vi.hoisted(() => ({
  mockGetLogs: vi.fn<() => Promise<WebGameActivityLog[]>>(),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/webGame.service", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/webGame.service")
  >("@/services/webGame.service");
  return {
    ...actual,
    webGameService: {
      ...actual.webGameService,
      getLogs: (...args: unknown[]) => mockGetLogs(...(args as [])),
    },
  };
});

const SAMPLE_LOGS: WebGameActivityLog[] = [
  {
    id: "log_new",
    action: "ACTIVATE_BUILD",
    actionTitle: "Phát hành bản build WebGL mới",
    buildId: "1797000000000_secretbuild01",
    fileCount: 18,
    totalSizeBytes: 52_428_800,
    isActive: true,
    hasIndexHtml: true,
    source: "audit",
    details: "Phát hành bản mới thay thế bản tuần trước.",
    performedBy: "admin@veyra.io",
    timestamp: 1797000000000,
    createdAt: "2026-12-15T03:00:00.000Z",
  },
  {
    id: "hist_old",
    action: "HISTORICAL_BUILD",
    actionTitle: "Bản build đã tải lên trước đây",
    buildId: "1795000000000_secretbuild02",
    fileCount: 15,
    totalSizeBytes: 41_943_040,
    isActive: false,
    hasIndexHtml: true,
    source: "history",
    details: "Khôi phục tự động từ kho lưu trữ bản build (15 tệp · 40.0 MB).",
    performedBy: "Quản Trị Viên (Lịch sử trước khi bật nhật ký)",
    timestamp: 1795000000000,
    createdAt: "2026-11-22T09:00:00.000Z",
  },
];

describe("WebGameLogsTable", () => {
  afterEach(() => {
    cleanup();
    mockGetLogs.mockReset();
  });

  it("hiển thị nhật ký phát hành mới và lịch sử cũ khôi phục, lọc chính xác và không lộ thông tin kỹ thuật", async () => {
    mockGetLogs.mockResolvedValue(SAMPLE_LOGS);

    const { container } = render(<WebGameLogsTable />);

    await waitFor(() => {
      expect(screen.getByText("Phát hành bản build WebGL mới")).toBeTruthy();
    });

    expect(screen.getByText("Bản build đã tải lên trước đây")).toBeTruthy();
    expect(screen.getByText("Đang phát hành")).toBeTruthy();
    expect(screen.getByText("18 tệp")).toBeTruthy();
    expect(screen.getByText("50.0 MB")).toBeTruthy();

    // Lọc theo Lịch sử cũ khôi phục
    fireEvent.click(
      screen.getByRole("button", { name: "Lịch Sử Cũ Khôi Phục" })
    );
    expect(screen.queryByText("Phát hành bản build WebGL mới")).toBeNull();
    expect(screen.getByText("Bản build đã tải lên trước đây")).toBeTruthy();

    // Chuyển lại Tất cả và tìm kiếm
    fireEvent.click(screen.getByRole("button", { name: "Tất cả" }));
    fireEvent.change(
      screen.getByPlaceholderText(/Tìm theo ngày, hành động/i),
      { target: { value: "admin@veyra.io" } }
    );
    expect(screen.getByText("Phát hành bản build WebGL mới")).toBeTruthy();
    expect(screen.queryByText("Bản build đã tải lên trước đây")).toBeNull();

    // Kiểm tra quy chuẩn bảo mật UI (AGENTS.md Rule 9)
    const renderedText = container.textContent || "";
    for (const forbidden of [
      "Firestore",
      "Firebase",
      "Cloudflare",
      "Subcollection",
      "UID:",
      "secretbuild01",
      "secretbuild02",
    ]) {
      expect(renderedText).not.toContain(forbidden);
    }
  });

  it("hiển thị trạng thái rỗng khi chưa có bản ghi nào", async () => {
    mockGetLogs.mockResolvedValue([]);
    render(<WebGameLogsTable />);

    await waitFor(() => {
      expect(
        screen.getByText("Chưa có bản ghi nhật ký tải lên WebGL nào phù hợp.")
      ).toBeTruthy();
    });
  });
});
