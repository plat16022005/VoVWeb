import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import CommunitySection from "./CommunitySection";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

describe("CommunitySection", () => {
  it("hiển thị 4 kênh cộng đồng chính thức và không hiển thị HoYoLAB / VoVLab", () => {
    render(<CommunitySection />);

    expect(screen.getByText("Discord")).toBeTruthy();
    expect(screen.getByText("Facebook")).toBeTruthy();
    expect(screen.getByText("YouTube")).toBeTruthy();
    expect(screen.getByText("TikTok")).toBeTruthy();

    expect(screen.queryByText(/HoYoLAB/i)).toBeNull();
    expect(screen.queryByText(/VoVLab/i)).toBeNull();
    expect(screen.queryByText("VL")).toBeNull();
  });
});
