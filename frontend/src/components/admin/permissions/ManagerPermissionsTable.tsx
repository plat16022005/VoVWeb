"use client";

import { Fragment, useMemo, useState } from "react";
import { AdminAccount } from "@/data/adminAccounts";
import { PERMISSION_GROUPS } from "@/data/permissions";
import { soundEngine } from "@/services/audio.service";

interface ManagerPermissionsTableProps {
  managers: AdminAccount[];
  onConfigurePermissions: (account: AdminAccount) => void;
}

export default function ManagerPermissionsTable({
  managers,
  onConfigurePermissions,
}: ManagerPermissionsTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterGroup, setFilterGroup] = useState<string>("ALL");
  const [expandedManagerIds, setExpandedManagerIds] = useState<Set<string>>(new Set());

  const totalAvailablePermissions = useMemo(
    () => PERMISSION_GROUPS.reduce((sum, g) => sum + g.subPermissions.length, 0),
    []
  );

  // Filtered managers
  const filteredManagers = useMemo(() => {
    return managers.filter((m) => {
      const term = searchTerm.toLowerCase().trim();
      const matchSearch =
        !term ||
        m.username.toLowerCase().includes(term) ||
        (m.email && m.email.toLowerCase().includes(term)) ||
        m.id.toLowerCase().includes(term);

      if (!matchSearch) return false;

      if (filterGroup === "ASSIGNED") {
        return m.permissionGroups && m.permissionGroups.length > 0;
      }
      if (filterGroup === "UNASSIGNED") {
        return !m.permissionGroups || m.permissionGroups.length === 0;
      }
      if (filterGroup === "CONTENT_OPS") {
        return m.permissionGroups && m.permissionGroups.includes("content_management");
      }
      if (filterGroup === "GAME_DATA_OPS") {
        return m.permissionGroups && m.permissionGroups.includes("game_data");
      }
      if (filterGroup === "EVENT_OPS") {
        return m.permissionGroups && m.permissionGroups.includes("event_management");
      }
      if (filterGroup === "SUPPORT_OPS") {
        return m.permissionGroups && m.permissionGroups.includes("player_support");
      }
      if (filterGroup === "BANNED") {
        return m.status === "banned";
      }

      return true;
    });
  }, [managers, searchTerm, filterGroup]);

  const expandableManagerIds = useMemo(
    () =>
      filteredManagers
        .filter((m) => (m.permissionGroups?.length || 0) > 0)
        .map((m) => m.id),
    [filteredManagers]
  );

  const allExpanded =
    expandableManagerIds.length > 0 &&
    expandableManagerIds.every((id) => expandedManagerIds.has(id));

  const toggleExpandedManager = (managerId: string) => {
    soundEngine.playClick();
    setExpandedManagerIds((prev) => {
      const next = new Set(prev);
      if (next.has(managerId)) {
        next.delete(managerId);
      } else {
        next.add(managerId);
      }
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    soundEngine.playClick();
    if (allExpanded) {
      setExpandedManagerIds((prev) => {
        const next = new Set(prev);
        expandableManagerIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setExpandedManagerIds((prev) => {
        const next = new Set(prev);
        expandableManagerIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="p-4 rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-white/10 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm Quản Lý theo tên hoặc email..."
              className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-[#060814] border border-white/10 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-[#3fe9d6] transition-colors font-mono"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Xóa từ khóa"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-white cursor-pointer text-base leading-none"
              >
                ×
              </button>
            )}
          </div>

          {expandableManagerIds.length > 0 && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {allExpanded ? "Thu gọn tất cả" : "Mở rộng tất cả"}
            </button>
          )}
        </div>

        {/* Filter Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-slate-400 hidden lg:inline mr-1">Bộ lọc:</span>
          {[
            { id: "ALL", label: "Tất Cả", count: managers.length },
            {
              id: "ASSIGNED",
              label: "Đã Cấp Quyền",
              count: managers.filter((m) => m.permissionGroups && m.permissionGroups.length > 0).length,
            },
            {
              id: "UNASSIGNED",
              label: "Chưa Phân Quyền",
              count: managers.filter((m) => !m.permissionGroups || m.permissionGroups.length === 0).length,
            },
            {
              id: "CONTENT_OPS",
              label: "Quản Lý Nội Dung",
              count: managers.filter((m) => m.permissionGroups && m.permissionGroups.includes("content_management")).length,
            },
            {
              id: "GAME_DATA_OPS",
              label: "Dữ Liệu Game",
              count: managers.filter((m) => m.permissionGroups && m.permissionGroups.includes("game_data")).length,
            },
            {
              id: "EVENT_OPS",
              label: "Quản Lý Sự Kiện",
              count: managers.filter((m) => m.permissionGroups && m.permissionGroups.includes("event_management")).length,
            },
            {
              id: "SUPPORT_OPS",
              label: "Hỗ Trợ Người Chơi",
              count: managers.filter((m) => m.permissionGroups && m.permissionGroups.includes("player_support")).length,
            },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFilterGroup(f.id);
              }}
              className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                filterGroup === f.id
                  ? "bg-[#3fe9d6] text-black border-[#3fe9d6] font-bold shadow-[0_0_12px_rgba(63,233,214,0.3)]"
                  : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  filterGroup === f.id ? "bg-black/20 text-black font-extrabold" : "bg-white/10 text-slate-400"
                }`}
              >
                {f.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Table */}
      <div className="rounded-2xl bg-[#090c21]/90 backdrop-blur-md border border-white/10 overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#060814]/80 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Tài Khoản Quản Lý (Manager)</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Trạng Thái</th>
                <th className="py-3.5 px-3">Nhóm Quyền Lớn</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Quyền Chi Tiết</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filteredManagers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 font-mono">
                    <span>Không tìm thấy tài khoản Quản Lý nào phù hợp điều kiện lọc.</span>
                  </td>
                </tr>
              ) : (
                filteredManagers.map((manager) => {
                  const userPerms = manager.permissions || [];
                  const userGroups = manager.permissionGroups || [];
                  const activeGroups = PERMISSION_GROUPS.filter((g) => userGroups.includes(g.id));
                  const grantedTotal = activeGroups.reduce(
                    (sum, g) => sum + g.subPermissions.filter((sp) => userPerms.includes(sp.id)).length,
                    0
                  );
                  const progressPct =
                    totalAvailablePermissions > 0
                      ? Math.round((grantedTotal / totalAvailablePermissions) * 100)
                      : 0;
                  const isExpanded = expandedManagerIds.has(manager.id) && activeGroups.length > 0;

                  return (
                    <Fragment key={manager.id}>
                      <tr className="hover:bg-white/[0.03] transition-colors group">
                        {/* Manager Info */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#9b51e0] to-[#3fe9d6] p-[1px] shadow-sm shrink-0">
                              <div className="w-full h-full bg-[#060814] rounded-[11px] flex items-center justify-center font-[family-name:var(--font-rajdhani)] font-bold text-white uppercase text-sm">
                                {manager.username.charAt(0)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white group-hover:text-[#3fe9d6] transition-colors flex items-center gap-2">
                                <span className="truncate">{manager.username}</span>
                                <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30 shrink-0">
                                  Manager
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                                {manager.email || "Chưa thiết lập email"}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {manager.status === "banned" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                              Đã Khóa
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                              Hoạt Động
                            </span>
                          )}
                        </td>

                        {/* Major Groups Compact Pills */}
                        <td className="py-3.5 px-3">
                          {activeGroups.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-w-md">
                              {activeGroups.map((group) => {
                                const groupSubCount = group.subPermissions.filter((sp) =>
                                  userPerms.includes(sp.id)
                                ).length;
                                const totalInGroup = group.subPermissions.length;
                                const isAllGranted = groupSubCount === totalInGroup;

                                const pillCls = isAllGranted
                                  ? "bg-[#3fe9d6]/12 border-[#3fe9d6]/30 text-[#3fe9d6]"
                                  : groupSubCount > 0
                                    ? "bg-amber-500/12 border-amber-500/30 text-amber-300"
                                    : "bg-white/5 border-white/10 text-slate-400";

                                return (
                                  <button
                                    key={group.id}
                                    type="button"
                                    onClick={() => toggleExpandedManager(manager.id)}
                                    title={`Nhấn để ${isExpanded ? "thu gọn" : "xem"} chi tiết nhóm ${group.title}`}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold transition-all hover:brightness-110 cursor-pointer whitespace-nowrap ${pillCls}`}
                                  >
                                    <span>{group.title}</span>
                                    <span className="opacity-80">
                                      · {groupSubCount}/{totalInGroup}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-xs whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              <span>Chưa Phân Quyền</span>
                            </div>
                          )}
                        </td>

                        {/* Sub-permissions Summary + Expand Toggle */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {activeGroups.length > 0 ? (
                            <div className="flex items-center gap-3">
                              <div className="space-y-1">
                                <div className="text-[11px] font-mono text-slate-300">
                                  <strong className="text-[#3fe9d6]">{grantedTotal}</strong>
                                  <span className="text-slate-400">/{totalAvailablePermissions} quyền</span>
                                </div>
                                <div className="w-24 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#9b51e0] transition-all"
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => toggleExpandedManager(manager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[11px] font-mono transition-colors cursor-pointer"
                              >
                                <span>{isExpanded ? "Thu gọn" : "Chi tiết"}</span>
                                <svg
                                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                    isExpanded ? "rotate-180 text-[#3fe9d6]" : ""
                                  }`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-mono text-slate-400 italic">
                              Chưa cấp quyền
                            </span>
                          )}
                        </td>

                        {/* Action Button */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onConfigurePermissions(manager);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#9b51e0]/20 to-[#3fe9d6]/20 border border-[#3fe9d6]/40 text-[#3fe9d6] hover:text-white hover:border-[#3fe9d6] hover:bg-[#3fe9d6]/20 hover:shadow-[0_0_15px_rgba(63,233,214,0.3)] transition-all text-xs font-mono font-bold cursor-pointer whitespace-nowrap"
                          >
                            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                            </svg>
                            <span>Phân Quyền</span>
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Detail Row */}
                      {isExpanded && (
                        <tr className="bg-[#060919]/80">
                          <td colSpan={5} className="px-4 py-4 border-t border-white/5">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                              {activeGroups.map((group) => {
                                const categoryMap = new Map<string, typeof group.subPermissions>();
                                group.subPermissions.forEach((sp) => {
                                  const list = categoryMap.get(sp.categoryTitle) || [];
                                  list.push(sp);
                                  categoryMap.set(sp.categoryTitle, list);
                                });
                                const groupSubCount = group.subPermissions.filter((sp) =>
                                  userPerms.includes(sp.id)
                                ).length;

                                return (
                                  <div
                                    key={group.id}
                                    className="p-3.5 rounded-xl bg-[#0a0f26] border border-white/10 space-y-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/5">
                                      <span className="text-xs font-bold text-white font-[family-name:var(--font-rajdhani)] tracking-wide uppercase">
                                        {group.title}
                                      </span>
                                      <span className="text-[11px] font-mono text-[#3fe9d6]">
                                        {groupSubCount}/{group.subPermissions.length} quyền
                                      </span>
                                    </div>

                                    <div className="space-y-2">
                                      {Array.from(categoryMap.entries()).map(([catTitle, subList]) => (
                                        <div key={catTitle} className="space-y-1">
                                          <div className="text-[11px] font-mono text-slate-400">
                                            {catTitle}
                                          </div>
                                          <div className="flex flex-wrap gap-1.5">
                                            {subList.map((sp) => {
                                              const isGranted = userPerms.includes(sp.id);
                                              return (
                                                <span
                                                  key={sp.id}
                                                  title={sp.description}
                                                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                                                    isGranted
                                                      ? "bg-[#3fe9d6]/12 border border-[#3fe9d6]/30 text-[#3fe9d6]"
                                                      : "bg-white/[0.03] border border-white/5 text-slate-500 line-through"
                                                  }`}
                                                >
                                                  {sp.title}
                                                </span>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
