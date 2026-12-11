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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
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

export const webGameService = {
  getActiveBuild: () => request<ActiveWebGameBuild>("/active"),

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
