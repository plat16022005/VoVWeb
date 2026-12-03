"use client";

import { useMemo, useState } from "react";
import { PERMISSION_GROUPS } from "@/data/permissions";
import { AdminAccount } from "@/data/adminAccounts";
import { soundEngine } from "@/services/audio.service";

interface PermissionsGroupsDirectoryProps {
  managers: AdminAccount[];
}

export default function PermissionsGroupsDirectory({
  managers,
}: PermissionsGroupsDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(
    () => new Set(PERMISSION_GROUPS[0] ? [PERMISSION_GROUPS[0].id] : [])
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isSearchMode = trimmedQuery.length > 0;

  const filteredGroups = useMemo(() => {
    if (!isSearchMode) {
      return PERMISSION_GROUPS.map((group) => ({
        group,
        subPermissions: group.subPermissions,
      }));
    }

    return PERMISSION_GROUPS.map((group) => {
      const groupMatches =
        group.title.toLowerCase().includes(trimmedQuery) ||
        group.description.toLowerCase().includes(trimmedQuery) ||
        group.code.toLowerCase().includes(trimmedQuery);

      const matchingSubs = groupMatches
        ? group.subPermissions
        : group.subPermissions.filter(
            (sp) =>
              sp.title.toLowerCase().includes(trimmedQuery) ||
              sp.description.toLowerCase().includes(trimmedQuery) ||
              sp.categoryTitle.toLowerCase().includes(trimmedQuery)
          );

      return {
        group,
        subPermissions: matchingSubs,
      };
    }).filter((entry) => entry.subPermissions.length > 0);
  }, [isSearchMode, trimmedQuery]);

  const allExpanded =
    filteredGroups.length > 0 &&
    filteredGroups.every(({ group }) => expandedGroupIds.has(group.id));

  const toggleGroup = (groupId: string) => {
    soundEngine.playClick();
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleAll = () => {
    soundEngine.playClick();
    if (allExpanded) {
      setExpandedGroupIds(new Set());
    } else {
      setExpandedGroupIds(new Set(filteredGroups.map(({ group }) => group.id)));
    }
  };

  return (
    <div className="space-y-5">
      {/* Introduction Banner + Search/Collapse Controls */}
      <div className="p-5 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-[#3fe9d6]/20 relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#3fe9d6]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[#3fe9d6] uppercase tracking-wider mb-1">
              <span>Kiến Trúc Phân Quyền 2 Cấp Độ (Hierarchical RBAC)</span>
            </div>
            <h3 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] text-white">
              DANH MỤC NHÓM CHỨC NĂNG LỚN &amp; QUYỀN HẠN CHI TIẾT
            </h3>
            <p className="mt-1 text-xs text-slate-400 font-mono max-w-3xl leading-relaxed">
              Mỗi Quản Lý (Manager) khi được thêm vào Nhóm Chức Năng Lớn sẽ có quyền truy cập vào phân hệ đó.
              Admin có thể tùy biến bật/tắt từng quyền con để giới hạn phạm vi tác vụ.
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-mono shrink-0">
            Phân quyền tài khoản bảo mật
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-white/10">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm nhóm quyền hoặc quyền chi tiết..."
              className="w-full pl-10 pr-8 py-2 rounded-xl bg-[#060814] border border-white/10 text-white placeholder-slate-400 text-xs font-mono focus:outline-none focus:border-[#3fe9d6] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-white cursor-pointer text-base leading-none"
              >
                ×
              </button>
            )}
          </div>

          {!isSearchMode && filteredGroups.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {allExpanded ? "Thu gọn tất cả" : "Mở tất cả"}
            </button>
          )}
        </div>
      </div>

      {/* Groups List */}
      {filteredGroups.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#090c21]/90 border border-white/10 text-center text-xs font-mono text-slate-400">
          Không tìm thấy nhóm hoặc quyền nào phù hợp với từ khóa tìm kiếm.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map(({ group, subPermissions }) => {
            const managersWithGroup = managers.filter(
              (m) => m.permissionGroups && m.permissionGroups.includes(group.id)
            );
            const categories = Array.from(
              new Set(subPermissions.map((sp) => sp.categoryTitle))
            );
            const isExpanded = isSearchMode || expandedGroupIds.has(group.id);

            return (
              <div
                key={group.id}
                className="rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-white/10 overflow-hidden shadow-xl"
              >
                {/* Collapsible Group Header */}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.id)}
                  className="w-full p-4 sm:p-5 bg-[#060814]/80 hover:bg-[#060814] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-2 h-2 rounded-full bg-[#3fe9d6] shrink-0" />
                      <h4 className="font-[family-name:var(--font-rajdhani)] text-lg sm:text-xl font-bold text-white tracking-wide">
                        {group.title}
                      </h4>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#3fe9d6]/10 text-[#3fe9d6] border border-[#3fe9d6]/30 font-bold">
                        {group.code}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-400 mt-0.5">
                      {group.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 text-xs font-mono shrink-0">
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                      <span>{managersWithGroup.length} Quản Lý</span>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300">
                      {subPermissions.length} Quyền Con
                    </div>
                    <svg
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        isExpanded ? "rotate-180 text-[#3fe9d6]" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>

                {/* Sub-permissions by Category */}
                {isExpanded && (
                  <div className="p-5 border-t border-white/10 space-y-5">
                    {categories.map((catTitle) => {
                      const subPermsInCat = subPermissions.filter(
                        (sp) => sp.categoryTitle === catTitle
                      );

                      return (
                        <div key={catTitle} className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#f5c767] uppercase tracking-wider">
                            <span className="w-1.5 h-3.5 rounded-full bg-[#f5c767]" />
                            <span>{catTitle}</span>
                            <span className="text-slate-400 font-normal">
                              ({subPermsInCat.length} tác vụ)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {subPermsInCat.map((sp) => {
                              const count = managers.filter(
                                (m) => m.permissions && m.permissions.includes(sp.id)
                              ).length;

                              return (
                                <div
                                  key={sp.id}
                                  className="p-3.5 rounded-xl bg-[#060814]/60 border border-white/5 hover:border-[#3fe9d6]/30 transition-all flex items-start justify-between gap-3"
                                >
                                  <div className="space-y-1">
                                    <div className="text-xs font-bold text-white">
                                      {sp.title}
                                    </div>
                                    <p className="text-[11px] font-mono text-slate-400 leading-relaxed">
                                      {sp.description}
                                    </p>
                                  </div>

                                  <div className="shrink-0 text-right">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                        count > 0
                                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold"
                                          : "bg-white/5 text-slate-400 border border-white/5"
                                      }`}
                                    >
                                      {count} Manager
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
