"use client";

import {
  GameReleaseConfig,
  isSafeHttpUrl,
} from "@/services/webGame.service";
import { soundEngine } from "@/services/audio.service";

interface DownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  releaseConfig: GameReleaseConfig | null;
  onPlayWeb?: () => void;
}

export default function DownloadModal({
  isOpen,
  onClose,
  releaseConfig,
  onPlayWeb,
}: DownloadModalProps) {
  if (!isOpen) return null;

  const pcUrl = releaseConfig?.downloadPcUrl?.trim() || "";
  const androidUrl = releaseConfig?.downloadAndroidUrl?.trim() || "";
  const pcReady = isSafeHttpUrl(pcUrl);
  const androidReady = isSafeHttpUrl(androidUrl);
  const versionLabel = releaseConfig?.currentVersion?.trim() || "v1.0";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="download-modal-title"
        className="relative w-full max-w-2xl bg-[#090d24] border border-[#f5c767]/40 rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0d1336]">
          <div className="flex items-center gap-2.5">
            <span className="hsr-diamond" />
            <h4
              id="download-modal-title"
              className="font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wide text-base sm:text-lg"
            >
              TẢI GAME VALKYRIA OF VEYRA
            </h4>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#f5c767]/15 text-[#f5c767] border border-[#f5c767]/30">
              {versionLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="text-slate-400 hover:text-white text-2xl font-bold leading-none cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* Body: 2 Platform Options (PC & Android) */}
        <div className="p-6 space-y-5">
          <p className="text-xs sm:text-sm text-slate-300 text-center">
            Chọn phiên bản phù hợp với thiết bị của Chỉ Huy để tải bộ cài đặt
            chính thức:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Option 1: PC */}
            <div className="rounded-xl p-5 bg-[#050716]/90 border border-[#f5c767]/30 flex flex-col justify-between gap-4 hover:border-[#f5c767]/60 transition-all">
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-[#f5c767]/15 border border-[#f5c767]/40 flex items-center justify-center text-[#f5c767]">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div>
                  <h5 className="text-lg font-bold text-white uppercase font-[family-name:var(--font-rajdhani)]">
                    Phiên Bản PC
                  </h5>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Windows 64-bit · Trải nghiệm chiến thuật Turn-Based RPG sắc
                    nét và ổn định.
                  </p>
                </div>
              </div>

              {pcReady ? (
                <a
                  href={pcUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => soundEngine.playClick()}
                  className="hsr-btn-gold w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-center justify-center cursor-pointer"
                >
                  <span>TẢI BẢN PC NGAY</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-slate-500 cursor-not-allowed"
                >
                  Đang cập nhật link tải PC
                </button>
              )}
            </div>

            {/* Option 2: Android */}
            <div className="rounded-xl p-5 bg-[#050716]/90 border border-[#3fe9d6]/30 flex flex-col justify-between gap-4 hover:border-[#3fe9d6]/60 transition-all">
              <div className="space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-[#3fe9d6]/15 border border-[#3fe9d6]/40 flex items-center justify-center text-[#3fe9d6]">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M12 18h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div>
                  <h5 className="text-lg font-bold text-white uppercase font-[family-name:var(--font-rajdhani)]">
                    Phiên Bản Android
                  </h5>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Gói cài đặt APK · Sát cánh cùng các Valkyria mọi lúc mọi
                    nơi.
                  </p>
                </div>
              </div>

              {androidReady ? (
                <a
                  href={androidUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => soundEngine.playClick()}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#3fe9d6] to-[#0ea5e9] text-[#050716] font-bold text-xs sm:text-sm uppercase tracking-wider text-center flex items-center justify-center hover:brightness-110 transition-all shadow-[0_0_18px_rgba(63,233,214,0.3)] cursor-pointer"
                >
                  TẢI BẢN ANDROID NGAY
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-slate-500 cursor-not-allowed"
                >
                  Đang cập nhật link tải Android
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#0d1336] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-slate-400 font-mono">
            Thể loại: Nhập Vai Chiến Thuật Theo Lượt (Unity Engine)
          </span>
          {onPlayWeb && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
                onPlayWeb();
              }}
              className="text-[#3fe9d6] hover:text-white font-mono font-semibold cursor-pointer"
            >
              Chơi trực tiếp trên trình duyệt →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
