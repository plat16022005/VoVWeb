// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChangePasswordModal from "./ChangePasswordModal";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
    playCelestialChime: vi.fn(),
  },
}));

describe("ChangePasswordModal", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("báo lỗi inline khi xác nhận mật khẩu không khớp hoặc trùng mật khẩu cũ", () => {
    const onSubmitPassword = vi.fn();

    render(
      <ChangePasswordModal
        isOpen={true}
        email="commander@veyra.game"
        provider="Email"
        hasPasswordProvider={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        onSubmitPassword={onSubmitPassword}
      />
    );

    fireEvent.change(screen.getByLabelText("Mật khẩu hiện tại"), {
      target: { value: "oldPass123" },
    });
    fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
      target: { value: "oldPass123" },
    });
    fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu mới"), {
      target: { value: "oldPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xác Nhận Đổi Mật Khẩu/i }));

    expect(
      screen.getByText("Mật khẩu mới phải khác mật khẩu hiện tại.")
    ).toBeTruthy();
    expect(onSubmitPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
      target: { value: "newPass456" },
    });
    fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu mới"), {
      target: { value: "khacPass789" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xác Nhận Đổi Mật Khẩu/i }));

    expect(
      screen.getByText("Xác nhận mật khẩu mới không trùng khớp.")
    ).toBeTruthy();
    expect(onSubmitPassword).not.toHaveBeenCalled();
  });

  it("gọi onSubmitPassword với đủ 3 trường và báo thành công khi hợp lệ", async () => {
    const onSubmitPassword = vi
      .fn()
      .mockResolvedValue("Đổi mật khẩu thành công!");
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <ChangePasswordModal
        isOpen={true}
        email="commander@veyra.game"
        provider="Email"
        hasPasswordProvider={true}
        onClose={onClose}
        onSuccess={onSuccess}
        onSubmitPassword={onSubmitPassword}
      />
    );

    fireEvent.change(screen.getByLabelText("Mật khẩu hiện tại"), {
      target: { value: "MatKhauCu1" },
    });
    fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
      target: { value: "MatKhauMoi2@" },
    });
    fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu mới"), {
      target: { value: "MatKhauMoi2@" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Xác Nhận Đổi Mật Khẩu/i }));

    await waitFor(() => {
      expect(onSubmitPassword).toHaveBeenCalledWith({
        currentPassword: "MatKhauCu1",
        newPassword: "MatKhauMoi2@",
        confirmNewPassword: "MatKhauMoi2@",
      });
      expect(onSuccess).toHaveBeenCalledWith("Đổi mật khẩu thành công!");
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("hiển thị thông báo trung lập cho tài khoản Google/Khách và không lộ thuật ngữ kỹ thuật", () => {
    render(
      <ChangePasswordModal
        isOpen={true}
        email="google.user@gmail.com"
        provider="Google"
        hasPasswordProvider={false}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    expect(
      screen.getByText("Tài khoản này không sử dụng mật khẩu riêng")
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/firebase|firestore/i);
  });
});
