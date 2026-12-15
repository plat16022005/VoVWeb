"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Gamepad2, RefreshCw, Server } from "./ProfileIcons";
import { soundEngine } from "@/services/audio.service";
import { authService, useAuth, useIsMounted } from "@/services/auth.service";
import {
  playerDataService,
  type MyProfileResponse,
} from "@/services/playerData.service";
import ChangePasswordModal from "./ChangePasswordModal";
import ProfileHeaderCard from "./ProfileHeaderCard";

function formatDateVi(iso?: string): string {
  if (!iso) return "Chưa ghi nhận";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Chưa ghi nhận";
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getProviderDisplay(provider?: string): string {
  const normalized = (provider || "").trim().toLowerCase();
  if (normalized === "google") return "Liên Kết Google";
  if (normalized === "guest") return "Tài Khoản Khách";
  return "Email & Mật Khẩu";
}

export default function ProfileView() {
  const router = useRouter();
  const isMounted = useIsMounted();
  const currentUser = useAuth();

  const [reloadNonce, setReloadNonce] = useState(0);
  const [profileData, setProfileData] = useState<MyProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string>("");

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Toast Notification
  const [toast, setToast] = useState<{
    type: "success" | "error";
    title?: string;
    text: string;
  } | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const exitTimerRef = useRef<NodeJS.Timeout | null>(null);

  const closeToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setIsExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setToast(null);
      setIsExiting(false);
    }, 380);
  }, []);

  const showToast = useCallback(
    (type: "success" | "error", text: string, title?: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);

      setIsExiting(false);
      setToast({ type, text, title });

      toastTimerRef.current = setTimeout(() => {
        closeToast();
      }, 3800);
    },
    [closeToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  const currentUserId = currentUser?.id || "";

  useEffect(() => {
    if (!isMounted || !currentUserId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await playerDataService.getMyProfile();
        if (!cancelled) {
          setProfileData(res);
          setFetchError("");
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const error = err as Error;
          setFetchError(
            error.message || "Không thể tải thông tin tài khoản lúc này."
          );
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isMounted, currentUserId, reloadNonce]);

  const handleRefresh = () => {
    soundEngine.playClick();
    setLoading(true);
    setFetchError("");
    setReloadNonce((n) => n + 1);
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    setIsLoggingOut(true);
    router.replace("/");
    await authService.logout();
  };

  const hasPasswordProvider =
    currentUser?.hasPasswordProvider !== undefined
      ? currentUser.hasPasswordProvider
      : authService.hasPasswordProvider();

  if (!isMounted || isLoggingOut) {
    return (
      <div className="w-full max-w-4xl mx-auto py-16 px-4 flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-20 h-20 rounded-full border-2 border-[#3fe9d6]/30 animate-spin border-t-[#3fe9d6]" />
        <p className="mt-4 text-xs font-mono tracking-widest text-slate-400 uppercase">
          {isLoggingOut
            ? "Đang đăng xuất và trở về Trang Chủ..."
            : "Đang kết nối dữ liệu Chỉ Huy Veyra..."}
        </p>
      </div>
    );
  }

  // Not Logged In View
  if (!currentUser) {
    return (
      <div className="w-full max-w-lg mx-auto py-20 px-4 text-center">
        <div className="hsr-card p-8 sm:p-10 rounded-2xl backdrop-blur-2xl bg-[#090b1c]/90 border border-[#f5c767]/30 shadow-[0_20px_50px_rgba(0,0,0,0.8)] relative">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#f5c767]/10 border border-[#f5c767]/30 text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#f5c767] mb-4">
            Yêu Cầu Đăng Nhập
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
            YÊU CẦU XÁC THỰC CHỈ HUY
          </h1>
          <p className="text-sm text-slate-400 mt-2 font-sans leading-relaxed">
            Chỉ Huy chưa đăng nhập vào hệ thống Lục Địa Veyra. Vui lòng đăng nhập để xem hồ sơ tài khoản và đổi mật khẩu.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/login"
              onClick={() => soundEngine.playClick()}
              className="hsr-btn-gold text-sm py-3 px-6 rounded"
            >
              <span>ĐĂNG NHẬP NGAY</span>
            </Link>
            <Link
              href="/"
              onClick={() => soundEngine.playClick()}
              className="py-3 px-6 rounded text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white border border-white/15 hover:bg-white/5 transition-all flex items-center justify-center"
            >
              <span>VỀ TRANG CHỦ</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const account = profileData?.account;
  const serverCharacters = profileData?.serverCharacters || [];

  return (
    <div className="w-full max-w-4xl mx-auto py-8 sm:py-12 px-4 sm:px-6 relative z-10">
      {/* Slide-Down Corner Notification Popup */}
      {toast && (
        <aside
          role="status"
          aria-live="polite"
          className={`fixed top-5 right-4 left-4 sm:left-auto sm:right-6 sm:w-[390px] z-[130] pointer-events-auto ${
            isExiting ? "animate-toast-out" : "animate-toast-in"
          }`}
        >
          <div
            className={`relative overflow-hidden rounded-xl backdrop-blur-2xl bg-[#080a1c]/95 border shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-4 ${
              toast.type === "success"
                ? "border-[#3fe9d6]/60 shadow-[0_10px_35px_rgba(63,233,214,0.25)]"
                : "border-red-500/60 shadow-[0_10px_35px_rgba(239,68,68,0.25)]"
            }`}
          >
            <div
              className={`absolute top-0 left-0 right-0 h-[2px] ${
                toast.type === "success"
                  ? "bg-gradient-to-r from-transparent via-[#3fe9d6] to-transparent shadow-[0_0_12px_#3fe9d6]"
                  : "bg-gradient-to-r from-transparent via-red-500 to-transparent shadow-[0_0_12px_#ef4444]"
              }`}
            />
            <div className="flex items-start gap-3.5">
              <div
                className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-lg ${
                  toast.type === "success"
                    ? "bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/40"
                    : "bg-red-500/15 text-red-400 border border-red-500/40"
                }`}
              >
                {toast.type === "success" ? "✓" : "!"}
              </div>
              <div className="flex-1 pr-2 min-w-0">
                <span
                  className={`text-xs font-bold uppercase tracking-wider font-mono block mb-0.5 ${
                    toast.type === "success" ? "text-[#3fe9d6]" : "text-red-400"
                  }`}
                >
                  {toast.title ||
                    (toast.type === "success" ? "Thông Báo Veyra" : "Lỗi")}
                </span>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
                  {toast.text}
                </p>
              </div>
              <button
                type="button"
                onClick={closeToast}
                aria-label="Đóng thông báo"
                className="text-slate-400 hover:text-white hover:bg-white/10 rounded-md p-1 transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Top Navigation & Refresh */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <Link
          href="/"
          onClick={() => soundEngine.playClick()}
          className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-[#f5c767] transition-colors py-1.5 px-3 rounded-full hover:bg-white/5 border border-transparent hover:border-[#f5c767]/20"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Trở về Trang Chủ</span>
        </Link>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#3fe9d6]" : ""}`}
          />
          <span>Làm Mới</span>
        </button>
      </div>

      {/* Loading State */}
      {loading && !profileData && (
        <div className="space-y-6 py-6">
          <div className="h-44 rounded-2xl bg-white/[0.04] border border-white/10 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-white/[0.03] border border-white/10 animate-pulse"
              />
            ))}
          </div>
        </div>
      )}

      {/* Error State (when no profileData available yet) */}
      {!loading && fetchError && !profileData && (
        <div className="p-8 rounded-2xl bg-[#090b1c]/90 border border-rose-500/35 text-center space-y-4">
          <h2 className="text-lg font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
            Không Thể Tải Thông Tin Hồ Sơ
          </h2>
          <p className="text-sm text-rose-300">{fetchError}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              className="px-5 py-2.5 rounded-lg text-xs font-mono uppercase tracking-wider bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/40 hover:bg-[#3fe9d6]/25 transition-colors cursor-pointer"
            >
              Thử Lại
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-5 py-2.5 rounded-lg text-xs font-mono uppercase tracking-wider bg-red-500/10 text-red-300 border border-red-500/35 hover:bg-red-500/20 transition-colors cursor-pointer"
            >
              Đăng Xuất
            </button>
          </div>
        </div>
      )}

      {/* Loaded Basic Profile Content */}
      {account && (
        <>
          {fetchError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center justify-between gap-3">
              <span>{fetchError}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="px-3 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 font-mono uppercase text-[11px] cursor-pointer shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}

          <ProfileHeaderCard
            account={account}
            hasPasswordProvider={hasPasswordProvider}
            onOpenChangePassword={() => setIsPasswordModalOpen(true)}
            onSignOut={handleSignOut}
            onCopySuccess={(msg) =>
              showToast("success", msg, "Sao Chép Thành Công")
            }
          />

          {/* 4 Thẻ Thông Tin Cơ Bản */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10">
              <p className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Ngày Gia Nhập
              </p>
              <p className="mt-2 text-lg font-bold font-mono text-[#3fe9d6]">
                {formatDateVi(account.createdAt)}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10">
              <p className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Đăng Nhập Gần Nhất
              </p>
              <p className="mt-2 text-lg font-bold font-mono text-white">
                {formatDateVi(account.lastLogin)}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10">
              <p className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Phương Thức Đăng Nhập
              </p>
              <p className="mt-2 text-base font-bold font-mono text-[#f5c767]">
                {getProviderDisplay(account.provider)}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/10">
              <p className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Máy Chủ Gần Nhất
              </p>
              <p className="mt-2 text-base font-bold font-mono text-emerald-300 truncate">
                {account.lastServerName || "Chưa tham gia"}
              </p>
            </div>
          </div>

          {/* Danh Sách Nhân Vật Tóm Tắt Theo Máy Chủ (Nếu Có) */}
          {serverCharacters.length > 0 && (
            <div className="hsr-card p-5 sm:p-6 rounded-2xl backdrop-blur-2xl bg-[#090b1c]/85 border border-white/10 mb-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-[#f5c767]" />
                  <h2 className="text-sm font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
                    Nhân Vật Đã Tạo ({serverCharacters.length})
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Lục Địa Veyra
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {serverCharacters.map((char) => (
                  <div
                    key={char.serverId}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      char.isLastServer
                        ? "bg-[#3fe9d6]/10 border-[#3fe9d6]/40"
                        : "bg-white/[0.02] border-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#050714] border border-white/15 flex items-center justify-center text-[#3fe9d6] shrink-0">
                        <Server className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {char.inGameName}
                          </span>
                          {char.isLastServer && (
                            <span className="px-1.5 py-0.5 rounded bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/30 text-[10px] font-mono shrink-0">
                              Gần nhất
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-400 truncate">
                          {char.serverName}
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-md bg-[#050714] border border-[#f5c767]/40 text-xs font-mono font-bold text-[#f5c767] shrink-0">
                      LV.{char.level}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Footer Navigation */}
      <div className="text-center pt-2">
        <Link
          href="/"
          onClick={() => soundEngine.playClick()}
          className="hsr-btn-gold text-sm py-3 px-8 rounded uppercase font-bold tracking-wider inline-flex items-center gap-2"
        >
          <span>QUAY LẠI TRANG CHỦ VEYRA</span>
        </Link>
      </div>

      {/* Change Password Modal */}
      {isPasswordModalOpen && (
        <ChangePasswordModal
          isOpen={isPasswordModalOpen}
          email={account?.email || currentUser.email || ""}
          provider={account?.provider || currentUser.provider}
          hasPasswordProvider={hasPasswordProvider}
          onClose={() => setIsPasswordModalOpen(false)}
          onSuccess={(msg) => showToast("success", msg, "Bảo Mật Tài Khoản")}
        />
      )}
    </div>
  );
}
