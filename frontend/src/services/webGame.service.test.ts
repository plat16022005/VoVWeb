import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatWebGameBytes,
  getWebGameContentEncoding,
  getWebGameLogActionMeta,
  getWebGameRelativePath,
  getYouTubeEmbedUrl,
  instrumentUnityIndexHtml,
  isSafeHttpUrl,
  webGameService,
} from "./webGame.service";

const { mockGetIdToken } = vi.hoisted(() => ({
  mockGetIdToken: vi.fn(async () => "mock-admin-token"),
}));

vi.mock("@/lib/firebase", () => ({
  auth: {
    currentUser: {
      uid: "admin-1",
      getIdToken: mockGetIdToken,
    },
  },
}));

describe("webGame.service helpers", () => {
  it("preserves paths relative to the selected Unity build folder", () => {
    const file = Object.assign(new File(["x"], "game.data.br"), {
      webkitRelativePath: "ValkyriaWebBuild/Build/game.data.br",
    });
    expect(getWebGameRelativePath(file)).toBe("Build/game.data.br");
  });

  it("maps Unity compressed assets to their response encodings", () => {
    expect(getWebGameContentEncoding("Build/game.data.br")).toBe("br");
    expect(getWebGameContentEncoding("Build/game.data.gz")).toBe("gzip");
    expect(getWebGameContentEncoding("Build/game.loader.js")).toBeUndefined();
  });

  it("formats uploaded build sizes for the admin status panel", () => {
    expect(formatWebGameBytes(0)).toBe("0 B");
    expect(formatWebGameBytes(1024)).toBe("1.0 KB");
  });

  it("adds real Unity loading and ready notifications to the uploaded entry page", () => {
    const html = '<script src="Build/game.loader.js"></script><script>createUnityInstance(canvas, config);</script>';
    const instrumented = instrumentUnityIndexHtml(html);

    expect(instrumented).toContain('source: "vov-webgl", type: "progress"');
    expect(instrumented).toContain('source: "vov-webgl", type: "ready"');
    expect(instrumented.indexOf("window.createUnityInstance = function"))
      .toBeLessThan(instrumented.indexOf("createUnityInstance(canvas, config)"));
    expect(instrumentUnityIndexHtml(instrumented)).toBe(instrumented);
  });

  it("rejects Unity entry pages without the startup hook", () => {
    expect(() => instrumentUnityIndexHtml("<html><body>no Unity</body></html>"))
      .toThrow("Không tìm thấy lệnh khởi chạy Unity trong index.html.");
  });

  it("maps WebGL log action metadata and fetches admin upload logs", async () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    expect(getWebGameLogActionMeta("ACTIVATE_BUILD").label).toBe("Phát Hành Mới");
    expect(getWebGameLogActionMeta("CREATE_UPLOAD_SESSION").label).toBe(
      "Khởi Tạo Tải Lên"
    );
    expect(getWebGameLogActionMeta("HISTORICAL_BUILD").label).toBe(
      "Lịch Sử Khôi Phục"
    );
    expect(getWebGameLogActionMeta("UPDATE_RELEASE_CONFIG").label).toBe(
      "Cập Nhật Phát Hành"
    );

    expect(isSafeHttpUrl("https://cdn.veyra.test/client.exe")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(
      getYouTubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0");
    expect(getYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0"
    );
    expect(getYouTubeEmbedUrl("https://cdn.veyra.test/trailers/pv.mp4")).toBeNull();

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: "log_1", action: "ACTIVATE_BUILD" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const logs = await webGameService.getLogs(50, true);
    expect(logs).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/web-game/admin/logs?limit=50&refresh=true"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer mock-admin-token",
        }),
      })
    );
  });

  it("gọi đúng API cấu hình phát hành (release-config) và cấp link upload trailer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          currentVersion: "v1.0.5",
          downloadPcUrl: "https://cdn.test/pc.exe",
          downloadAndroidUrl: "https://cdn.test/android.apk",
          trailerUrl: "https://cdn.test/pv.mp4",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          currentVersion: "v1.0.6",
          downloadPcUrl: "https://cdn.test/pc2.exe",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          uploadUrl: "https://upload.test/put",
          publicUrl: "https://cdn.test/trailers/pv.mp4",
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const cfg = await webGameService.getReleaseConfig();
    expect(cfg.downloadPcUrl).toBe("https://cdn.test/pc.exe");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/web-game/release-config"),
      expect.objectContaining({ method: "GET" })
    );

    await webGameService.updateReleaseConfig({
      downloadPcUrl: "https://cdn.test/pc2.exe",
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/web-game/admin/release-config"),
      expect.objectContaining({ method: "PUT" })
    );

    const presign = await webGameService.createTrailerUploadUrl({
      fileName: "pv.mp4",
      contentType: "video/mp4",
      fileSize: 1024,
    });
    expect(presign.publicUrl).toBe("https://cdn.test/trailers/pv.mp4");
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("/web-game/admin/trailer-upload-url"),
      expect.objectContaining({ method: "POST" })
    );
  });
});
