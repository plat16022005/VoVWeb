import { auth } from "@/lib/firebase";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export interface ActiveWebGameBuild {
  buildId: string;
  indexUrl: string;
  uploadedAt: string;
  fileCount: number;
  totalSizeBytes: number;
  available?: boolean;
}

export interface WebGameUploadFile {
  path: string;
  size: number;
}

export interface WebGameUploadTarget {
  path: string;
  uploadUrl: string;
  publicUrl: string;
  contentType: string;
  contentEncoding?: "br" | "gzip";
}

export type WebGameLogAction =
  | "CREATE_UPLOAD_SESSION"
  | "ACTIVATE_BUILD"
  | "HISTORICAL_BUILD"
  | "UPDATE_RELEASE_CONFIG";

export type WebGameLogSource = "audit" | "history";

export interface GameReleaseConfig {
  gameTitle: string;
  slogan: string;
  currentVersion: string;
  unityBuild: string;
  forceUpdate: boolean;
  downloadPcUrl: string;
  downloadAndroidUrl: string;
  downloadIosUrl: string;
  trailerUrl: string;
  trailerTitle: string;
  trailerDescription: string;
  discordUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  updatedBy: string;
  updatedAt: string;
}

export interface TrailerVideoPresignResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: string;
  expiresInSeconds: number;
}

export interface WebGameActivityLog {
  id: string;
  action: WebGameLogAction;
  actionTitle: string;
  buildId: string;
  fileCount: number;
  totalSizeBytes: number;
  isActive: boolean;
  hasIndexHtml?: boolean;
  previousBuildId?: string;
  source: WebGameLogSource;
  details: string;
  performedBy: string;
  performedByName?: string;
  timestamp: number;
  createdAt: string;
}

