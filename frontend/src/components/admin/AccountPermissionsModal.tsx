"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AdminAccount } from "@/data/adminAccounts";
import {
  PERMISSION_GROUPS,
  PermissionGroup,
  SubPermission,
  getAllSubPermissionIds,
} from "@/data/permissions";
import { soundEngine } from "@/services/audio.service";
import { adminService } from "@/services/admin.service";

interface AccountPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: AdminAccount | null;
  onSave: (permissionsData: {
    permissionGroups: string[];
    permissions: string[];
  }) => Promise<void>;
}

type StatusFilter = "all" | "granted" | "revoked";

function getInitialActiveGroupId(account: AdminAccount | null): string {
  const firstAssigned = account?.permissionGroups?.find((id) =>
    PERMISSION_GROUPS.some((g) => g.id === id)
  );
  return firstAssigned || PERMISSION_GROUPS[0]?.id || "";
}

function groupSubPermissionsByCategory(subPermissions: SubPermission[]) {
  const map = new Map<string, SubPermission[]>();
  subPermissions.forEach((sp) => {
    const list = map.get(sp.categoryTitle) || [];
    list.push(sp);
    map.set(sp.categoryTitle, list);
  });
  return Array.from(map.entries()).map(([categoryTitle, items]) => ({
    categoryTitle,
    items,
  }));
}

