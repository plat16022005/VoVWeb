import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import TrailerModal from "./TrailerModal";
import type { GameReleaseConfig } from "@/services/webGame.service";

const BASE_CONFIG: GameReleaseConfig = {
  gameTitle: "Valkyria of Veyra",
  slogan: "Thế giới Veyra",
  currentVersion: "v1.0.5",
  unityBuild: "v1.0.5",
  forceUpdate: false,
  downloadPcUrl: "",
  downloadAndroidUrl: "",
  downloadIosUrl: "",
  trailerUrl: "",
  trailerTitle: "TRAILER PV CHÍNH THỨC",
  trailerDescription: "Trải nghiệm Turn-Based RPG",
  discordUrl: "",
  facebookUrl: "",
  youtubeUrl: "",
  updatedBy: "Admin",
  updatedAt: "2026-12-15T10:00:00.000Z",
};

describe("TrailerModal", () => {
  afterEach(() => {
    cleanup();
  });

  it("phát video trực tiếp bằng thẻ <video> khi trailerUrl là file MP4/WebM", () => {
    const { container } = render(
      <TrailerModal
        isOpen={true}
        onClose={vi.fn()}
        onOpenPlayModal={vi.fn()}
        releaseConfig={{
          ...BASE_CONFIG,
          trailerUrl: "https://cdn.veyra.test/trailers/pv.mp4",
        }}
      />
    );

    const videoEl = container.querySelector("video");
    expect(videoEl).toBeTruthy();
    expect(videoEl?.getAttribute("src")).toBe(
      "https://cdn.veyra.test/trailers/pv.mp4"
    );
    expect(screen.getByText("TRAILER PV CHÍNH THỨC")).toBeTruthy();
  });

  it("nhúng trình phát YouTube an toàn khi trailerUrl là link YouTube", () => {
    const { container } = render(
      <TrailerModal
        isOpen={true}
        onClose={vi.fn()}
        onOpenPlayModal={vi.fn()}
        releaseConfig={{
          ...BASE_CONFIG,
          trailerUrl: "https://youtu.be/dQw4w9WgXcQ",
        }}
      />
    );

    const iframeEl = container.querySelector("iframe");
    expect(iframeEl).toBeTruthy();
    expect(iframeEl?.getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0"
    );
  });

  it("hiển thị thông báo chờ cập nhật khi chưa có video trailer", () => {
    render(
      <TrailerModal
        isOpen={true}
        onClose={vi.fn()}
        onOpenPlayModal={vi.fn()}
        releaseConfig={BASE_CONFIG}
      />
    );

    expect(
      screen.getByText("Video trailer chính thức đang được cập nhật.")
    ).toBeTruthy();
  });
});
