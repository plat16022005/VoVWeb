import { describe, expect, it } from "vitest";
import { validatePasswordChangeInput } from "./auth.service";

describe("validatePasswordChangeInput", () => {
  it("yêu cầu nhập mật khẩu hiện tại", () => {
    expect(
      validatePasswordChangeInput({
        currentPassword: "",
        newPassword: "newPassword123",
        confirmNewPassword: "newPassword123",
      })
    ).toBe("Vui lòng nhập mật khẩu hiện tại.");
  });

  it("kiểm tra độ dài tối thiểu và tối đa của mật khẩu mới", () => {
    expect(
      validatePasswordChangeInput({
        currentPassword: "oldPassword123",
        newPassword: "123",
        confirmNewPassword: "123",
      })
    ).toBe("Mật khẩu mới phải có tối thiểu 6 ký tự.");

    expect(
      validatePasswordChangeInput({
        currentPassword: "oldPassword123",
        newPassword: "a".repeat(129),
        confirmNewPassword: "a".repeat(129),
      })
    ).toBe("Mật khẩu mới không được vượt quá 128 ký tự.");
  });

  it("từ chối khi mật khẩu mới trùng mật khẩu hiện tại", () => {
    expect(
      validatePasswordChangeInput({
        currentPassword: "samePassword",
        newPassword: "samePassword",
        confirmNewPassword: "samePassword",
      })
    ).toBe("Mật khẩu mới phải khác mật khẩu hiện tại.");
  });

  it("từ chối khi xác nhận mật khẩu mới không trùng khớp", () => {
    expect(
      validatePasswordChangeInput({
        currentPassword: "oldPassword",
        newPassword: "newPassword1",
        confirmNewPassword: "newPassword2",
      })
    ).toBe("Xác nhận mật khẩu mới không trùng khớp.");
  });

  it("trả về null khi dữ liệu đổi mật khẩu hợp lệ", () => {
    expect(
      validatePasswordChangeInput({
        currentPassword: "oldPassword",
        newPassword: "newStrongPassword!1",
        confirmNewPassword: "newStrongPassword!1",
      })
    ).toBeNull();
  });
});
