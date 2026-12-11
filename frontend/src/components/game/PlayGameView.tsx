"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ActiveWebGameBuild, webGameService } from "@/services/webGame.service";

interface UnityLoadingMessage {
  source?: string;
  type?: string;
  progress?: number;
}

export default function PlayGameView() {
  const [build, setBuild] = useState<ActiveWebGameBuild | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gameProgress, setGameProgress] = useState<number | null>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [gameReady, setGameReady] = useState(false);
  const [gameFailed, setGameFailed] = useState(false);

  useEffect(() => {
    let active = true;
    webGameService
      .getActiveBuild()
      .then((result) => {
        if (!active) return;
        if (!result.indexUrl || result.available === false) {
          setError("Game hiện chưa được phát hành. Vui lòng quay lại sau.");
        } else {
          setBuild(result);
        }
      })
      .catch(() => {
        if (active) setError("Không thể kết nối tới game lúc này. Vui lòng thử lại sau.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!build) return;
    const gameOrigin = new URL(build.indexUrl).origin;
    const handleMessage = (event: MessageEvent<UnityLoadingMessage>) => {
      if (event.source !== document.querySelector<HTMLIFrameElement>("#vov-game-frame")?.contentWindow) return;
      if (event.origin !== gameOrigin || event.data?.source !== "vov-webgl") return;

      if (event.data.type === "progress" && typeof event.data.progress === "number") {
        setGameProgress(Math.max(0, Math.min(100, Math.round(event.data.progress * 100))));
      } else if (event.data.type === "ready") {
        setGameReady(true);
        setGameFailed(false);
      } else if (event.data.type === "error") {
        setGameFailed(true);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [build]);

  const showLoading = Boolean(build) && !gameReady && !gameFailed;
  const loadingTitle = gameProgress !== null
    ? "Đang tải dữ liệu game..."
    : frameLoaded
      ? "Đang khởi tạo thế giới Veyra..."
      : "Đang kết nối tới máy chủ game...";

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#04050d] text-white">
      {build && (
        <iframe
          id="vov-game-frame"
          key={build.buildId}
          title="Valkyria of Veyra Web Game"
          src={build.indexUrl}
          onLoad={() => setFrameLoaded(true)}
          onError={() => setGameFailed(true)}
          allow="autoplay; fullscreen; gamepad; clipboard-read; clipboard-write"
          allowFullScreen
          className="h-full w-full border-0"
        />
      )}

      {(loading || error || showLoading || gameFailed) && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#060714]/95 p-6 text-center backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#3fe9d6]/20 bg-[#090d24]/95 p-8 shadow-[0_0_60px_rgba(63,233,214,0.08)]">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#3fe9d6]">VALKYRIA OF VEYRA</p>
            <h1 className="mt-3 text-2xl font-bold text-white">
              {error ? "Chưa thể vào game" : gameFailed ? "Game chưa khởi động được" : loading ? "Đang chuẩn bị game" : loadingTitle}
            </h1>

            {loading || showLoading ? (
              <>
                <div className="mx-auto mt-7 flex h-14 w-14 items-center justify-center rounded-full border border-[#3fe9d6]/20 bg-[#3fe9d6]/5">
                  <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#3fe9d6]/20 border-t-[#3fe9d6]" />
                </div>
                <p className="mt-5 text-sm leading-6 text-slate-300">
                  {gameProgress !== null
                    ? `Đã tải ${gameProgress}% dữ liệu. Game sẽ tự mở khi khởi tạo xong.`
                    : "Lần đầu tải có thể mất vài phút vì trình duyệt đang nạp dữ liệu game. Vui lòng giữ trang này mở."}
                </p>
                <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
                  {gameProgress !== null ? (
                    <div className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767] transition-[width] duration-300" style={{ width: `${gameProgress}%` }} />
                  ) : (
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-[#3fe9d6]/40 to-[#f5c767]" />
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  {error || "Không thể khởi tạo game. Hãy tải lại trang; nếu lỗi vẫn còn, báo đội ngũ vận hành kiểm tra bản phát hành."}
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-[#f5c767] px-4 py-2.5 text-sm font-bold text-[#17120a] hover:bg-[#ffda83]">
                    Tải lại game
                  </button>
                  <Link href="/" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-slate-200 hover:border-[#f5c767]/50">
                    Về trang chủ
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
