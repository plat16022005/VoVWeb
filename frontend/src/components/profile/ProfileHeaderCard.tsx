"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, KeyRound, LogOut, ShieldCheck } from "./ProfileIcons";
import { soundEngine } from "@/services/audio.service";
import type { MyProfileAccountInfo } from "@/services/playerData.service";

interface ProfileHeaderCardProps {
  account: MyProfileAccountInfo;
  hasPasswordProvider: boolean;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
  onCopySuccess: (message: string) => void;
}

function getRoleBadgeConfig(role?: string) {
  const normalized = role?.trim().toLowerCase();
  switch (normalized) {
    case "admin":
      return {
        label: "Admin · Quản Trị Viên",
        badgeClass:
          "bg-red-500/20 text-red-300 border-red-500/50 shadow-[0_0_12px_rgba(239,68,68,0.3)]",
      };
    case "manager":
      return {
        label: "Manager · Quản Lý",
        badgeClass:
          "bg-[#f5c767]/20 text-[#f5c767] border-[#f5c767]/50 shadow-[0_0_12px_rgba(245,199,103,0.3)]",
      };
    case "player":
    default:
      return {
        label: "Player · Chỉ Huy",
        badgeClass:
          "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/40 shadow-[0_0_12px_rgba(63,233,214,0.25)]",
      };
  }
}

export default function ProfileHeaderCard({
  account,
  hasPasswordProvider,
  onOpenChangePassword,
  onSignOut,
  onCopySuccess,
}: ProfileHeaderCardProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  const roleBadge = getRoleBadgeConfig(account.role);
  const normalizedRole = account.role.trim().toLowerCase();
  const isActive = account.status.trim().toLowerCase() !== "banned";

  const handleCopyUid = () => {
    if (!account.uid) return;
    soundEngine.playClick();
    navigator.clipboard?.writeText(account.uid);
    setCopiedCode(true);
    onCopySuccess("Đã sao chép UID vào bộ nhớ tạm!");
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="hsr-card p-6 sm:p-8 rounded-2xl backdrop-blur-2xl bg-[#090b1c]/90 border border-[#f5c767]/30 shadow-[0_20px_60px_rgba(0,0,0,0.85)] relative overflow-hidden mb-6">
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f5c767] to-transparent shadow-[0_0_15px_#f5c767]" />

      <div className="flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8">
        {/* Monogram Avatar */}
        <div className="relative group shrink-0">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-tr from-[#f5c767] via-[#9b51e0] to-[#3fe9d6] p-[2px] shadow-[0_0_25px_rgba(245,199,103,0.4)]">
            <div className="w-full h-full bg-[#070919] rounded-2xl flex items-center justify-center text-4xl sm:text-5xl font-extrabold text-[#f5c767] font-mono select-none">
              {account.username ? account.username[0].toUpperCase() : "V"}
            </div>
          </div>
          <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-md bg-[#050714] border border-emerald-400/50 text-[10px] font-mono font-bold text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.35)]">
            {isActive ? "HOẠT ĐỘNG" : "TẠM KHÓA"}
          </div>
        </div>

        {/* Basic Identity */}
        <div className="flex-1 text-center md:text-left space-y-2.5 min-w-0">
          <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3 justify-center md:justify-start flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white font-[family-name:var(--font-rajdhani)] uppercase tracking-wider truncate">
              {account.username}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 self-center md:self-auto px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-full border transition-all ${roleBadge.badgeClass}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span>{roleBadge.label}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-xs text-slate-400 font-mono">
            <p>
              Email:{" "}
              <span className="text-slate-200">
                {account.email || "Chưa liên kết Email"}
              </span>
            </p>
            {account.playerCode && (
              <p>
                Mã Chỉ Huy:{" "}
                <span className="text-[#f5c767]">{account.playerCode}</span>
              </p>
            )}
          </div>

          {/* UID tài khoản từ Authentication */}
          <div className="inline-flex items-center gap-2 pt-0.5 flex-wrap justify-center md:justify-start">
            <span className="text-xs font-mono text-slate-400">UID:</span>
            <code className="text-xs font-mono text-[#3fe9d6] bg-[#050714] px-2.5 py-1 rounded border border-white/10 select-all">
              {account.uid}
            </code>
            <button
              type="button"
              onClick={handleCopyUid}
              className="inline-flex items-center gap-1 text-[11px] font-mono uppercase px-2.5 py-1 rounded border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3 h-3 text-[#3fe9d6]" />
                  <span>Đã Chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Sao Chép</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
          {normalizedRole === "admin" && (
            <Link
              href="/admin"
              onClick={() => soundEngine.playClick()}
              className="px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-lg border border-[#3fe9d6]/50 text-[#3fe9d6] bg-[#3fe9d6]/10 hover:bg-[#3fe9d6]/20 transition-all flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(63,233,214,0.25)]"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Vào Trang Quản Trị</span>
            </Link>
          )}
          {normalizedRole === "manager" && (
            <Link
              href="/manager"
              onClick={() => soundEngine.playClick()}
              className="px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-lg border border-[#3fe9d6]/50 text-[#3fe9d6] bg-[#3fe9d6]/10 hover:bg-[#3fe9d6]/20 transition-all flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(63,233,214,0.25)]"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Vào Khu Vực Quản Lý</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenChangePassword();
            }}
            className="px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-lg border border-[#f5c767]/40 text-[#f5c767] hover:bg-[#f5c767]/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {hasPasswordProvider ? "Đổi Mật Khẩu" : "Bảo Mật Mật Khẩu"}
            </span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-lg border border-red-500/35 text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng Xuất</span>
          </button>
        </div>
      </div>
    </div>
  );
}