export function getWebGameLogActionMeta(action: WebGameLogAction): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (action) {
    case "ACTIVATE_BUILD":
      return {
        label: "Phát Hành Mới",
        badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
        dotClass: "bg-emerald-400",
      };
    case "CREATE_UPLOAD_SESSION":
      return {
        label: "Khởi Tạo Tải Lên",
        badgeClass: "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/30",
        dotClass: "bg-[#3fe9d6]",
      };
    case "UPDATE_RELEASE_CONFIG":
      return {
        label: "Cập Nhật Phát Hành",
        badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
        dotClass: "bg-sky-400",
      };
    case "HISTORICAL_BUILD":
    default:
      return {
        label: "Lịch Sử Khôi Phục",
        badgeClass: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/30",
        dotClass: "bg-[#f5c767]",
      };
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (auth && typeof auth.authStateReady === "function") {
    await auth.authStateReady();
  }
  const token = await auth?.currentUser?.getIdToken();
  const response = await fetch(`${API_BASE_URL}/web-game${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.message === "string"
        ? data.message
        : `Yêu cầu không thành công (${response.status}).`
    );
  }
  return data as T;
}

export function getWebGameRelativePath(file: File): string {
  const relativePath = (file as File & { webkitRelativePath?: string })
    .webkitRelativePath;
  if (!relativePath) return file.name;
  return relativePath.split("/").slice(1).join("/");
}

export function getWebGameContentEncoding(path: string): "br" | "gzip" | undefined {
  const lower = path.toLowerCase();
  if (lower.endsWith(".br")) return "br";
  if (lower.endsWith(".gz")) return "gzip";
  return undefined;
}

const UNITY_LOADING_BRIDGE = `(function () {
  var originalCreateUnityInstance = window.createUnityInstance;
  if (typeof originalCreateUnityInstance !== "function") {
    window.parent.postMessage({ source: "vov-webgl", type: "error", message: "Không tìm thấy trình khởi chạy Unity." }, "*");
    return;
  }
  window.createUnityInstance = function (canvas, config, onProgress) {
    var reportProgress = function (progress) {
      window.parent.postMessage({ source: "vov-webgl", type: "progress", progress: progress }, "*");
      if (typeof onProgress === "function") onProgress(progress);
    };
    return originalCreateUnityInstance.call(this, canvas, config, reportProgress).then(function (instance) {
      window.parent.postMessage({ source: "vov-webgl", type: "ready" }, "*");
      return instance;
    }).catch(function (error) {
      window.parent.postMessage({ source: "vov-webgl", type: "error", message: String(error && error.message || error) }, "*");
      throw error;
    });
  };
})();\n`;

export function instrumentUnityIndexHtml(source: string): string {
  if (source.includes('source: "vov-webgl"')) return source;
  const callIndex = source.search(/\bcreateUnityInstance\s*\(/);
  if (callIndex < 0) {
    throw new Error("Không tìm thấy lệnh khởi chạy Unity trong index.html.");
  }
  return `${source.slice(0, callIndex)}${UNITY_LOADING_BRIDGE}${source.slice(callIndex)}`;
}

export function formatWebGameBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getYouTubeEmbedUrl(url: string | null | undefined): string | null {
  if (!isSafeHttpUrl(url)) return null;
  try {
    const parsed = new URL(String(url).trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let videoId = "";
    if (host === "youtu.be") {
      videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (parsed.pathname === "/watch") {
        videoId = parsed.searchParams.get("v") || "";
      } else if (parsed.pathname.startsWith("/embed/")) {
        videoId = parsed.pathname.slice("/embed/".length).split("/")[0] || "";
      } else if (parsed.pathname.startsWith("/shorts/")) {
        videoId = parsed.pathname.slice("/shorts/".length).split("/")[0] || "";
      }
    }
    if (!/^[a-zA-Z0-9_-]{6,32}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
  } catch {
    return null;
  }
}

export const webGameService = {
  getActiveBuild: () => request<ActiveWebGameBuild>("/active"),

  getReleaseConfig: async (): Promise<GameReleaseConfig> => {
    const response = await fetch(`${API_BASE_URL}/web-game/release-config`, {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data?.message === "string"
          ? data.message
          : `Không thể tải cấu hình phát hành game (${response.status}).`
      );
    }
    return data as GameReleaseConfig;
  },

  updateReleaseConfig: (payload: Partial<GameReleaseConfig>) =>
    request<GameReleaseConfig>("/admin/release-config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  createTrailerUploadUrl: (input: {
    fileName: string;
    contentType: string;
    fileSize: number;
  }) =>
    request<TrailerVideoPresignResult>("/admin/trailer-upload-url", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  uploadTrailerFile: (
    uploadUrl: string,
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<void> => {
    if (typeof XMLHttpRequest === "undefined") {
      return fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "video/mp4" },
        body: file,
      }).then((res) => {
        if (!res.ok) {
          throw new Error(`Tải video trailer thất bại (HTTP ${res.status}).`);
        }
        onProgress?.(100);
      });
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl, true);
      xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
        } else {
          reject(new Error(`Tải video trailer thất bại (HTTP ${xhr.status}).`));
        }
      };
      xhr.onerror = () => {
        reject(new Error("Kết nối tải lên video trailer bị gián đoạn."));
      };
      xhr.send(file);
    });
  },

  createUploadSession: (files: WebGameUploadFile[]) =>
    request<{
      buildId: string;
      indexUrl: string;
      files: WebGameUploadTarget[];
    }>("/admin/upload-session", {
      method: "POST",
      body: JSON.stringify({ files }),
    }),

  activateBuild: (input: {
    buildId: string;
    indexUrl: string;
    fileCount: number;
    totalSizeBytes: number;
  }) =>
    request<ActiveWebGameBuild>("/admin/activate", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  getLogs: (limit = 100, forceRefresh = false) => {
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit) || 100), 200);
    const params = new URLSearchParams({ limit: String(safeLimit) });
    if (forceRefresh) {
      params.set("refresh", "true");
    }
    return request<WebGameActivityLog[]>(`/admin/logs?${params.toString()}`);
  },

  uploadFile: async (target: WebGameUploadTarget, file: File) => {
    const response = await fetch(target.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": target.contentType,
        ...(target.contentEncoding
          ? { "Content-Encoding": target.contentEncoding }
          : {}),
      },
      body: file,
    });
    if (!response.ok) {
      throw new Error(`Tải ${target.path} thất bại (HTTP ${response.status}).`);
    }
  },
};
