"use client";

import Image from "next/image";
import {
  GameReleaseConfig,
  getYouTubeEmbedUrl,
  isSafeHttpUrl,
} from "@/services/webGame.service";

interface TrailerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPlayModal: () => void;
  releaseConfig?: GameReleaseConfig | null;
}

const DEFAULT_TRAILER_TITLE = "TRAILER CHÍNH THỨC: VALKYRIA OF VEYRA";
const DEFAULT_TRAILER_DESC =
  "Sát cánh cùng các nữ chiến binh Valkyria trong các trận chiến chiến thuật theo lượt (Turn-Based RPG) đỉnh cao.";

export default function TrailerModal({
  isOpen,
  onClose,
  onOpenPlayModal,
  releaseConfig,
}: TrailerModalProps) {
  if (!isOpen) return null;

  const trailerUrl = releaseConfig?.trailerUrl?.trim() || "";
  const trailerTitle =
    releaseConfig?.trailerTitle?.trim() || DEFAULT_TRAILER_TITLE;
  const trailerDescription =
    releaseConfig?.trailerDescription?.trim() || DEFAULT_TRAILER_DESC;
  const youtubeEmbedUrl = getYouTubeEmbedUrl(trailerUrl);
  const hasDirectVideo = !youtubeEmbedUrl && isSafeHttpUrl(trailerUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trailer-modal-title"
        className="relative w-full max-w-4xl bg-[#090d24] border border-[#f5c767]/40 rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0d1336]">
          <div className="flex items-center gap-2">
            <span className="hsr-diamond" />
            <h4
              id="trailer-modal-title"
              className="font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wide"
            >
              {trailerTitle}
            </h4>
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

        {/* Video Player Container */}
        <div className="relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
          {youtubeEmbedUrl ? (
            <iframe
              src={youtubeEmbedUrl}
              title={trailerTitle}
              className="w-full h-full border-0"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : hasDirectVideo ? (
            <video
              src={trailerUrl}
              controls
              autoPlay
              playsInline
              poster="/images/hero_bg.jpg"
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <>
              <Image
                src="/images/hero_bg.jpg"
                alt="Trailer keyframe"
                fill
                className="object-cover opacity-60"
              />
              <div className="relative z-10 text-center p-6">
                <div className="w-20 h-20 mx-auto rounded-full bg-[#f5c767]/20 border-2 border-[#f5c767] flex items-center justify-center text-[#f5c767] shadow-[0_0_30px_rgba(245,199,103,0.5)] mb-4">
                  <svg
                    className="w-8 h-8 translate-x-0.5"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                <h5 className="text-xl font-bold text-white uppercase font-[family-name:var(--font-rajdhani)]">
                  VALKYRIA OF VEYRA — OFFICIAL CINEMATIC TRAILER
                </h5>
                <p className="text-xs text-slate-300 mt-2 max-w-md mx-auto">
                  {trailerDescription}
                </p>
                <p className="text-[11px] font-mono text-[#f5c767] mt-3">
                  Video trailer chính thức đang được cập nhật.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-[#0d1336] flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            {trailerDescription}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPlayModal();
            }}
            className="hsr-btn-gold py-1.5 px-4 text-xs font-bold shrink-0 cursor-pointer"
          >
            <span>CHƠI GAME NGAY</span>
          </button>
        </div>
      </div>
    </div>
  );
}
