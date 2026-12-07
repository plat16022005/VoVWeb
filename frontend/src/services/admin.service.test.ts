import { describe, expect, it } from "vitest";
import {
  computeAccountStatsFromList,
  getTodayDateString,
} from "./admin.service";
import type { AdminAccount } from "@/data/adminAccounts";
import {
  BannedAccountError,
  normalizeRole,
  parseBanViolation,
} from "./auth.service";

describe("Admin Account & Auth Helpers (admin.service & auth.service)", () => {
  it("getTodayDateString trả về định dạng YYYY-MM-DD chuẩn cho Subcollection DailyStats", () => {
    const ts = new Date(2026, 9, 5, 14, 30, 0).getTime(); // 05/10/2026
    expect(getTodayDateString(ts)).toBe("2026-10-05");
  });

  it("computeAccountStatsFromList tính thống kê tài khoản trực tiếp từ mảng đã tải mà không đọc/ghi lại Firestore", () => {
    const startOfToday = new Date();
    startOfToday.setHours(10, 0, 0, 0);
    const todayTs = startOfToday.getTime();
    const yesterdayTs = todayTs - 2 * 86_400_000;

    const mockList: AdminAccount[] = [
      {
        id: "a1",
        username: "Admin",
        email: "admin@veyra.game",
        role: "Admin",
        status: "active",
        provider: "Email",
        createdAt: "",
        createdAtTimestamp: yesterdayTs,
        lastLogin: "",
        lastLoginTimestamp: 0,
      },
      {
        id: "m1",
        username: "Mgr",
        email: "mgr@veyra.game",
        role: "Manager",
        status: "active",
        provider: "Email",
        createdAt: "",
        createdAtTimestamp: todayTs,
        lastLogin: "",
        lastLoginTimestamp: 0,
      },
      {
        id: "p1",
        username: "PlayerToday",
        email: "p1@veyra.game",
        role: "Player",
        status: "active",
        provider: "Google",
        createdAt: "",
        createdAtTimestamp: todayTs,
        lastLogin: "",
        lastLoginTimestamp: 0,
      },
      {
        id: "p2",
        username: "PlayerBanned",
        email: "p2@veyra.game",
        role: "Player",
        status: "banned",
        provider: "Email",
        createdAt: "",
        createdAtTimestamp: yesterdayTs,
        lastLogin: "",
        lastLoginTimestamp: 0,
      },
    ];

    expect(computeAccountStatsFromList(mockList)).toEqual({
      total: 4,
      active: 3,
      banned: 1,
      admins: 2,
      pending: 0,
      todayPlayers: 1,
    });
  });

  it("normalizeRole chuẩn hóa đúng 3 vai trò hệ thống (Admin, Manager, Player)", () => {
    expect(normalizeRole("admin")).toBe("Admin");
    expect(normalizeRole(" ADMIN ")).toBe("Admin");
    expect(normalizeRole("Manager")).toBe("Manager");
    expect(normalizeRole("player")).toBe("Player");
    expect(normalizeRole("")).toBe("Player");
    expect(normalizeRole(null)).toBe("Player");
  });

  it("parseBanViolation và BannedAccountError trích xuất đầy đủ điều khoản vi phạm khi tài khoản bị khóa", () => {
    const violation = parseBanViolation(
      {
        termId: "term02",
        termTitle: "Quy Tắc Chống Gian Lận",
        termContent: "Nghiêm cấm sử dụng phần mềm thứ ba.",
        note: "Phát hiện can thiệp bộ nhớ trận đấu",
        bannedBy: "AdminMaster",
      },
      { Username: "Cheater_01", Email: "cheat@veyra.game" },
      "FallbackUser",
      "fallback@veyra.game"
    );

    expect(violation.termId).toBe("term02");
    expect(violation.termTitle).toBe("Quy Tắc Chống Gian Lận");
    expect(violation.terms).toHaveLength(1);
    expect(violation.note).toBe("Phát hiện can thiệp bộ nhớ trận đấu");
    expect(violation.username).toBe("Cheater_01");

    const err = new BannedAccountError(violation);
    expect(err.name).toBe("BannedAccountError");
    expect(err.violation.bannedBy).toBe("AdminMaster");
  });
});
