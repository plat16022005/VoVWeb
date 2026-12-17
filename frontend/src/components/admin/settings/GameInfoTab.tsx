"use client";

import { useRef, useState } from "react";
import { GameInfoConfig } from "@/services/settings.service";
import { soundEngine } from "@/services/audio.service";
import {
  formatWebGameBytes,
  getYouTubeEmbedUrl,
  isSafeHttpUrl,
  webGameService,
} from "@/services/webGame.service";

interface GameInfoTabProps {
  gameInfo: GameInfoConfig;
  isAdmin: boolean;
  onSave: (data: Partial<GameInfoConfig>) => Promise<void>;
  saving: boolean;
}

const MAX_TRAILER_SIZE_BYTES = 300 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export default function GameInfoTab({
  gameInfo,
  isAdmin,
  onSave,
  saving,
}: GameInfoTabProps) {
  const [formData, setFormData] = useState<GameInfoConfig>({ ...gameInfo });
  const trailerInputRef = useRef<HTMLInputElement>(null);
  const [uploadingTrailer, setUploadingTrailer] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadError, setUploadError] = useState("");

  const handleChange = <K extends keyof GameInfoConfig>(
    field: K,
    value: GameInfoConfig[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectTrailerFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file || !isAdmin) return;

    setUploadError("");
    setUploadStatus("");

    const contentType = (file.type || "").trim().toLowerCase();
    if (!ALLOWED_VIDEO_TYPES.has(contentType)) {
      setUploadError("Chỉ hỗ trợ video định dạng MP4, WebM hoặc MOV.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_TRAILER_SIZE_BYTES) {
      setUploadError(
        "Dung lượng video trailer vượt quá giới hạn tối đa 300 MB."
      );
      return;
    }

    setUploadingTrailer(true);
    setUploadProgress(0);
    setUploadStatus(
      `Đang chuẩn bị tải video (${formatWebGameBytes(file.size)})...`
    );

    try {
      const presign = await webGameService.createTrailerUploadUrl({
        fileName: file.name,
        contentType,
        fileSize: file.size,
      });

      setUploadStatus("Đang tải video trailer lên kho lưu trữ...");
      await webGameService.uploadTrailerFile(
        presign.uploadUrl,
        file,
        (pct) => {
          setUploadProgress(pct);
        }
      );

      setFormData((prev) => ({ ...prev, trailerUrl: presign.publicUrl }));
      setUploadStatus(
        "Đã tải lên video trailer. Bấm \"Lưu Cấu Hình Game & Tải Về\" để áp dụng lên trang chủ."
      );
      if (trailerInputRef.current) trailerInputRef.current.value = "";
    } catch (reason: unknown) {
      setUploadError(
        reason instanceof Error
          ? reason.message
          : "Không thể tải video trailer lên máy chủ."
      );
      setUploadStatus("");
    } finally {
      setUploadingTrailer(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || uploadingTrailer) return;
    soundEngine.playClick();
    void onSave(formData);
  };

  const youtubePreviewUrl = getYouTubeEmbedUrl(formData.trailerUrl);
  const hasDirectVideoPreview =
    !youtubePreviewUrl && isSafeHttpUrl(formData.trailerUrl);

  const normalizedForceVersion = (() => {
    const cleaned = (formData.currentVersion || "").trim().replace(/^v/i, "").trim();
    const match = /^(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[\s\-+].*)?$/.exec(cleaned);
    if (!match) return null;
    const base = `${Number(match[1])}.${Number(match[2])}.${match[3] !== undefined ? Number(match[3]) : 0}`;
    return match[4] !== undefined ? `${base}.${Number(match[4])}` : base;
  })();

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* 1. Phiên bản Client */}
      <div className="p-6 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-white/10 shadow-xl space-y-4">
        <h3 className="text-sm font-bold font-mono text-[#3fe9d6] uppercase tracking-wider flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3fe9d6]" />
          <span>Phiên Bản Game Client &amp; Bản Build</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Tên Trò Chơi
            </label>
            <input
              type="text"
              value={formData.gameTitle}
              onChange={(e) => handleChange("gameTitle", e.target.value)}
              disabled={!isAdmin}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Khẩu Hiệu / Slogan
            </label>
            <input
              type="text"
              value={formData.slogan}
              onChange={(e) => handleChange("slogan", e.target.value)}
              disabled={!isAdmin}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Phiên Bản Client Khả Dụng (Game Version)
            </label>
            <input
              type="text"
              value={formData.currentVersion}
              onChange={(e) => handleChange("currentVersion", e.target.value)}
              disabled={!isAdmin}
              placeholder="VD: v1.0.4"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Mã Bản Build (Build Version)
            </label>
            <input
              type="text"
              value={formData.unityBuild}
              onChange={(e) => handleChange("unityBuild", e.target.value)}
              disabled={!isAdmin}
              placeholder="VD: v1.0.4 - Build #142"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>
        </div>

        {/* Cờ Force Update */}
        <div className="pt-2 space-y-2.5">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.forceUpdate}
              onChange={(e) => handleChange("forceUpdate", e.target.checked)}
              disabled={!isAdmin}
              className="w-4 h-4 rounded border-slate-600 bg-black/40 text-[#3fe9d6] focus:ring-0 cursor-pointer accent-[#3fe9d6]"
            />
            <div>
              <span className="text-xs sm:text-sm font-medium text-white block">
                Bắt Buộc Cập Nhật Client (Force Client Update)
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Khi bật, các bản game Client có phiên bản thấp hơn phiên bản
                trên sẽ hiển thị thông báo yêu cầu tải bản mới nhất trước khi
                vào game.
              </span>
            </div>
          </label>

          {formData.forceUpdate && (
            <div
              className={`ml-7 px-3.5 py-2 rounded-xl border text-xs font-mono ${normalizedForceVersion
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                }`}
            >
              {normalizedForceVersion
                ? `Sau khi lưu, Game Client phải đạt phiên bản tối thiểu ${normalizedForceVersion} mới có thể đăng nhập.`
                : "Phiên bản hiện tại chưa đúng định dạng số (ví dụ: 1.0.4 hoặc v1.0.4) nên chưa thể bật bắt buộc cập nhật."}
            </div>
          )}
        </div>
      </div>

      {/* 2. Đường Dẫn Tải Game Chính Thức */}
      <div className="p-6 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-[#f5c767]/25 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold font-mono text-[#f5c767] uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#f5c767]" />
            <span>Đường Dẫn Tải Game Trang Chủ (PC &amp; Android)</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Hiển thị khi người chơi bấm nút &quot;Tải Game Ngay&quot; ở Trang Chủ
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#050716]/80 border border-white/10 space-y-2">
            <label
              htmlFor="download-pc-url"
              className="block text-xs font-mono font-bold text-[#f5c767]"
            >
              Link Tải Bản PC (Windows — .exe / .zip / Drive)
            </label>
            <input
              id="download-pc-url"
              type="url"
              value={formData.downloadPcUrl}
              onChange={(e) => handleChange("downloadPcUrl", e.target.value)}
              disabled={!isAdmin}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#f5c767] disabled:opacity-60"
            />
          </div>

          <div className="p-4 rounded-xl bg-[#050716]/80 border border-white/10 space-y-2">
            <label
              htmlFor="download-android-url"
              className="block text-xs font-mono font-bold text-[#3fe9d6]"
            >
              Link Tải Bản Android (APK / Google Play)
            </label>
            <input
              id="download-android-url"
              type="url"
              value={formData.downloadAndroidUrl}
              onChange={(e) =>
                handleChange("downloadAndroidUrl", e.target.value)
              }
              disabled={!isAdmin}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="download-ios-url"
            className="block text-xs font-mono text-slate-300 mb-1.5"
          >
            Link Tải iOS (App Store / TestFlight — Tùy chọn)
          </label>
          <input
            id="download-ios-url"
            type="url"
            value={formData.downloadIosUrl}
            onChange={(e) => handleChange("downloadIosUrl", e.target.value)}
            disabled={!isAdmin}
            placeholder="https://testflight.apple.com/..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
          />
        </div>
      </div>

      {/* 3. Video Trailer Chính Thức Trang Chủ */}
      <div className="p-6 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-[#3fe9d6]/25 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold font-mono text-[#3fe9d6] uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3fe9d6]" />
            <span>Video Trailer Chính Thức Trang Chủ</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Hỗ trợ tải video trực tiếp (MP4/WebM/MOV tối đa 300MB) hoặc dán link
            YouTube
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={trailerInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => void handleSelectTrailerFile(e)}
                disabled={!isAdmin || uploadingTrailer}
                className="sr-only"
                aria-label="Chọn tệp video trailer"
              />
              <button
                type="button"
                disabled={!isAdmin || uploadingTrailer}
                onClick={() => trailerInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 text-[#3fe9d6] border border-[#3fe9d6]/40 text-xs font-mono font-bold transition-all disabled:opacity-50 cursor-pointer"
              >
                {uploadingTrailer
                  ? `Đang tải video ${uploadProgress}%`
                  : "Tải Video Trailer Lên"}
              </button>

              {formData.trailerUrl && isAdmin && (
                <button
                  type="button"
                  disabled={uploadingTrailer}
                  onClick={() => {
                    handleChange("trailerUrl", "");
                    setUploadStatus("");
                    setUploadError("");
                  }}
                  className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-mono transition-all cursor-pointer"
                >
                  Xóa Trailer
                </button>
              )}
            </div>

            {uploadingTrailer && (
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#3fe9d6] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            {uploadStatus && (
              <p className="text-xs font-mono text-emerald-300">
                {uploadStatus}
              </p>
            )}
            {uploadError && (
              <p
                role="alert"
                className="text-xs font-mono text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2"
              >
                {uploadError}
              </p>
            )}

            <div>
              <label
                htmlFor="trailer-url"
                className="block text-xs font-mono text-slate-300 mb-1.5"
              >
                Đường Dẫn Video Trailer (URL trực tiếp hoặc YouTube)
              </label>
              <input
                id="trailer-url"
                type="url"
                value={formData.trailerUrl}
                onChange={(e) => handleChange("trailerUrl", e.target.value)}
                disabled={!isAdmin}
                placeholder="https://... hoặc https://youtube.com/watch?v=..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trailer-title"
                  className="block text-xs font-mono text-slate-300 mb-1.5"
                >
                  Tiêu Đề Trailer
                </label>
                <input
                  id="trailer-title"
                  type="text"
                  value={formData.trailerTitle}
                  onChange={(e) => handleChange("trailerTitle", e.target.value)}
                  disabled={!isAdmin}
                  placeholder="TRAILER CHÍNH THỨC: VALKYRIA OF VEYRA"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="trailer-desc"
                  className="block text-xs font-mono text-slate-300 mb-1.5"
                >
                  Mô Tả Ngắn Trailer
                </label>
                <input
                  id="trailer-desc"
                  type="text"
                  value={formData.trailerDescription}
                  onChange={(e) =>
                    handleChange("trailerDescription", e.target.value)
                  }
                  disabled={!isAdmin}
                  placeholder="Mô tả hiển thị dưới khung video..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="text-xs font-mono text-slate-400 mb-1.5">
              Xem Trước Trailer
            </div>
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black/80 border border-white/10 flex items-center justify-center">
              {youtubePreviewUrl ? (
                <iframe
                  src={youtubePreviewUrl.replace("autoplay=1", "autoplay=0")}
                  title="Xem trước Trailer"
                  className="w-full h-full border-0"
                  allow="encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : hasDirectVideoPreview ? (
                <video
                  src={formData.trailerUrl}
                  controls
                  preload="metadata"
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <span className="text-xs font-mono text-slate-500 px-4 text-center">
                  Chưa có video trailer. Hãy tải file MP4/WebM/MOV hoặc dán link
                  YouTube.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Kênh Cộng Đồng & Mạng Xã Hội */}
      <div className="p-6 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-white/10 shadow-xl space-y-4">
        <h3 className="text-sm font-bold font-mono text-[#3fe9d6] uppercase tracking-wider flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3fe9d6]" />
          <span>Kênh Truyền Thông &amp; Mạng Xã Hội Chính Thức</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Máy Chủ Discord Chỉ Huy
            </label>
            <input
              type="url"
              value={formData.discordUrl}
              onChange={(e) => handleChange("discordUrl", e.target.value)}
              disabled={!isAdmin}
              placeholder="https://discord.gg/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Trang Facebook Fanpage
            </label>
            <input
              type="url"
              value={formData.facebookUrl}
              onChange={(e) => handleChange("facebookUrl", e.target.value)}
              disabled={!isAdmin}
              placeholder="https://facebook.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-300 mb-1.5">
              Kênh YouTube Chính Thức
            </label>
            <input
              type="url"
              value={formData.youtubeUrl}
              onChange={(e) => handleChange("youtubeUrl", e.target.value)}
              disabled={!isAdmin}
              placeholder="https://youtube.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0e122b] border border-white/10 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-[#3fe9d6] disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      {/* Nút lưu */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!isAdmin || saving || uploadingTrailer}
          className={`px-6 py-2.5 rounded-xl font-bold font-mono text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg ${isAdmin && !saving && !uploadingTrailer
              ? "bg-gradient-to-r from-[#3fe9d6] to-[#0ea5e9] text-[#060814] hover:shadow-[0_0_20px_rgba(63,233,214,0.5)] cursor-pointer"
              : "bg-slate-700/50 text-slate-400 cursor-not-allowed"
            }`}
        >
          {saving ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-[#060814] border-t-transparent rounded-full animate-spin" />
              <span>Đang Lưu...</span>
            </>
          ) : (
            <span>Lưu Cấu Hình Game &amp; Tải Về</span>
          )}
        </button>
      </div>
    </form>
  );
}
