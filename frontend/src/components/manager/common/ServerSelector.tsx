"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { soundEngine } from "@/services/audio.service";

export interface ServerSelectorOption {
  ServerId: string;
  Name: string;
  Status?: string;
}

interface ServerSelectorProps {
  servers: ServerSelectorOption[];
  selectedServerId: string;
  onSelect: (serverId: string) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  accent?: "cyan" | "gold";
  align?: "left" | "right";
  className?: string;
}

interface ServerMultiSelectorProps {
  servers: ServerSelectorOption[];
  selectedServerIds: string[];
  onToggle: (serverId: string) => void;
  disabled?: boolean;
  align?: "left" | "right";
  className?: string;
}

function getStatusDotClass(status?: string) {
  if (status === "maintenance") return "bg-amber-400";
  if (status === "offline" || status === "closed") return "bg-rose-400";
  return "bg-emerald-400";
}

export function ServerSelector({
  servers,
  selectedServerId,
  onSelect,
  loading = false,
  disabled = false,
  placeholder = "Chọn cụm máy chủ...",
  accent = "cyan",
  align = "right",
  className = "",
}: ServerSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const selectedServer = useMemo(
    () => servers.find((s) => s.ServerId === selectedServerId),
    [servers, selectedServerId]
  );

  const filteredServers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return servers;
    return servers.filter(
      (srv) =>
        srv.Name.toLowerCase().includes(q) ||
        srv.ServerId.toLowerCase().includes(q)
    );
  }, [servers, searchQuery]);

  const accentBorder =
    accent === "gold"
      ? "border-[#f5c767]/45 hover:border-[#f5c767]"
      : "border-[#3fe9d6]/45 hover:border-[#3fe9d6]";
  const accentFocus =
    accent === "gold" ? "focus:border-[#f5c767]" : "focus:border-[#3fe9d6]";
  const accentSelected =
    accent === "gold"
      ? "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/40"
      : "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/40";
  const accentDot = accent === "gold" ? "text-[#f5c767]" : "text-[#3fe9d6]";

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled || loading}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          soundEngine.playClick();
          setIsOpen((prev) => {
            if (prev) setSearchQuery("");
            return !prev;
          });
        }}
        className={`h-10 w-full px-3.5 py-2 rounded-xl bg-[#060814] border ${accentBorder} text-xs font-mono text-white transition-all flex items-center justify-between gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-[0_0_16px_rgba(63,233,214,0.08)]`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {loading ? (
            <span className="text-slate-400 truncate">
              Đang nạp máy chủ...
            </span>
          ) : selectedServer ? (
            <>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(
                  selectedServer.Status
                )}`}
              />
              <span className="font-bold text-white truncate">
                {selectedServer.Name}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300 text-[10px] shrink-0">
                {selectedServer.ServerId.toUpperCase()}
              </span>
            </>
          ) : (
            <span className="text-slate-400 truncate">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {servers.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] text-slate-400">
              {servers.length}
            </span>
          )}
          <svg
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
              isOpen ? `rotate-180 ${accentDot}` : ""
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </button>

      {isOpen && (
        <div
          className={`absolute top-full mt-2 z-40 w-72 sm:w-80 rounded-2xl bg-[#090d24] border border-white/15 shadow-2xl overflow-hidden ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {/* Search Input */}
          <div className="p-2.5 border-b border-white/10 bg-[#060919]">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm máy chủ theo tên hoặc mã..."
                className={`w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0a0f26] border border-white/10 text-xs font-mono text-white placeholder-slate-400 focus:outline-none ${accentFocus}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa tìm máy chủ"
                  className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-white cursor-pointer text-sm leading-none"
                >
                  ×
                </button>
              )}
            </div>
            <div className="mt-1.5 px-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>Danh sách cụm máy chủ</span>
              <span>
                {searchQuery.trim()
                  ? `${filteredServers.length} / ${servers.length} máy chủ`
                  : `${servers.length} máy chủ`}
              </span>
            </div>
          </div>

          {/* Options List */}
          <div role="listbox" className="max-h-60 overflow-y-auto p-1.5 space-y-1">
            {filteredServers.length === 0 ? (
              <div className="py-6 text-center text-xs font-mono text-slate-400">
                Không tìm thấy máy chủ phù hợp.
              </div>
            ) : (
              filteredServers.map((srv) => {
                const isSelected = srv.ServerId === selectedServerId;
                return (
                  <button
                    key={srv.ServerId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      soundEngine.playClick();
                      onSelect(srv.ServerId);
                      setSearchQuery("");
                      setIsOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-mono transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? accentSelected
                        : "bg-transparent border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(
                          srv.Status
                        )}`}
                      />
                      <span className="font-semibold truncate">{srv.Name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] text-slate-400">
                        {srv.ServerId.toUpperCase()}
                      </span>
                      {isSelected && (
                        <svg
                          className="w-3.5 h-3.5 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.5}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ServerMultiSelector({
  servers,
  selectedServerIds,
  onToggle,
  disabled = false,
  align = "left",
  className = "",
}: ServerMultiSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const isAllSelected =
    selectedServerIds.includes("ALL") || selectedServerIds.length === 0;

  const selectedServerObjects = useMemo(
    () =>
      isAllSelected
        ? []
        : selectedServerIds
            .map((id) => servers.find((s) => s.ServerId === id))
            .filter((s): s is ServerSelectorOption => Boolean(s)),
    [isAllSelected, selectedServerIds, servers]
  );

  const filteredServers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return servers;
    return servers.filter(
      (srv) =>
        srv.Name.toLowerCase().includes(q) ||
        srv.ServerId.toLowerCase().includes(q)
    );
  }, [servers, searchQuery]);

  const triggerLabel = useMemo(() => {
    if (isAllSelected) {
      return "Tất Cả Cụm Máy Chủ (ALL)";
    }
    if (selectedServerIds.length <= 2) {
      return selectedServerIds
        .map((id) => servers.find((s) => s.ServerId === id)?.Name || id)
        .join(", ");
    }
    return `Đã chọn ${selectedServerIds.length} / ${servers.length} máy chủ`;
  }, [isAllSelected, selectedServerIds, servers]);

  const visibleChips = selectedServerIds.slice(0, 3);
  const hiddenChipCount = Math.max(0, selectedServerIds.length - 3);

  return (
    <div ref={containerRef} className={`relative space-y-2 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          soundEngine.playClick();
          setIsOpen((prev) => {
            if (prev) setSearchQuery("");
            return !prev;
          });
        }}
        className={`h-10 w-full sm:w-96 px-3.5 py-2 rounded-xl bg-[#090d24] border text-xs font-mono transition-all flex items-center justify-between gap-2.5 cursor-pointer disabled:opacity-60 ${
          isAllSelected
            ? "border-[#3fe9d6]/45 text-[#3fe9d6]"
            : "border-[#f5c767]/45 text-[#f5c767]"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isAllSelected ? "bg-[#3fe9d6]" : "bg-[#f5c767]"
            }`}
          />
          <span className="font-bold truncate">{triggerLabel}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {servers.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] text-slate-400">
              {servers.length} cụm
            </span>
          )}
          <svg
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
              isOpen ? "rotate-180 text-white" : ""
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </button>

      {/* Capped Summary Chips when specific servers are selected */}
      {!isAllSelected && selectedServerIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleChips.map((id) => {
            const matched = selectedServerObjects.find((s) => s.ServerId === id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f5c767]/12 border border-[#f5c767]/30 text-[#f5c767] text-[11px] font-mono"
              >
                <span>{matched ? matched.Name : id}</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onToggle(id);
                  }}
                  aria-label={`Bỏ chọn ${matched ? matched.Name : id}`}
                  className="hover:text-white cursor-pointer leading-none"
                >
                  ×
                </button>
              </span>
            );
          })}
          {hiddenChipCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 text-[11px] font-mono">
              +{hiddenChipCount} máy chủ khác
            </span>
          )}
        </div>
      )}

      {isOpen && (
        <div
          className={`absolute top-11 z-40 w-80 sm:w-96 max-h-80 rounded-2xl bg-[#090d24] border border-white/15 shadow-2xl overflow-hidden flex flex-col ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {/* Search Input */}
          <div className="p-2.5 border-b border-white/10 bg-[#060919] shrink-0">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm máy chủ theo tên hoặc mã..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0a0f26] border border-white/10 text-xs font-mono text-white placeholder-slate-400 focus:outline-none focus:border-[#f5c767]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa tìm máy chủ"
                  className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-white cursor-pointer text-sm leading-none"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* Sticky ALL Option */}
          <div className="p-1.5 border-b border-white/10 bg-[#070b1d] shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggle("ALL");
              }}
              className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-mono transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                isAllSelected
                  ? "bg-[#3fe9d6]/15 border-[#3fe9d6]/40 text-[#3fe9d6] font-bold"
                  : "bg-transparent border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span>Tất Cả Cụm Máy Chủ (ALL)</span>
              <input
                type="checkbox"
                checked={isAllSelected}
                readOnly
                className="w-3.5 h-3.5 rounded border-slate-600 bg-black/40 text-[#3fe9d6] pointer-events-none"
              />
            </button>
          </div>

          {/* Scrollable Server Checklist */}
          <div role="listbox" className="max-h-56 overflow-y-auto p-1.5 space-y-1">
            {filteredServers.length === 0 ? (
              <div className="py-5 text-center text-xs font-mono text-slate-400">
                Không tìm thấy máy chủ phù hợp.
              </div>
            ) : (
              filteredServers.map((srv) => {
                const checked =
                  !isAllSelected && selectedServerIds.includes(srv.ServerId);
                return (
                  <button
                    key={srv.ServerId}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => {
                      soundEngine.playClick();
                      onToggle(srv.ServerId);
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-mono transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      checked
                        ? "bg-[#f5c767]/15 border-[#f5c767]/40 text-[#f5c767] font-semibold"
                        : "bg-transparent border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(
                          srv.Status
                        )}`}
                      />
                      <span className="truncate">{srv.Name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] text-slate-400 shrink-0">
                        {srv.ServerId.toUpperCase()}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      className="w-3.5 h-3.5 rounded border-slate-600 bg-black/40 text-[#f5c767] pointer-events-none shrink-0"
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