export default function AccountPermissionsModal({
  isOpen,
  onClose,
  account,
  onSave,
}: AccountPermissionsModalProps) {
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(
    () => new Set(account?.permissionGroups || [])
  );
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(
    () => new Set(account?.permissions || [])
  );
  const [activeGroupId, setActiveGroupId] = useState<string>(() =>
    getInitialActiveGroupId(account)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(
    () => new Set()
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const prevOpenKeyRef = useRef<string>("");

  const totalAllPermissions = useMemo(
    () => PERMISSION_GROUPS.reduce((sum, g) => sum + g.subPermissions.length, 0),
    []
  );

  // Sync state when modal opens or switches account
  useEffect(() => {
    if (!isOpen || !account) {
      prevOpenKeyRef.current = "";
      return;
    }

    const openKey = `${account.id}:${isOpen}`;
    const accountGroups = account.permissionGroups || [];
    const accountPerms = account.permissions || [];
    const initialGroup = getInitialActiveGroupId(account);

    let cancelled = false;

    const syncInitialState = async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (prevOpenKeyRef.current !== openKey) {
        prevOpenKeyRef.current = openKey;
        setSelectedGroups(new Set(accountGroups));
        setSelectedPermissions(new Set(accountPerms));
        setActiveGroupId(initialGroup);
        setSearchQuery("");
        setStatusFilter("all");
        setCollapsedCategories(new Set());
        setErrorMessage(null);
      }

      try {
        const res = await adminService.getUserPermissions(account.id);
        if (cancelled) return;
        setSelectedGroups(new Set(res.permissionGroups));
        setSelectedPermissions(new Set(res.permissions));
      } catch {
        // Keep initial account permissions if remote sync fails
      }
    };

    void syncInitialState();

    return () => {
      cancelled = true;
    };
  }, [account, isOpen]);

  const activeGroup: PermissionGroup | undefined = useMemo(
    () => PERMISSION_GROUPS.find((g) => g.id === activeGroupId) || PERMISSION_GROUPS[0],
    [activeGroupId]
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isSearchMode = trimmedQuery.length > 0;

  const matchesStatusFilter = (permId: string) => {
    const isChecked = selectedPermissions.has(permId);
    if (statusFilter === "granted") return isChecked;
    if (statusFilter === "revoked") return !isChecked;
    return true;
  };

  // Search results across all groups when searchQuery is active
  const searchResultsByGroup = useMemo(() => {
    if (!isSearchMode) return [];
    return PERMISSION_GROUPS.map((group) => {
      const groupMatches =
        group.title.toLowerCase().includes(trimmedQuery) ||
        group.code.toLowerCase().includes(trimmedQuery);

      const matchingSubs = group.subPermissions.filter((sp) => {
        const isChecked = selectedPermissions.has(sp.id);
        if (statusFilter === "granted" && !isChecked) return false;
        if (statusFilter === "revoked" && isChecked) return false;
        if (groupMatches) return true;
        return (
          sp.title.toLowerCase().includes(trimmedQuery) ||
          sp.description.toLowerCase().includes(trimmedQuery) ||
          sp.categoryTitle.toLowerCase().includes(trimmedQuery) ||
          sp.id.toLowerCase().includes(trimmedQuery)
        );
      });

      return {
        group,
        categories: groupSubPermissionsByCategory(matchingSubs),
        matchCount: matchingSubs.length,
      };
    }).filter((entry) => entry.matchCount > 0);
  }, [isSearchMode, trimmedQuery, statusFilter, selectedPermissions]);

  // All category keys for global collapse/expand in current view
  const visibleCategoryKeys = useMemo(() => {
    if (isSearchMode) {
      return searchResultsByGroup.flatMap(({ group, categories }) =>
        categories.map((c) => `${group.id}:${c.categoryTitle}`)
      );
    }
    if (!activeGroup) return [];
    return groupSubPermissionsByCategory(activeGroup.subPermissions).map(
      (c) => `${activeGroup.id}:${c.categoryTitle}`
    );
  }, [isSearchMode, searchResultsByGroup, activeGroup]);

  const areAllCategoriesCollapsed =
    visibleCategoryKeys.length > 0 &&
    visibleCategoryKeys.every((key) => collapsedCategories.has(key));

  const activeGrantedTotal = useMemo(() => {
    return PERMISSION_GROUPS.reduce((sum, group) => {
      if (!selectedGroups.has(group.id)) return sum;
      return (
        sum +
        group.subPermissions.filter((sp) => selectedPermissions.has(sp.id)).length
      );
    }, 0);
  }, [selectedGroups, selectedPermissions]);

  if (!isOpen || !account) return null;

  const handleToggleGroup = (groupId: string) => {
    soundEngine.playClick();
    const isCurrentlyActive = selectedGroups.has(groupId);
    const allSubIds = getAllSubPermissionIds(groupId);

    setSelectedGroups((prevGroups) => {
      const nextGroups = new Set(prevGroups);
      if (isCurrentlyActive) {
        nextGroups.delete(groupId);
      } else {
        nextGroups.add(groupId);
      }
      return nextGroups;
    });

    setSelectedPermissions((prevPerms) => {
      const nextPerms = new Set(prevPerms);
      if (isCurrentlyActive) {
        allSubIds.forEach((id) => nextPerms.delete(id));
      } else {
        allSubIds.forEach((id) => nextPerms.add(id));
      }
      return nextPerms;
    });

    if (!isCurrentlyActive) {
      setActiveGroupId(groupId);
    }
  };

  const handleTogglePermission = (groupId: string, permissionId: string) => {
    soundEngine.playClick();
    setSelectedGroups((prevGroups) => {
      if (prevGroups.has(groupId)) return prevGroups;
      const next = new Set(prevGroups);
      next.add(groupId);
      return next;
    });

    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(permissionId)) {
        next.delete(permissionId);
      } else {
        next.add(permissionId);
      }
      return next;
    });
  };

  const handleGrantAllInGroup = (groupId: string) => {
    soundEngine.playClick();
    const allSubIds = getAllSubPermissionIds(groupId);
    setSelectedGroups((prevGroups) => {
      const next = new Set(prevGroups);
      next.add(groupId);
      return next;
    });
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      allSubIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleRevokeAllInGroup = (groupId: string) => {
    soundEngine.playClick();
    const allSubIds = getAllSubPermissionIds(groupId);
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      allSubIds.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleToggleCategoryCollapse = (categoryKey: string) => {
    soundEngine.playClick();
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryKey)) {
        next.delete(categoryKey);
      } else {
        next.add(categoryKey);
      }
      return next;
    });
  };

  const handleToggleAllCategories = () => {
    soundEngine.playClick();
    if (areAllCategoriesCollapsed) {
      setCollapsedCategories((prev) => {
        const next = new Set(prev);
        visibleCategoryKeys.forEach((k) => next.delete(k));
        return next;
      });
    } else {
      setCollapsedCategories((prev) => {
        const next = new Set(prev);
        visibleCategoryKeys.forEach((k) => next.add(k));
        return next;
      });
    }
  };

  const handleToggleCategoryPermissions = (
    groupId: string,
    items: SubPermission[],
    grantAll: boolean
  ) => {
    soundEngine.playClick();
    if (grantAll) {
      setSelectedGroups((prev) => {
        if (prev.has(groupId)) return prev;
        const next = new Set(prev);
        next.add(groupId);
        return next;
      });
    }
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      items.forEach((item) => {
        if (grantAll) next.add(item.id);
        else next.delete(item.id);
      });
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const finalGroups = Array.from(selectedGroups);
      const finalPerms = Array.from(selectedPermissions).filter((permId) => {
        const parentGroup = PERMISSION_GROUPS.find((g) =>
          g.subPermissions.some((sp) => sp.id === permId)
        );
        return parentGroup ? selectedGroups.has(parentGroup.id) : false;
      });

      await onSave({
        permissionGroups: finalGroups,
        permissions: finalPerms,
      });
      soundEngine.playCelestialChime();
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Không thể cập nhật phân quyền tài khoản.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCategoryAccordion = (
    groupId: string,
    categoryTitle: string,
    items: SubPermission[],
    forceExpanded = false
  ) => {
    const categoryKey = `${groupId}:${categoryTitle}`;
    const isCollapsed = !forceExpanded && collapsedCategories.has(categoryKey);
    const grantedCount = items.filter((sp) => selectedPermissions.has(sp.id)).length;
    const isAllInCatGranted = grantedCount === items.length && items.length > 0;

    return (
      <div
        key={categoryKey}
        className="rounded-xl border border-white/10 bg-[#070b1e]/80 overflow-hidden"
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded={!isCollapsed}
          onClick={() => handleToggleCategoryCollapse(categoryKey)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleToggleCategoryCollapse(categoryKey);
            }
          }}
          className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white/[0.02] hover:bg-white/[0.04] transition-colors cursor-pointer select-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            <svg
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                isCollapsed ? "-rotate-90" : "rotate-0 text-[#3fe9d6]"
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
            <span className="text-xs font-bold text-slate-200 font-[family-name:var(--font-rajdhani)] tracking-wider uppercase truncate">
              {categoryTitle}
            </span>
            <span className="text-[11px] font-mono text-[#3fe9d6] shrink-0">
              {grantedCount}/{items.length}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleCategoryPermissions(groupId, items, !isAllInCatGranted);
            }}
            className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors cursor-pointer shrink-0 ${
              isAllInCatGranted
                ? "bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30"
                : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
            }`}
          >
            {isAllInCatGranted ? "Bỏ hết" : "Chọn hết"}
          </button>
        </div>

        {!isCollapsed && (
          <div className="p-3 border-t border-white/5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((sub) => {
              const isChecked = selectedPermissions.has(sub.id);
              return (
                <div
                  key={sub.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    handleTogglePermission(groupId, sub.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleTogglePermission(groupId, sub.id);
                    }
                  }}
                  title={sub.description}
                  className={`px-3 py-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer select-none transition-all ${
                    isChecked
                      ? "bg-[#0f173d] border-[#3fe9d6]/50 shadow-[0_0_12px_rgba(63,233,214,0.1)]"
                      : "bg-white/[0.02] border-white/5 hover:border-white/20 hover:bg-white/[0.04] opacity-75"
                  }`}
                >
                  <div className="pt-0.5 shrink-0">
                    <input
                      type="checkbox"
                      aria-label={sub.title}
                      checked={isChecked}
                      readOnly
                      className="w-4 h-4 rounded border-slate-600 bg-black/40 text-[#3fe9d6] focus:ring-0 pointer-events-none"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs leading-snug ${
                        isChecked ? "text-white font-semibold" : "text-slate-300 font-medium"
                      }`}
                    >
                      {sub.title}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                      {sub.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-5xl h-[88vh] max-h-[820px] flex flex-col rounded-3xl bg-[#090d24] border border-[#f5c767]/30 shadow-[0_0_60px_rgba(245,199,103,0.2)] overflow-hidden font-[family-name:var(--font-inter)] text-slate-100">
        {/* Compact Header with Inline Manager Info */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-[#0d1435] via-[#090d24] to-[#0d1435] flex items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white font-[family-name:var(--font-rajdhani)] tracking-wide uppercase flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#f5c767] shrink-0" />
                <span>Phân Quyền Quản Trị Viên (Manager RBAC)</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 hidden sm:block">
                Chọn nhóm ở cột trái để tùy chỉnh nhanh hoặc dùng ô tìm kiếm để lọc quyền theo chức năng.
              </p>
            </div>

            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#060919] border border-white/10">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#3fe9d6] to-[#f5c767] p-0.5 shrink-0">
                <div className="w-full h-full bg-[#080b1a] rounded-[6px] flex items-center justify-center font-bold text-white text-[11px]">
                  {account.username ? account.username[0].toUpperCase() : "M"}
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-white font-mono truncate">
                    {account.username}
                  </span>
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    {account.role}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono block truncate">
                  {account.email || "(Tài khoản không có email)"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            disabled={isSubmitting}
            aria-label="Đóng hộp thoại phân quyền"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="px-5 py-3 bg-[#060919] border-b border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh quyền theo tên, nhóm hoặc mô tả (VD: gacha, thư, xóa, giftcode)..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#0a0f26] border border-white/10 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#f5c767] transition-colors font-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-white cursor-pointer text-base leading-none"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "granted", label: "Đã cấp" },
                { id: "revoked", label: "Chưa cấp" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setStatusFilter(pill.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  statusFilter === pill.id
                    ? "bg-[#f5c767] text-[#060814] border-[#f5c767] font-bold"
                    : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                }`}
              >
                {pill.label}
              </button>
            ))}

            {visibleCategoryKeys.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAllCategories}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                {areAllCategoriesCollapsed ? "Mở tất cả mục" : "Thu gọn mục"}
              </button>
            )}
          </div>
        </div>

        {/* 2-Pane Master-Detail Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left Pane: Groups Master List */}
          <aside className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-white/10 bg-[#060919]/70 overflow-y-auto p-3 space-y-1.5 max-h-48 md:max-h-none">
            {PERMISSION_GROUPS.map((group) => {
              const isGroupActive = selectedGroups.has(group.id);
              const isSelected = activeGroup?.id === group.id && !isSearchMode;
              const allSubIds = getAllSubPermissionIds(group.id);
              const activeSubCount = allSubIds.filter((id) =>
                selectedPermissions.has(id)
              ).length;
              const searchEntry = searchResultsByGroup.find(
                (entry) => entry.group.id === group.id
              );

              return (
                <div
                  key={group.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveGroupId(group.id);
                    if (isSearchMode) setSearchQuery("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      soundEngine.playClick();
                      setActiveGroupId(group.id);
                      if (isSearchMode) setSearchQuery("");
                    }
                  }}
                  className={`w-full p-3 rounded-xl border transition-all flex items-center justify-between gap-2.5 cursor-pointer select-none ${
                    isSelected
                      ? "bg-[#f5c767]/12 border-[#f5c767]/50 text-white shadow-[0_0_15px_rgba(245,199,103,0.1)]"
                      : "bg-white/[0.02] border-white/5 hover:border-white/15 hover:bg-white/[0.04] text-slate-300"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isGroupActive ? "bg-[#f5c767]" : "bg-slate-600"
                        }`}
                      />
                      <span className="text-xs font-bold truncate">{group.title}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 pl-4 text-[10px] font-mono">
                      <span
                        className={
                          isGroupActive ? "text-[#3fe9d6]" : "text-slate-500"
                        }
                      >
                        {activeSubCount}/{allSubIds.length} quyền
                      </span>
                      {isSearchMode && searchEntry && (
                        <span className="px-1.5 py-0.2 rounded bg-[#f5c767]/20 text-[#f5c767] border border-[#f5c767]/30">
                          {searchEntry.matchCount} khớp
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isGroupActive}
                    aria-label={`Bật/tắt nhóm ${group.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleGroup(group.id);
                    }}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      isGroupActive
                        ? "bg-gradient-to-r from-[#f5c767] to-[#e6b143]"
                        : "bg-slate-700"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-[#060814] shadow transition duration-200 ${
                        isGroupActive ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </aside>

          {/* Right Pane: Focused Group Detail OR Cross-Group Search Results */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {isSearchMode ? (
              searchResultsByGroup.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6 rounded-2xl border border-dashed border-white/10 bg-white/[0.01]">
                  <p className="text-sm font-semibold text-slate-300">
                    Không tìm thấy quyền nào khớp với &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    Thử từ khóa ngắn hơn hoặc đặt lại bộ lọc trạng thái.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("all");
                    }}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-[#f5c767] cursor-pointer"
                  >
                    Xóa bộ lọc tìm kiếm
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {searchResultsByGroup.map(({ group, categories }) => {
                    const isGroupActive = selectedGroups.has(group.id);
                    return (
                      <div key={group.id} className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isGroupActive ? "bg-[#f5c767]" : "bg-slate-600"
                              }`}
                            />
                            <h3 className="text-sm font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase tracking-wide">
                              {group.title}
                            </h3>
                            {!isGroupActive && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                Nhóm đang tắt (chọn quyền sẽ tự bật)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {categories.map((cat) =>
                            renderCategoryAccordion(group.id, cat.categoryTitle, cat.items, true)
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              activeGroup &&
              (() => {
                const isGroupActive = selectedGroups.has(activeGroup.id);
                const allSubIds = getAllSubPermissionIds(activeGroup.id);
                const activeSubCount = allSubIds.filter((id) =>
                  selectedPermissions.has(id)
                ).length;
                const filteredCategories = groupSubPermissionsByCategory(
                  activeGroup.subPermissions.filter((sp) => matchesStatusFilter(sp.id))
                );

                return (
                  <div className="space-y-4">
                    {/* Selected Group Header & Quick Actions */}
                    <div className="p-4 rounded-2xl bg-[#0b102b] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-white font-[family-name:var(--font-rajdhani)] tracking-wider uppercase">
                            {activeGroup.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#f5c767]/10 text-[#f5c767] border border-[#f5c767]/30">
                            {activeGroup.code}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#3fe9d6]/10 text-[#3fe9d6] border border-[#3fe9d6]/30">
                            {activeSubCount}/{allSubIds.length} quyền
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{activeGroup.description}</p>
                      </div>

                      {isGroupActive && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleGrantAllInGroup(activeGroup.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-mono transition-colors cursor-pointer"
                          >
                            Cấp tất cả
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeAllInGroup(activeGroup.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-mono transition-colors cursor-pointer"
                          >
                            Thu hồi hết
                          </button>
                        </div>
                      )}
                    </div>

                    {!isGroupActive ? (
                      <div className="p-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-center space-y-3">
                        <p className="text-xs text-slate-300 font-mono">
                          Tài khoản này chưa được thêm vào nhóm{" "}
                          <strong className="text-[#f5c767]">{activeGroup.title}</strong>.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleToggleGroup(activeGroup.id)}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#f5c767] to-[#e6b143] text-[#060814] font-bold text-xs shadow-[0_0_20px_rgba(245,199,103,0.25)] hover:brightness-110 transition-all cursor-pointer"
                        >
                          Kích hoạt nhóm {activeGroup.title}
                        </button>
                      </div>
                    ) : filteredCategories.length === 0 ? (
                      <div className="p-6 rounded-2xl border border-white/10 bg-white/[0.02] text-center text-xs font-mono text-slate-400">
                        Không có quyền nào trong nhóm phù hợp bộ lọc trạng thái hiện tại.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredCategories.map((cat) =>
                          renderCategoryAccordion(activeGroup.id, cat.categoryTitle, cat.items)
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-white/10 bg-[#060919] flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-400 hidden sm:block font-mono">
            Đã kích hoạt:{" "}
            <strong className="text-[#f5c767]">
              {selectedGroups.size}/{PERMISSION_GROUPS.length}
            </strong>{" "}
            nhóm ·{" "}
            <strong className="text-[#3fe9d6]">
              {activeGrantedTotal}/{totalAllPermissions}
            </strong>{" "}
            quyền.
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 text-xs font-semibold transition-all cursor-pointer"
            >
              Hủy Bỏ
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#f5c767] to-[#e6b143] text-[#060814] font-bold text-xs shadow-[0_0_20px_rgba(245,199,103,0.35)] hover:brightness-110 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-[#060814] border-t-transparent animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>Lưu Phân Quyền</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
