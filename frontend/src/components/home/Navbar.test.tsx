import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Navbar from "./Navbar";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/auth.service", () => ({
  useAuth: () => null,
  useIsMounted: () => true,
}));

describe("Navbar", () => {
  it("không hiển thị tab Vùng Đất trên thanh điều hướng trang chủ", () => {
    render(
      <Navbar
        bgmPlaying={false}
        onToggleBgm={vi.fn()}
        onOpenPlayModal={vi.fn()}
      />
    );

    expect(screen.getByText("Trang Chủ")).toBeTruthy();
    expect(screen.getByText("Valkyria")).toBeTruthy();
    expect(screen.queryByText(/Vùng Đất/i)).toBeNull();
  });
});
