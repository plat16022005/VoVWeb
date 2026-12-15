"use client";

import { useEffect, useRef, useState } from "react";
import StarCanvas from "@/components/common/StarCanvas";
import AdminSidebar from "@/components/admin/AdminSidebar";
import WebGameLogsTable from "@/components/admin/logs/WebGameLogsTable";
import {
  ActiveWebGameBuild,
  formatWebGameBytes,
  getWebGameRelativePath,
  instrumentUnityIndexHtml,
  webGameService,
} from "@/services/webGame.service";

export default function AdminWebGameView() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeBuild, setActiveBuild] = useState<ActiveWebGameBuild | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"publish" | "logs">("publish");
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);

  useEffect(() => {
    const input = inputRef.current;
    input?.setAttribute("webkitdirectory", "");
    input?.setAttribute("directory", "");
    void webGameService
      .getActiveBuild()
      .then((build) => setActiveBuild(build.available === false ? null : build))
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Không thể tải thông tin bản build.");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleUpload = async () => {
    const selected = inputRef.current?.files;
    if (!selected?.length) {
      setError("Hãy chọn thư mục build Unity WebGL trước.");
      return;
    }

    const files = Array.from(selected);
    const relativeEntries = files.map((file) => ({ file, path: getWebGameRelativePath(file) }));
    if (!relativeEntries.some(({ path }) => path === "index.html")) {
      setError("Thư mục được chọn cần chứa index.html ở cấp cao nhất.");
      return;
    }
    let fileEntries: Array<{ file: File; path: string }>;
    try {
      fileEntries = await Promise.all(relativeEntries.map(async ({ file, path }) => {
        if (path !== "index.html") return { file, path };
        const html = instrumentUnityIndexHtml(await file.text());
        return {
          path,
          file: new File([html], file.name, { type: file.type || "text/html", lastModified: file.lastModified }),
        };
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể chuẩn bị trang khởi chạy game.");
      return;
    }
    const totalBytes = fileEntries.reduce((sum, entry) => sum + entry.file.size, 0);
    if (totalBytes > 3_000_000_000) {
      setError("Tổng dung lượng thư mục vượt quá giới hạn 3 GB.");
      return;
    }

    setUploading(true);
    setProgress(0);
    setError("");
    setStatus("Đang chuẩn bị tải bản build...");
    try {
      const session = await webGameService.createUploadSession(
        fileEntries.map(({ file, path }) => ({ path, size: file.size }))
      );
      setLogsRefreshKey((prev) => prev + 1);
      const filesByPath = new Map(fileEntries.map((entry) => [entry.path, entry.file]));
      let nextIndex = 0;
      let completed = 0;
      setStatus(`Đang tải ${files.length.toLocaleString("vi-VN")} tệp lên kho lưu trữ...`);
      const worker = async () => {
        while (true) {
          const index = nextIndex++;
          if (index >= session.files.length) return;
          const target = session.files[index];
          const file = filesByPath.get(target.path);
          if (!file) throw new Error(`Không tìm thấy tệp ${target.path} trong thư mục đã chọn.`);
          await webGameService.uploadFile(target, file);
          completed++;
          setProgress(Math.round((completed / session.files.length) * 100));
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, session.files.length) }, worker));

      setStatus("Đang kích hoạt bản build mới...");
      const activated = await webGameService.activateBuild({
        buildId: session.buildId,
        indexUrl: session.indexUrl,
        fileCount: files.length,
        totalSizeBytes: totalBytes,
      });
      setActiveBuild(activated);
      setSelectedFiles([]);
      setLogsRefreshKey((prev) => prev + 1);
      setStatus("Đã cập nhật bản game trên trang chơi.");
      if (inputRef.current) inputRef.current.value = "";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tải bản build lên.");
      setStatus("");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full overflow-x-hidden bg-[#04050d] text-white">
      <StarCanvas />
      <div className="fixed left-1/3 top-1/4 h-[600px] w-[600px] rounded-full bg-gradient-to-tr from-[#3fe9d6]/10 to-[#9b51e0]/10 blur-[140px] pointer-events-none" />
      <AdminSidebar isMobileOpen={isMobileSidebarOpen} onCloseMobile={() => setIsMobileSidebarOpen(false)} />
      <div className="z-10 flex min-h-screen w-full flex-1 flex-col lg:pl-72">
        <header className="sticky top-0 flex h-16 items-center border-b border-white/10 bg-[#060814]/90 px-4 backdrop-blur-xl sm:px-6">
          <button type="button" onClick={() => setIsMobileSidebarOpen(true)} className="mr-3 rounded-lg border border-white/10 p-2 text-slate-300 lg:hidden" aria-label="Mở thanh quản trị">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <span className="text-sm font-semibold text-white">Quản trị · Game WebGL</span>
        </header>
        <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header className="rounded-2xl border border-[#3fe9d6]/20 bg-[#090d24]/80 p-6">
        <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#3fe9d6]">Quản trị game web</p>
        <h1 className="mt-2 text-2xl font-bold text-white">Bản game Unity WebGL</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-400">
          Tải nguyên thư mục build để giữ lại trang khởi chạy, cấu hình đăng nhập, thư mục Build và StreamingAssets.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setActiveSubTab("publish")}
            className={`px-4 py-2 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${
              activeSubTab === "publish"
                ? "bg-[#3fe9d6] text-[#050716] border-[#3fe9d6]"
                : "bg-white/5 text-slate-300 border-white/10 hover:border-[#3fe9d6]/40 hover:text-white"
            }`}
          >
            Phát Hành Bản Build
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("logs")}
            className={`px-4 py-2 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${
              activeSubTab === "logs"
                ? "bg-[#f5c767] text-[#050716] border-[#f5c767]"
                : "bg-white/5 text-slate-300 border-white/10 hover:border-[#f5c767]/40 hover:text-white"
            }`}
          >
            Nhật Ký Tải Lên &amp; Lịch Sử
          </button>
        </div>
      </header>

      {activeSubTab === "logs" ? (
        <WebGameLogsTable refreshTrigger={logsRefreshKey} />
      ) : (
      <section className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
        <div className="rounded-2xl border border-white/10 bg-[#090d24]/80 p-6">
          <h2 className="text-lg font-semibold text-white">Tải bản build mới</h2>
          <p className="mt-2 text-xs leading-6 text-slate-400">
            Chọn thư mục Unity WebGL có <code className="text-[#f5c767]">index.html</code> ở gốc. Tệp được tải trực tiếp lên kho lưu trữ; máy chủ ứng dụng không nhận toàn bộ gói game.
          </p>
          <input ref={inputRef} type="file" multiple onChange={(event) => setSelectedFiles(Array.from(event.target.files || []))} className="sr-only" aria-label="Chọn thư mục build Unity WebGL" />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="mt-5 rounded-xl border border-[#3fe9d6]/40 bg-[#3fe9d6]/10 px-4 py-2.5 text-sm font-semibold text-[#3fe9d6] hover:bg-[#3fe9d6]/20 disabled:opacity-50"
          >
            Chọn thư mục build
          </button>
          {selectedFiles.length ? (
            <p className="mt-3 text-xs text-slate-400">
              {selectedFiles.length.toLocaleString("vi-VN")} tệp · {formatWebGameBytes(selectedFiles.reduce((sum, file) => sum + file.size, 0))}
            </p>
          ) : null}
          <button
            type="button"
            disabled={uploading}
            onClick={() => void handleUpload()}
            className="mt-4 block w-full rounded-xl bg-gradient-to-r from-[#f5c767] to-[#f0a84b] px-4 py-3 text-sm font-bold text-[#17120a] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? `Đang tải ${progress}%` : "Tải lên và phát hành"}
          </button>
          {uploading && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#3fe9d6] transition-all" style={{ width: `${progress}%` }} /></div>}
          {status && <p className="mt-3 text-xs text-emerald-300">{status}</p>}
          {error && <p role="alert" className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#090d24]/80 p-6">
          <h2 className="text-lg font-semibold text-white">Bản đang phát hành</h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-400">Đang tải trạng thái...</p>
          ) : activeBuild ? (
            <div className="mt-4 space-y-3 text-sm">
              <p className="text-emerald-300">Đang hoạt động</p>
              <p className="text-slate-300">{activeBuild.fileCount.toLocaleString("vi-VN")} tệp · {formatWebGameBytes(activeBuild.totalSizeBytes)}</p>
              <p className="text-xs text-slate-500">Cập nhật {new Date(activeBuild.uploadedAt).toLocaleString("vi-VN")}</p>
              <a href="/play" target="_blank" rel="noreferrer" className="inline-flex rounded-lg border border-white/15 px-3 py-2 text-xs text-white hover:border-[#f5c767]/50">Mở trang chơi ↗</a>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">Chưa có bản build được phát hành.</p>
          )}
        </div>
      </section>
      )}
        </main>
      </div>
    </div>
  );
}
