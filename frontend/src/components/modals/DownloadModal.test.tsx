import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DownloadModal from "./DownloadModal";
import type { GameReleaseConfig } from "@/services/webGame.service";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

const FULL_CONFIG: GameReleaseConfig = {
  gameTitle: "Valkyria of Veyra",
  slogan: "Thế giới Veyra",
  currentVersion: "v1.0.5",
  unityBuild: "v1.0.5 - Build #150",
  forceUpdate: false,
  downloadPcUrl: "https://cdn.veyra.test/downloads/VoV-PC-v1.0.5.exe",
  downloadAndroidUrl: "https://cdn.veyra.test/downloads/VoV-Android-v1.0.5.apk",
  downloadIosUrl: "",
  trailerUrl: "https://cdn.veyra.test/trailers/pv.mp4",
  trailerTitle: "TRAILER CHÍNH THỨC",
  trailerDescription: "Game chiến thuật Turn-Based RPG",
  discordUrl: "",
  facebookUrl: "",
  youtubeUrl: "",
  updatedBy: "Admin",
  updatedAt: "2026-12-15T10:00:00.000Z",
};

describe("DownloadModal", () => {
  afterEach(() => {
    cleanup();
  });

  it("hiển thị đủ 2 lựa chọn tải bản PC và Android kèm đường dẫn tải tương ứng", () => {
    const onClose = vi.fn();
    const onPlayWeb = vi.fn();

    const { container } = render(
      <DownloadModal
        isOpen={true}
        onClose={onClose}
        releaseConfig={FULL_CONFIG}
        onPlayWeb={onPlayWeb}
      />
    );

    const pcLink = screen.getByRole("link", { name: /TẢI BẢN PC NGAY/i });
    const androidLink = screen.getByRole("link", {
      name: /TẢI BẢN ANDROID NGAY/i,
    });

    expect(pcLink.getAttribute("href")).toBe(
      "https://cdn.veyra.test/downloads/VoV-PC-v1.0.5.exe"
    );
    expect(androidLink.getAttribute("href")).toBe(
      "https://cdn.veyra.test/downloads/VoV-Android-v1.0.5.apk"
    );
    expect(screen.getByText("v1.0.5")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Chơi trực tiếp trên trình duyệt/i })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPlayWeb).toHaveBeenCalledTimes(1);

    const renderedText = container.textContent || "";
    for (const forbidden of [
      "Firestore",
      "Firebase",
      "Cloudflare",
      "Astral",
      "Unreal Engine",
    ]) {
      expect(renderedText).not.toContain(forbidden);
    }
  });

  it("vô hiệu hóa nút tải khi Admin chưa gắn link PC hoặc Android", () => {
    render(
      <DownloadModal
        isOpen={true}
        onClose={vi.fn()}
        releaseConfig={{
          ...FULL_CONFIG,
          downloadPcUrl: "",
          downloadAndroidUrl: "javascript:alert(1)",
        }}
      />
    );

    expect(screen.getByText("Đang cập nhật link tải PC")).toBeTruthy();
    expect(screen.getByText("Đang cập nhật link tải Android")).toBeTruthy();
  });
});
