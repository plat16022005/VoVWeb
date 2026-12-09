"use client";

import { useCallback, useRef, useState } from "react";
import StarCanvas from "@/components/common/StarCanvas";
import AdminSidebar from "../AdminSidebar";
import AnalyticsDashboardContent from "@/components/analytics/AnalyticsDashboardContent";

export default function AdminAnalyticsView() {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (type: "success" | "error" | "info", message: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ type, message });
      toastTimerRef.current = setTimeout(() => setToast(null), 4000);
    },
    []
  );

  return (
    <div className="relative min-h-screen bg-[#060814] text-white flex flex-col selection:bg-[#3fe9d6]/30 selection:text-white">
      <div className="fixed inset-0 z-0 pointer-events-none opacity-40">
        <StarCanvas />
      </div>

      <AdminSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col lg:pl-72 z-10 transition-all">
        <header className="sticky top-0 z-30 w-full h-20 bg-[#070919]/80 backdrop-blur-xl border-b border-[#3fe9d6]/20 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white"
              aria-label="Mở menu quản trị"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>

            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                <span>VOV CORE</span>
                <span>/</span>
                <span className="text-[#3fe9d6]">TỔNG HÀNH DINH</span>
                <span>/</span>
                <span className="text-[#f5c767]">THỐNG KÊ &amp; BÁO CÁO</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold font-[family-name:var(--font-rajdhani)] text-white tracking-wide uppercase flex items-center gap-2.5">
                TRUNG TÂM PHÂN TÍCH &amp; THỐNG KÊ GAME
                <span className="text-xs font-mono font-normal px-2 py-0.5 rounded-full bg-[#3fe9d6]/10 text-[#3fe9d6] border border-[#3fe9d6]/30">
                  KPI Live
                </span>
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0b0e24] border border-white/10 text-xs font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="text-slate-400">Hệ Thống Dữ Liệu:</span>
            <span className="text-emerald-400 font-semibold">Đã Kết Nối</span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <AnalyticsDashboardContent
            portal="admin"
            canViewOverview={true}
            canViewGameplay={true}
            canViewRetention={true}
            canViewPlayerDetail={true}
            canRebuild={true}
            onToast={showToast}
          />
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl bg-[#090d24] border border-[#3fe9d6]/50 text-white text-xs font-mono shadow-2xl flex items-center gap-2.5">
          <span
            className={`w-2 h-2 rounded-full ${
              toast.type === "error"
                ? "bg-rose-400"
                : toast.type === "success"
                  ? "bg-emerald-400"
                  : "bg-[#3fe9d6]"
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
