"use client";

import { useState, useEffect, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldAlert, X } from "./ProfileIcons";
import { soundEngine } from "@/services/audio.service";
import {
  authService,
  validatePasswordChangeInput,
  type ChangePasswordInput,
} from "@/services/auth.service";

interface ChangePasswordModalProps {
  isOpen: boolean;
  email: string;
  provider?: string;
  hasPasswordProvider: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onSubmitPassword?: (input: ChangePasswordInput) => Promise<string>;
  onForgotPassword?: (email: string) => Promise<string>;
}

function getPasswordStrength(password: string): {
  label: string;
  barClass: string;
  textClass: string;
  widthPercent: number;
} {
  if (!password) {
    return {
      label: "",
      barClass: "bg-slate-600",
      textClass: "text-slate-400",
      widthPercent: 0,
    };
  }
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length < 6 || score <= 2) {
    return {
      label: "Yếu",
      barClass: "bg-rose-500",
      textClass: "text-rose-400",
      widthPercent: 33,
    };
  }
  if (score <= 3) {
    return {
      label: "Trung Bình",
      barClass: "bg-[#f5c767]",
      textClass: "text-[#f5c767]",
      widthPercent: 66,
    };
  }
  return {
    label: "Mạnh",
    barClass: "bg-[#3fe9d6]",
    textClass: "text-[#3fe9d6]",
    widthPercent: 100,
  };
}

export default function ChangePasswordModal({
  isOpen,
  email,
  provider,
  hasPasswordProvider,
  onClose,
  onSuccess,
  onSubmitPassword,
  onForgotPassword,
}: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [sendingResetMail, setSendingResetMail] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting && !sendingResetMail) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submitting, sendingResetMail, onClose]);

  if (!isOpen) return null;

  const strength = getPasswordStrength(newPassword);
  const hasConfirmTyped = confirmNewPassword.length > 0;
  const confirmMatches = hasConfirmTyped && newPassword === confirmNewPassword;

  const handleClose = () => {
    if (submitting || sendingResetMail) return;
    soundEngine.playClick();
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    soundEngine.playClick();
    setErrorMsg("");

    const payload: ChangePasswordInput = {
      currentPassword,
      newPassword,
      confirmNewPassword,
    };

    const validationError = validatePasswordChangeInput(payload);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const submitFn =
        onSubmitPassword || ((inp) => authService.changePassword(inp));
      const msg = await submitFn(payload);
      soundEngine.playCelestialChime();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      onSuccess(msg);
      onClose();
    } catch (err: unknown) {
      const error = err as Error;
      setErrorMsg(error.message || "Không thể đổi mật khẩu lúc này.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!email || sendingResetMail || submitting) return;
    soundEngine.playClick();
    setErrorMsg("");
    setSendingResetMail(true);
    try {
      const forgotFn =
        onForgotPassword || ((mail) => authService.forgotPassword(mail));
      const msg = await forgotFn(email);
      soundEngine.playCelestialChime();
      onSuccess(msg);
      onClose();
    } catch (err: unknown) {
      const error = err as Error;
      setErrorMsg(error.message || "Không thể gửi thư khôi phục mật khẩu.");
    } finally {
      setSendingResetMail(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#090b1c]/95 border border-[#f5c767]/35 shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f5c767] to-transparent" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#f5c767]/15 border border-[#f5c767]/40 flex items-center justify-center text-[#f5c767]">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="change-password-modal-title"
                className="text-base font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wider"
              >
                Đổi Mật Khẩu Tài Khoản
              </h2>
              {email && (
                <p className="text-[11px] font-mono text-slate-400 truncate max-w-[260px]">
                  {email}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng hộp thoại đổi mật khẩu"
            disabled={submitting || sendingResetMail}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {!hasPasswordProvider ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#3fe9d6]/10 border border-[#3fe9d6]/30 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#3fe9d6] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed text-slate-200">
                  <p className="font-semibold text-white">
                    Tài khoản này không sử dụng mật khẩu riêng
                  </p>
                  <p className="text-slate-300">
                    {provider?.toLowerCase() === "guest"
                      ? "Bạn đang sử dụng Tài Khoản Khách để trải nghiệm nhanh. Hãy đăng ký hoặc liên kết Email chính thức để bảo vệ tài khoản lâu dài."
                      : "Bạn đang đăng nhập trực tiếp qua tài khoản Google. Vui lòng quản lý và thay đổi mật khẩu tại phần bảo mật của tài khoản Google."}
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-lg text-xs font-mono uppercase tracking-wider bg-white/10 hover:bg-white/15 text-white border border-white/15 transition-colors cursor-pointer"
                >
                  Đã Hiểu
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Current Password */}
              <div className="space-y-1.5">
                <label
                  htmlFor="current-password-input"
                  className="block text-xs font-mono uppercase tracking-wider text-slate-300"
                >
                  Mật khẩu hiện tại
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="current-password-input"
                    type={showCurrent ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu hiện tại..."
                    autoComplete="current-password"
                    disabled={submitting}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#050714] border border-white/15 focus:border-[#f5c767]/60 focus:outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={
                      showCurrent
                        ? "Ẩn mật khẩu hiện tại"
                        : "Hiện mật khẩu hiện tại"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showCurrent ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="new-password-input"
                    className="block text-xs font-mono uppercase tracking-wider text-slate-300"
                  >
                    Mật khẩu mới
                  </label>
                  {strength.label && (
                    <span className={`text-[11px] font-mono ${strength.textClass}`}>
                      Độ mạnh: {strength.label}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="new-password-input"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự..."
                    autoComplete="new-password"
                    disabled={submitting}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#050714] border border-white/15 focus:border-[#3fe9d6]/60 focus:outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showNew ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {newPassword.length > 0 && (
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${strength.barClass}`}
                      style={{ width: `${strength.widthPercent}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Confirm New Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="confirm-password-input"
                    className="block text-xs font-mono uppercase tracking-wider text-slate-300"
                  >
                    Nhập lại mật khẩu mới
                  </label>
                  {hasConfirmTyped && (
                    <span
                      className={`text-[11px] font-mono ${
                        confirmMatches ? "text-[#3fe9d6]" : "text-rose-400"
                      }`}
                    >
                      {confirmMatches ? "Đã khớp" : "Chưa khớp"}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confirm-password-input"
                    type={showConfirm ? "text" : "password"}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Xác nhận lại mật khẩu mới..."
                    autoComplete="new-password"
                    disabled={submitting}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#050714] border border-white/15 focus:border-[#3fe9d6]/60 focus:outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={
                      showConfirm
                        ? "Ẩn xác nhận mật khẩu mới"
                        : "Hiện xác nhận mật khẩu mới"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showConfirm ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Action buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={submitting || sendingResetMail}
                  className="px-4 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white border border-white/15 hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || sendingResetMail}
                  className="px-5 py-2.5 rounded-xl text-xs font-mono font-bold uppercase tracking-wider bg-gradient-to-r from-[#f5c767] to-[#e0a83e] text-[#050714] hover:brightness-110 transition-all shadow-[0_0_20px_rgba(245,199,103,0.3)] cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Đang Cập Nhật..." : "Xác Nhận Đổi Mật Khẩu"}
                </button>
              </div>

              {email && (
                <div className="pt-3 border-t border-white/10 text-center">
                  <button
                    type="button"
                    onClick={handleSendResetEmail}
                    disabled={sendingResetMail || submitting}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 hover:text-[#3fe9d6] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {sendingResetMail
                        ? "Đang gửi thư khôi phục..."
                        : "Quên mật khẩu hiện tại? Gửi thư khôi phục qua Email"}
                    </span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
