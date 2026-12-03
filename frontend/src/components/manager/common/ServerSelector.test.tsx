import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ServerMultiSelector,
  ServerSelector,
  ServerSelectorOption,
} from "./ServerSelector";

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

const MANY_SERVERS: ServerSelectorOption[] = Array.from(
  { length: 12 },
  (_, index) => {
    const num = index + 1;
    return {
      ServerId: `server-${num}`,
      Name: `Veyra ${String(num).padStart(2, "0")}`,
      Status: num === 5 ? "maintenance" : "online",
    };
  }
);

describe("ServerSelector", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders compactly when closed without displaying unselected servers inline", () => {
    render(
      <ServerSelector
        servers={MANY_SERVERS}
        selectedServerId="server-1"
        onSelect={vi.fn()}
      />
    );

    expect(screen.getByText("Veyra 01")).toBeTruthy();
    expect(screen.getByText("SERVER-1")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();

    // Other servers should not bloat the page while closed
    expect(screen.queryByText("Veyra 08")).toBeNull();
    expect(screen.queryByText("Veyra 12")).toBeNull();
  });

  it("opens dropdown, filters across many servers, selects a server, and closes", () => {
    const onSelect = vi.fn();
    render(
      <ServerSelector
        servers={MANY_SERVERS}
        selectedServerId="server-1"
        onSelect={onSelect}
      />
    );

    const trigger = screen.getByRole("button", { name: /Veyra 01/i });
    fireEvent.click(trigger);

    const searchInput = screen.getByPlaceholderText(
      /Tìm máy chủ theo tên hoặc mã/i
    );
    fireEvent.change(searchInput, { target: { value: "12" } });

    expect(screen.getByText("1 / 12 máy chủ")).toBeTruthy();
    const option12 = screen.getByRole("option", { name: /Veyra 12/i });
    expect(option12).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Veyra 02/i })).toBeNull();

    fireEvent.click(option12);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("server-12");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes dropdown on Escape key and outside click", () => {
    render(
      <div>
        <div data-testid="outside">outside</div>
        <ServerSelector
          servers={MANY_SERVERS}
          selectedServerId="server-1"
          onSelect={vi.fn()}
        />
      </div>
    );

    const trigger = screen.getByRole("button", { name: /Veyra 01/i });
    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId("outside"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("ServerMultiSelector", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows ALL mode cleanly and compact summary when 4 servers are selected", () => {
    const { rerender } = render(
      <ServerMultiSelector
        servers={MANY_SERVERS}
        selectedServerIds={["ALL"]}
        onToggle={vi.fn()}
      />
    );

    expect(screen.getByText("Tất Cả Cụm Máy Chủ (ALL)")).toBeTruthy();
    expect(screen.getByText("12 cụm")).toBeTruthy();

    rerender(
      <ServerMultiSelector
        servers={MANY_SERVERS}
        selectedServerIds={["server-1", "server-2", "server-3", "server-4"]}
        onToggle={vi.fn()}
      />
    );

    expect(screen.getByText("Đã chọn 4 / 12 máy chủ")).toBeTruthy();
    // Shows max 3 removable chips + summary for the rest
    expect(screen.getByText("Veyra 01")).toBeTruthy();
    expect(screen.getByText("Veyra 02")).toBeTruthy();
    expect(screen.getByText("Veyra 03")).toBeTruthy();
    expect(screen.queryByText("Veyra 04")).toBeNull();
    expect(screen.getByText("+1 máy chủ khác")).toBeTruthy();
  });

  it("opens dropdown, filters servers, and toggles specific servers or ALL", () => {
    const onToggle = vi.fn();
    render(
      <ServerMultiSelector
        servers={MANY_SERVERS}
        selectedServerIds={["server-1"]}
        onToggle={onToggle}
      />
    );

    fireEvent.click(screen.getByRole("button", { expanded: false }));

    const searchInput = screen.getByPlaceholderText(
      /Tìm máy chủ theo tên hoặc mã/i
    );
    fireEvent.change(searchInput, { target: { value: "server-11" } });

    const option11 = screen.getByRole("option", { name: /Veyra 11/i });
    fireEvent.click(option11);
    expect(onToggle).toHaveBeenCalledWith("server-11");

    const allButton = screen.getByRole("button", {
      name: /Tất Cả Cụm Máy Chủ \(ALL\)/i,
    });
    fireEvent.click(allButton);
    expect(onToggle).toHaveBeenCalledWith("ALL");
  });
});
