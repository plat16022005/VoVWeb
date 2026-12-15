import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AnalyticsDatabaseUsageTab from "./AnalyticsDatabaseUsageTab";
import type { AnalyticsDatabaseUsageResponse } from "@/services/analytics.service";

const { mockGetDatabaseUsage } = vi.hoisted(() => ({
  mockGetDatabaseUsage: vi.fn<() => Promise<AnalyticsDatabaseUsageResponse>>(),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/analytics.service", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/analytics.service")
  >("@/services/analytics.service");
  return {
    ...actual,
    analyticsService: {
      ...actual.analyticsService,
      getDatabaseUsage: (...args: unknown[]) =>
        mockGetDatabaseUsage(...(args as [])),
    },
  };
});

const SAMPLE_USAGE: AnalyticsDatabaseUsageResponse = {
  available: true,
  statusCode: "OK",
  message: null,
  days: 7,
  granularity: "day",
  today: {
    Reads: 12450,
    Writes: 3120,
    Deletes: 85,
    TotalOps: 15655,
  },
  periodTotal: {
    Reads: 82400,
    Writes: 21500,
    Deletes: 430,
    TotalOps: 104330,
  },
  dailyAverage: {
    Reads: 11771,
    Writes: 3071,
    Deletes: 61,
    TotalOps: 14904,
  },
  peakPoint: {
    Key: "2026-12-15",
    Label: "15/12",
    Reads: 12450,
    Writes: 3120,
    Deletes: 85,
    TotalOps: 15655,
  },
  dailyQuotaReference: {
    Reads: 50000,
    Writes: 20000,
    Deletes: 20000,
  },
  series: [
    {
      Key: "2026-12-14",
      Label: "14/12",
      Reads: 9800,
      Writes: 2500,
      Deletes: 40,
      TotalOps: 12340,
    },
    {
      Key: "2026-12-15",
      Label: "15/12",
      Reads: 12450,
      Writes: 3120,
      Deletes: 85,
      TotalOps: 15655,
    },
  ],
  byDatabase: [
    {
      DatabaseId: "server-1",
      DisplayName: "Veyra-01",
      Reads: 60000,
      Writes: 16500,
      Deletes: 320,
      TotalOps: 76820,
      SharePct: 73.6,
    },
    {
      DatabaseId: "(default)",
      DisplayName: "Hệ Thống Chính",
      Reads: 22400,
      Writes: 5000,
      Deletes: 110,
      TotalOps: 27510,
      SharePct: 26.4,
    },
  ],
  fetchedAt: "2026-12-15T03:40:00.000Z",
  cached: false,
};

describe("AnalyticsDatabaseUsageTab", () => {
  afterEach(() => {
    cleanup();
    mockGetDatabaseUsage.mockReset();
  });

  it("hiển thị KPI Đọc/Ghi/Xóa, bảng phân tách cụm dữ liệu và không rò rỉ thông tin kỹ thuật", async () => {
    mockGetDatabaseUsage.mockResolvedValue(SAMPLE_USAGE);

    const { container } = render(<AnalyticsDatabaseUsageTab />);

    await waitFor(() => {
      expect(screen.getByText("12.450")).toBeTruthy();
    });

    expect(screen.getByText("3.120")).toBeTruthy();
    expect(screen.getByText("85")).toBeTruthy();
    expect(screen.getByText("Veyra-01")).toBeTruthy();
    expect(screen.getByText("Hệ Thống Chính")).toBeTruthy();

    // Chuyển đổi mốc thời gian 24 giờ
    fireEvent.click(screen.getByRole("button", { name: "24 giờ" }));
    await waitFor(() => {
      expect(mockGetDatabaseUsage).toHaveBeenCalledTimes(2);
    });

    // Kiểm tra bảo mật hiển thị UI (AGENTS.md Rule 9)
    const renderedText = container.textContent || "";
    for (const forbidden of [
      "Firestore",
      "Firebase",
      "Cloud Monitoring",
      "Google Cloud",
      "Service Account",
      "Subcollection",
      "(default)",
    ]) {
      expect(renderedText).not.toContain(forbidden);
    }
  });

  it("hiển thị thông báo an toàn khi chưa cấu hình kết nối thống kê lưu lượng", async () => {
    mockGetDatabaseUsage.mockResolvedValue({
      ...SAMPLE_USAGE,
      available: false,
      statusCode: "MISSING_CREDENTIALS",
      message: "Chưa kích hoạt cấu hình kết nối thống kê lưu lượng trên máy chủ.",
      series: [],
      byDatabase: [],
    });

    render(<AnalyticsDatabaseUsageTab />);

    await waitFor(() => {
      expect(
        screen.getByText("Chưa Thể Tải Số Liệu Lưu Lượng Dữ Liệu")
      ).toBeTruthy();
    });
    expect(
      screen.getByText(
        "Chưa kích hoạt cấu hình kết nối thống kê lưu lượng trên máy chủ."
      )
    ).toBeTruthy();
  });
});
