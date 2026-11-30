import { describe, expect, it } from "vitest";
import {
  canPlayerReply,
  formatCharacterOption,
  formatTicketTime,
  getCreateTicketFormHint,
  getTicketCategoryLabel,
  getTicketImageError,
  getTicketPriorityMeta,
  getTicketResolutionLabel,
  getTicketSenderLabel,
  getTicketStatusMeta,
  isTicketClosed,
  ticketNeedsServer,
} from "./ticket.service";

describe("ticket.service helpers", () => {
  it("ánh xạ trạng thái sang nhãn tiếng Việt và mặc định về Chờ Tiếp Nhận", () => {
    expect(getTicketStatusMeta("PROCESSING").label).toBe("Đang Xử Lý");
    expect(getTicketStatusMeta("RESOLVED").label).toBe("Đã Xử Lý");
    expect(getTicketStatusMeta("REJECTED").label).toBe("Không Ghi Nhận Lỗi");
    expect(getTicketStatusMeta("???").label).toBe("Chờ Tiếp Nhận");
  });

  it("ánh xạ mức ưu tiên và mặc định về Bình Thường", () => {
    expect(getTicketPriorityMeta("URGENT").label).toBe("Khẩn Cấp");
    expect(getTicketPriorityMeta(undefined).label).toBe("Bình Thường");
  });

  it("nhận diện phiếu đã đóng và chỉ cho người chơi trả lời phiếu chưa đóng", () => {
    expect(isTicketClosed("RESOLVED")).toBe(true);
    expect(isTicketClosed("REJECTED")).toBe(true);
    expect(isTicketClosed("PROCESSING")).toBe(false);
    expect(canPlayerReply({ status: "OPEN" })).toBe(true);
    expect(canPlayerReply({ status: "RESOLVED" })).toBe(false);
  });

  it("trả nhãn loại yêu cầu và phương án giải quyết", () => {
    expect(getTicketCategoryLabel("ITEM_LOSS")).toBe("Mất Vật Phẩm / Trang Bị");
    expect(getTicketCategoryLabel("xyz")).toBe("Vấn Đề Khác");
    expect(getTicketResolutionLabel("COMPENSATE")).toBe(
      "Gửi quà đền bù qua hòm thư"
    );
    expect(getTicketResolutionLabel("NO_ACTION")).toBe("Không cần can thiệp");
    expect(getTicketResolutionLabel("")).toBe("Chưa có");
  });

  it("chỉ yêu cầu chọn máy chủ với loại lỗi liên quan dữ liệu game", () => {
    expect(ticketNeedsServer("BUG")).toBe(true);
    expect(ticketNeedsServer("PAYMENT")).toBe(true);
    expect(ticketNeedsServer("ACCOUNT")).toBe(false);
  });

  it("gợi ý lỗi biểu mẫu tạo phiếu", () => {
    const ok = {
      title: "Mất trang bị",
      category: "BUG" as const,
      serverId: "sv1",
      description: "Mô tả đủ dài để gửi đi",
    };
    expect(getCreateTicketFormHint(ok)).toBe("");
    expect(getCreateTicketFormHint({ ...ok, title: "ab" })).toContain("Tiêu đề");
    expect(getCreateTicketFormHint({ ...ok, serverId: "" })).toContain("máy chủ");
    expect(
      getCreateTicketFormHint({ ...ok, serverId: "", category: "OTHER" })
    ).toBe("");
    expect(getCreateTicketFormHint({ ...ok, description: "ngắn" })).toContain(
      "Mô tả"
    );
  });

  it("định dạng thời gian và xử lý giá trị rỗng/sai", () => {
    expect(formatTicketTime("")).toBe("—");
    expect(formatTicketTime("không phải ngày")).toBe("—");
    expect(formatTicketTime("2026-03-05T10:20:00.000Z")).toMatch(/2026/);
  });
});

describe("ticket.service - ảnh đính kèm và nhân vật", () => {
  it("kiểm tra định dạng và dung lượng ảnh", () => {
    expect(getTicketImageError({ type: "image/png", size: 1000 })).toBe("");
    expect(getTicketImageError({ type: "image/jpeg", size: 1000 })).toBe("");
    expect(getTicketImageError({ type: "image/webp", size: 1000 })).toBe("");
    expect(getTicketImageError({ type: "image/gif", size: 1000 })).toContain(
      "JPG, PNG"
    );
    expect(getTicketImageError({ type: "video/mp4", size: 1000 })).not.toBe("");
    expect(
      getTicketImageError({ type: "image/png", size: 5 * 1024 * 1024 + 1 })
    ).toContain("5MB");
    expect(getTicketImageError({ type: "image/png", size: 0 })).not.toBe("");
  });

  it("hiển thị tên máy chủ kèm tên nhân vật và cấp độ", () => {
    expect(
      formatCharacterOption({
        serverId: "sv1",
        serverName: "Máy Chủ 1",
        characterName: "Brynhildr",
        level: 42,
      })
    ).toBe("Máy Chủ 1 — Brynhildr (Cấp 42)");
    expect(
      formatCharacterOption({
        serverId: "sv1",
        serverName: "Máy Chủ 1",
        characterName: "",
        level: 1,
      })
    ).toContain("Chưa đặt tên");
  });

  it("nhân sự thấy tên nhân vật, thiếu thì dùng tên tài khoản", () => {
    expect(
      getTicketSenderLabel({ characterName: "Brynhildr", playerName: "acc01" })
    ).toBe("Brynhildr");
    expect(getTicketSenderLabel({ characterName: " ", playerName: "acc01" })).toBe(
      "acc01"
    );
    expect(getTicketSenderLabel({ playerName: "acc01" })).toBe("acc01");
  });
});
