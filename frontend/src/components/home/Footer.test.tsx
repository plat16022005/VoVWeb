import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Footer from "./Footer";

describe("Footer", () => {
  it("hiển thị VOV STUDIO và không chứa văn bản liên quan đến HoYo / HoYoverse", () => {
    render(<Footer />);

    expect(screen.getByText("VOV STUDIO")).toBeTruthy();
    expect(screen.queryByText(/hoyo/i)).toBeNull();
  });
});
