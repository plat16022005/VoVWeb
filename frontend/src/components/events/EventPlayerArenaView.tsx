"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import StarCanvas from "@/components/common/StarCanvas";
import {
  PlayerEventState,
  PlayerServerCharacterOption,
  PlayerSpinRecord,
  WebEventDocument,
  eventsService,
} from "@/services/events.service";
import { useAuth } from "@/services/auth.service";
import { soundEngine } from "@/services/audio.service";

interface EventPlayerArenaViewProps {
  initialEventId?: string;
}

const RARITY_STYLES: Record<
  string,
  { tag: string; accent: string; label: string }
> = {
  UR: {
    tag: "bg-rose-500/15 text-rose-300 border-rose-500/40",
    accent: "border-l-rose-400",
    label: "Tối Thượng",
  },
  SSR: {
    tag: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/45",
    accent: "border-l-[#f5c767]",
    label: "Huyền Thoại",
  },
  SR: {
    tag: "bg-purple-500/15 text-purple-300 border-purple-400/40",
    accent: "border-l-purple-400",
    label: "Sử Thi",
  },
  R: {
    tag: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    accent: "border-l-sky-400",
    label: "Cơ Bản",
  },
};

function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
}

function getIframeTargetOrigin(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";
  try {
    return new URL(apiUrl).origin;
  } catch {
    return typeof window !== "undefined" ? window.location.origin : "";
  }
}

export default function EventPlayerArenaView({
  initialEventId,
}: EventPlayerArenaViewProps) {
  const currentUser = useAuth();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);

  const [eventDoc, setEventDoc] = useState<WebEventDocument | null>(null);
  const [allEvents, setAllEvents] = useState<WebEventDocument[]>([]);
  const [playerState, setPlayerState] = useState<PlayerEventState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [folioTab, setFolioTab] = useState<"missions" | "rewards" | "inventory">(
    "missions"
  );
  const [claimingMissionId, setClaimingMissionId] = useState<string | null>(null);
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [spinningFallback, setSpinningFallback] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wonPopup, setWonPopup] = useState<PlayerSpinRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modal chọn nhân vật theo từng server để nhận vật phẩm Kho Đồ qua thư trong game
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimTargetItemId, setClaimTargetItemId] = useState<string>("ALL");
  const [serverCharacters, setServerCharacters] = useState<
    PlayerServerCharacterOption[]
  >([]);
  const [selectedServerId, setSelectedServerId] = useState<string>("");
  const [loadingCharacters, setLoadingCharacters] = useState(false);
  const [claimingInventory, setClaimingInventory] = useState(false);
  const [claimErrorMsg, setClaimErrorMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  }, []);

  const syncAuthToIframe = useCallback(
    async (ev: WebEventDocument, state?: PlayerEventState | null) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const token = await eventsService.getOptionalAuthToken();
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

      const targetOrigin = getIframeTargetOrigin();
      if (!targetOrigin) return;

      win.postMessage(
        {
          type: "VOV_AUTH_INIT",
          eventId: ev.EventId,
          token,
          apiUrl,
          uid: currentUser?.id || "",
          username: currentUser?.username || "Chỉ Huy",
        },
        targetOrigin
      );

      if (state) {
        win.postMessage(
          {
            type: "VOV_TICKETS_UPDATED",
            eventId: ev.EventId,
            spinTickets: state.SpinTickets,
          },
          targetOrigin
        );
      }
    },
    [currentUser?.id, currentUser?.username]
  );

  const loadPlayerStateOnly = useCallback(
    async (ev: WebEventDocument) => {
      if (!currentUser) {
        await Promise.resolve();
        setPlayerState(null);
        await syncAuthToIframe(ev, null);
        return;
      }
      try {
        const pState = await eventsService.getPlayerEventState(ev.EventId);
        setPlayerState(pState);
        await syncAuthToIframe(ev, pState);
      } catch {
        // Ignore if guest or token not ready
      }
    },
    [currentUser, syncAuthToIframe]
  );

  const fetchEventBundle = useCallback(
    async (targetId?: string) => {
      let chosen: WebEventDocument | null = null;
      const activeList = await eventsService.getPublicActiveEvents();
      const idToLoad = targetId || initialEventId;
      if (idToLoad) {
        chosen = await eventsService.getPublicEventById(idToLoad);
      } else if (activeList.length > 0) {
        chosen = activeList[0];
      }
      return { activeList, chosen };
    },
    [initialEventId]
  );

  useEffect(() => {
    let cancelled = false;
    fetchEventBundle()
      .then(({ activeList, chosen }) => {
        if (cancelled) return;
        setAllEvents(activeList);
        setEventDoc(chosen);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Hiện không tìm thấy sự kiện hoặc sự kiện đang tạm đóng."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchEventBundle]);

  const loadEventData = useCallback(
    async (targetId?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const { activeList, chosen } = await fetchEventBundle(targetId);
        setAllEvents(activeList);
        setEventDoc(chosen);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Hiện không tìm thấy sự kiện hoặc sự kiện đang tạm đóng."
        );
      } finally {
        setLoading(false);
      }
    },
    [fetchEventBundle]
  );

  useEffect(() => {
    if (!eventDoc) return;
    let cancelled = false;
    if (!currentUser) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setPlayerState(null);
        void syncAuthToIframe(eventDoc, null);
      });
      return () => {
        cancelled = true;
      };
    }
    eventsService
      .getPlayerEventState(eventDoc.EventId)
      .then((pState) => {
        if (cancelled) return;
        setPlayerState(pState);
        void syncAuthToIframe(eventDoc, pState);
      })
      .catch(() => {
        // Ignore if token not ready
      });
    return () => {
      cancelled = true;
    };
  }, [eventDoc, currentUser, syncAuthToIframe]);

  const currentEventId = eventDoc?.EventId;
  const currentSpinTickets = playerState?.SpinTickets;
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !currentEventId || currentSpinTickets === undefined) return;
    const targetOrigin = getIframeTargetOrigin();
    if (!targetOrigin) return;
    win.postMessage(
      {
        type: "VOV_TICKETS_UPDATED",
        eventId: currentEventId,
        spinTickets: currentSpinTickets,
      },
      targetOrigin
    );
  }, [currentEventId, currentSpinTickets]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      const expectedOrigin = getIframeTargetOrigin();
      if (e.origin !== expectedOrigin && e.origin !== window.location.origin) return;
      const data = e.data;
      if (!data || data.source !== "VOV_EVENT_IFRAME") return;

      if ((data.type === "IFRAME_READY" || data.type === "UNITY_READY") && eventDoc) {
        syncAuthToIframe(eventDoc, playerState);
      } else if (data.type === "PLAYER_STATE_SYNCED" && data.payload) {
        setPlayerState(data.payload as PlayerEventState);
      } else if (data.type === "MISSION_CLAIMED" && data.payload?.playerState) {
        setPlayerState(data.payload.playerState as PlayerEventState);
        soundEngine.playCelestialChime();
        showToast(
          `Đã nhận +${data.payload.addedTickets || 1} lượt tham gia từ nhiệm vụ.`
        );
      } else if (data.type === "SPIN_COMPLETED" && data.payload) {
        const { reward, playerState: nextState } = data.payload as {
          reward: PlayerSpinRecord;
          playerState: PlayerEventState;
        };
        if (nextState) setPlayerState(nextState);
        if (reward) {
          soundEngine.playCelestialChime();
          setWonPopup(reward);
          showToast(
            `Nhận thưởng thành công: ${reward.ItemName} (x${reward.Quantity})`
          );
        }
      } else if (data.type === "SPIN_ERROR") {
        const msg =
          (data.payload as { message?: string } | undefined)?.message ||
          "Không thể ghi nhận lượt chơi. Vui lòng thử lại.";
        showToast(msg);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [eventDoc, playerState, syncAuthToIframe, showToast]);

  const handleClaimMission = async (missionId: string, actionUrl?: string) => {
    if (!eventDoc) return;
    if (!currentUser) {
      showToast("Vui lòng đăng nhập tài khoản Chỉ Huy để nhận lượt tham gia.");
      return;
    }

    if (actionUrl && !playerState?.ClaimedMissions[missionId]) {
      window.open(actionUrl, "_blank");
    }

    setClaimingMissionId(missionId);
    soundEngine.playClick();
    try {
      const res = await eventsService.claimMissionReward(
        eventDoc.EventId,
        missionId
      );
      setPlayerState(res.playerState);
      syncAuthToIframe(eventDoc, res.playerState);
      soundEngine.playCelestialChime();
      showToast(`Đã cộng +${res.addedTickets} lượt tham gia từ điểm danh.`);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Không thể điểm danh nhận thưởng."
      );
    } finally {
      setClaimingMissionId(null);
    }
  };

  const handleCopyInviteCode = async () => {
    soundEngine.playClick();
    if (!playerState?.InviteCode) {
      showToast("Vui lòng đăng nhập tài khoản Chỉ Huy để lấy mã hỗ trợ.");
      return;
    }
    try {
      await navigator.clipboard.writeText(playerState.InviteCode);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
      showToast(`Đã sao chép mã hỗ trợ: ${playerState.InviteCode}`);
    } catch {
      showToast(`Mã hỗ trợ của bạn: ${playerState.InviteCode}`);
    }
  };

  const handleRedeemInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDoc) return;
    if (!currentUser) {
      showToast("Vui lòng đăng nhập tài khoản Chỉ Huy để nhập mã hỗ trợ.");
      return;
    }
    const cleanCode = inviteCodeInput.trim();
    if (!cleanCode) {
      showToast("Vui lòng nhập mã hỗ trợ của người chơi khác.");
      return;
    }

    setRedeemingCode(true);
    soundEngine.playClick();
    try {
      const res = await eventsService.redeemInviteCode(eventDoc.EventId, cleanCode);
      setPlayerState(res.playerState);
      setInviteCodeInput("");
      syncAuthToIframe(eventDoc, res.playerState);
      soundEngine.playCelestialChime();
      showToast(
        `Đã hỗ trợ ${res.targetUsername} và nhận +${res.addedTickets} lượt quay!`
      );
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Không thể sử dụng mã hỗ trợ này."
      );
    } finally {
      setRedeemingCode(false);
    }
  };

  const handleFallbackSpin = async () => {
    if (!eventDoc) return;
    if (!currentUser) {
      showToast("Vui lòng đăng nhập tài khoản Chỉ Huy để tham gia.");
      return;
    }
    setSpinningFallback(true);
    soundEngine.playClick();
    try {
      const res = await eventsService.recordSpinAndSaveReward(eventDoc.EventId, {
        mode: "server_random",
      });
      setPlayerState(res.playerState);
      syncAuthToIframe(eventDoc, res.playerState);
      soundEngine.playCelestialChime();
      setWonPopup(res.reward);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Không thể thực hiện lượt quay.");
    } finally {
      setSpinningFallback(false);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      const targetOrigin = getIframeTargetOrigin();
      if (!targetOrigin) return;
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: "VOV_FULLSCREEN_STATE",
          isFullscreen: fsActive,
        },
        targetOrigin
      );
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = () => {
    soundEngine.playClick();
    if (!stageWrapperRef.current) return;
    if (!document.fullscreenElement) {
      stageWrapperRef.current.requestFullscreen().catch(() => { });
    } else {
      document.exitFullscreen().catch(() => { });
    }
  };

  const handleFetchServerCharacters = useCallback(async () => {
    if (!eventDoc || !currentUser) return;
    setLoadingCharacters(true);
    setClaimErrorMsg(null);
    try {
      const res = await eventsService.getPlayerServerCharacters(eventDoc.EventId);
      setServerCharacters(res.servers);
      const preferred =
        res.servers.find((s) => s.hasCharacter && s.isLastPlayed) ||
        res.servers.find((s) => s.hasCharacter);
      setSelectedServerId((prev) => {
        if (prev && res.servers.some((s) => s.serverId === prev && s.hasCharacter)) {
          return prev;
        }
        return preferred ? preferred.serverId : "";
      });
    } catch (err: unknown) {
      setClaimErrorMsg(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách máy chủ và nhân vật."
      );
    } finally {
      setLoadingCharacters(false);
    }
  }, [eventDoc, currentUser]);

  const handleOpenClaimModal = (targetItemId: string = "ALL") => {
    soundEngine.playClick();
    if (!currentUser) {
      showToast("Vui lòng đăng nhập tài khoản Chỉ Huy để nhận vật phẩm về game.");
      return;
    }
    setClaimTargetItemId(targetItemId);
    setClaimErrorMsg(null);
    setClaimModalOpen(true);
    void handleFetchServerCharacters();
  };

  const handleConfirmClaimToMail = async () => {
    if (!eventDoc || !currentUser) return;
    if (!selectedServerId) {
      setClaimErrorMsg("Vui lòng chọn một nhân vật tại máy chủ cần nhận thưởng.");
      return;
    }
    setClaimingInventory(true);
    setClaimErrorMsg(null);
    soundEngine.playClick();
    try {
      const res = await eventsService.claimInventoryToMail(eventDoc.EventId, {
        serverId: selectedServerId,
        ...(claimTargetItemId !== "ALL" ? { itemId: claimTargetItemId } : {}),
      });
      setPlayerState(res.playerState);
      syncAuthToIframe(eventDoc, res.playerState);
      soundEngine.playCelestialChime();
      setClaimModalOpen(false);
      showToast(
        `Đã gửi ${res.claimedItems.length} loại vật phẩm vào Hòm Thư nhân vật ${res.characterName} (${res.serverName})!`
      );
    } catch (err: unknown) {
      setClaimErrorMsg(
        err instanceof Error
          ? err.message
          : "Không thể gửi vật phẩm vào thư. Vui lòng thử lại."
      );
    } finally {
      setClaimingInventory(false);
    }
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  const inventoryItems = Object.values(playerState?.Inventory || {});
  const ticketDisplay = String(playerState?.SpinTickets ?? 0).padStart(2, "0");
  const latestReward = playerState?.RecentRewards?.[0];

  const dailyMission =
    eventDoc?.Missions.find((m) => m.MissionId === "daily_checkin") ||
    eventDoc?.Missions[0] || {
      MissionId: "daily_checkin",
      Title: "Điểm Danh Hàng Ngày Tại Veyra",
      Description: "Điểm danh mỗi ngày để nhận lượt quay miễn phí.",
      TicketReward: 1,
      MissionType: "daily" as const,
    };
  const dailyClaimIso = playerState?.ClaimedMissions?.[dailyMission.MissionId];
  const isDailyClaimed = Boolean(
    dailyClaimIso && dailyClaimIso.startsWith(todayKey)
  );
  const referralReward = eventDoc?.ReferralTicketReward ?? 1;
  const maxHelpGiven = playerState?.MaxHelpGiven ?? 5;
  const maxHelpReceived = playerState?.MaxHelpReceived ?? 5;
  const helpGivenCount = playerState?.HelpGivenCount ?? 0;
  const helpReceivedCount = playerState?.HelpReceivedCount ?? 0;
  const hasExhaustedGiving = helpGivenCount >= maxHelpGiven;

  return (
    <div className="relative min-h-screen w-full bg-[#04050d] text-[#eef2ff] flex flex-col selection:bg-[#f5c767]/30 selection:text-white">
      {/* Starfield + Subtle Editorial Grid */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-35">
        <StarCanvas />
      </div>
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-40"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(245,199,103,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,199,103,0.03) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
        }}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 px-4 py-3 bg-[#090d22]/95 border-l-2 border-[#f5c767] border-t border-r border-b border-white/15 text-xs text-slate-100 shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* Minimal Editorial Masthead */}
      <header className="sticky top-0 z-30 w-full h-16 bg-[#060814]/90 backdrop-blur-xl border-b border-[#f5c767]/20">
        <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              onClick={() => soundEngine.playClick()}
              className="text-xs font-semibold tracking-wider uppercase text-slate-400 hover:text-[#f5c767] transition-colors shrink-0 font-[family-name:var(--font-rajdhani)]"
            >
              ← Trang Chủ
            </Link>

            <span className="h-4 w-px bg-white/15 shrink-0" />

            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="hsr-diamond shrink-0" />
                <h1 className="text-base sm:text-lg font-bold font-[family-name:var(--font-chakra-petch)] uppercase tracking-wider text-white truncate">
                  {eventDoc?.Title || "Biên Niên Sự Kiện Veyra"}
                </h1>
                {eventDoc && (
                  <span className="hidden md:inline-block text-[11px] text-slate-400 border-l border-white/15 pl-2.5">
                    {formatShortDate(eventDoc.StartTime)} — {formatShortDate(eventDoc.EndTime)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Crisp Ticket Counter & Commander Auth */}
          <div className="flex items-center gap-4 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <div className="flex items-baseline gap-2.5 px-3.5 py-1.5 bg-[#0c1026] border border-[#f5c767]/40">
                  <span className="text-[10px] uppercase tracking-widest text-slate-400 font-[family-name:var(--font-rajdhani)]">
                    Lượt Tham Gia
                  </span>
                  <strong className="text-lg font-bold text-[#f5c767] font-[family-name:var(--font-chakra-petch)] tabular-nums">
                    {ticketDisplay}
                  </strong>
                </div>

                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 border-l border-white/15 pl-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3fe9d6]" />
                  <span className="font-medium">{currentUser.username}</span>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                className="hsr-btn-gold py-2 px-5 text-xs"
              >
                <span>Đăng Nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Container */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-6 z-10">
        {loading ? (
          <div className="hsr-card max-w-3xl mx-auto p-16 flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#f5c767] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs tracking-wider uppercase text-slate-400 font-[family-name:var(--font-rajdhani)]">
              Đang mở cổng sự kiện...
            </span>
          </div>
        ) : errorMsg || !eventDoc ? (
          <div className="hsr-card max-w-xl mx-auto p-10 my-10 text-center space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)]">
              <span className="hsr-diamond" /> THÔNG BÁO SỰ KIỆN <span className="hsr-diamond" />
            </div>
            <h2 className="text-xl font-bold font-[family-name:var(--font-chakra-petch)] uppercase text-white">
              Chưa Có Chiến Dịch Sự Kiện Đang Mở
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {errorMsg ||
                "Hiện tại chưa có sự kiện nào được mở công khai. Vui lòng quay lại sau."}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link href="/" className="hsr-btn-glass py-2 px-5 text-xs">
                <span>Về Trang Chủ</span>
              </Link>
              {(currentUser?.role === "Admin" || currentUser?.role === "Manager") && (
                <Link href="/manager/events" className="hsr-btn-gold py-2 px-5 text-xs">
                  <span>Quản Lý Sự Kiện</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Multi-event hairline switcher */}
            {allEvents.length > 1 && (
              <div className="flex flex-wrap items-center gap-6 border-b border-white/10 pb-2.5">
                {allEvents.map((ev) => {
                  const active = ev.EventId === eventDoc.EventId;
                  return (
                    <button
                      key={ev.EventId}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        loadEventData(ev.EventId);
                      }}
                      className={`text-xs font-bold uppercase tracking-wider font-[family-name:var(--font-rajdhani)] pb-1 border-b-2 transition-colors cursor-pointer ${active
                        ? "text-[#f5c767] border-[#f5c767]"
                        : "text-slate-400 border-transparent hover:text-white"
                        }`}
                    >
                      {ev.Title}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Theater Stage (Exact 960x600) + Tactical Folio Sidebar */}
            <div className="flex flex-col xl:flex-row items-center xl:items-stretch justify-center gap-6">
              {/* LEFT: Exact 960x600 Unity Stage Frame */}
              <div className="w-full max-w-[962px] shrink-0 flex flex-col">
                <div className="hsr-card border-[#f5c767]/30 bg-[#060916] overflow-hidden flex flex-col">
                  {/* Embedded 960x600 Game Canvas Wrapper */}
                  <div
                    ref={stageWrapperRef}
                    className={
                      isFullscreen
                        ? "fixed inset-0 w-screen h-screen bg-[#040611] z-50"
                        : "relative w-full max-w-[960px] aspect-[960/600] lg:w-[960px] lg:h-[600px] bg-[#040611] mx-auto"
                    }
                  >
                    <iframe
                      ref={iframeRef}
                      title={eventDoc.Title}
                      src={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api"}/events/public/${encodeURIComponent(eventDoc.EventId)}/play-frame?v=${eventDoc.Version}`}
                      onLoad={() => syncAuthToIframe(eventDoc, playerState)}
                      className="w-full h-full border-0 block"
                      allow="autoplay; fullscreen; gamepad"
                    />
                    {isFullscreen && (
                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="fixed top-4 right-4 z-50 px-3.5 py-1.5 bg-[#060814]/85 hover:bg-[#f5c767] border border-[#f5c767]/50 text-[#f5c767] hover:text-[#060814] text-xs font-semibold uppercase tracking-wider font-[family-name:var(--font-rajdhani)] backdrop-blur-md transition-colors cursor-pointer"
                      >
                        Thoát Toàn Màn Hình
                      </button>
                    )}
                  </div>

                  {/* Whisper-Quiet 1-Line Control Strip */}
                  <div className="px-4 py-2.5 bg-[#080b1c] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-slate-400 truncate">
                        {latestReward ? (
                          <>
                            Gần nhất:{" "}
                            <span className="text-[#f5c767] font-semibold">
                              [{latestReward.Rarity}] {latestReward.ItemName} x{latestReward.Quantity}
                            </span>
                          </>
                        ) : (
                          eventDoc.Subtitle
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!eventDoc.UnityBuild && (
                        <button
                          type="button"
                          onClick={handleFallbackSpin}
                          disabled={spinningFallback}
                          className="px-3.5 py-1.5 bg-[#f5c767] hover:bg-[#ffda85] text-[#060814] font-bold text-xs uppercase tracking-wider font-[family-name:var(--font-rajdhani)] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {spinningFallback ? "Đang Quay..." : "Quay Thưởng (-1 Lượt)"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          soundEngine.playClick();
                          await loadPlayerStateOnly(eventDoc);
                          showToast("Đã đồng bộ lại lượt tham gia và túi quà.");
                        }}
                        className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        Đồng Bộ
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="px-3 py-1.5 bg-[#3fe9d6]/10 hover:bg-[#3fe9d6]/20 border border-[#3fe9d6]/40 text-[#3fe9d6] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Toàn Màn Hình
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT: Tactical Campaign Folio (Missions · Rewards · Inventory) */}
              <aside className="w-full max-w-[962px] xl:w-[316px] xl:shrink-0 hsr-card bg-[#080c1f]/95 border-[#f5c767]/25 flex flex-col justify-between">
                <div className="flex flex-col h-full">
                  {/* Editorial Underline Tabs */}
                  <div className="grid grid-cols-3 border-b border-white/10 bg-[#050816]">
                    {[
                      { id: "missions" as const, label: "Nhận Lượt (2)" },
                      { id: "rewards" as const, label: `Phần Thưởng (${eventDoc.Rewards.length})` },
                      { id: "inventory" as const, label: `Kho Đồ (${inventoryItems.length})` },
                    ].map((tab) => {
                      const active = folioTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setFolioTab(tab.id);
                          }}
                          className={`py-3 px-2 text-xs font-bold uppercase tracking-wider font-[family-name:var(--font-rajdhani)] border-b-2 transition-colors cursor-pointer ${active
                            ? "text-[#f5c767] border-[#f5c767] bg-white/[0.03]"
                            : "text-slate-400 border-transparent hover:text-white"
                            }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Folio Body */}
                  <div className="flex-1 overflow-y-auto max-h-[585px] divide-y divide-white/10 custom-scrollbar">
                    {folioTab === "missions" && (
                      <>
                        {/* 01. Điểm Danh Hằng Ngày */}
                        <div
                          className={`p-4 space-y-2.5 transition-colors ${
                            isDailyClaimed ? "opacity-75" : "hover:bg-white/[0.02]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="text-[11px] font-bold text-[#f5c767] font-[family-name:var(--font-chakra-petch)] shrink-0">
                                01
                              </span>
                              <span className="text-xs font-semibold text-white leading-snug">
                                {dailyMission.Title}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-[#3fe9d6] shrink-0">
                              +{dailyMission.TicketReward} Lượt
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-400 leading-relaxed pl-5">
                            {dailyMission.Description}
                          </p>

                          <div className="flex items-center justify-between pl-5 pt-0.5">
                            <span className="text-[10px] uppercase tracking-wider text-slate-500">
                              Làm mới mỗi ngày
                            </span>

                            {isDailyClaimed ? (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                Đã Điểm Danh
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={claimingMissionId === dailyMission.MissionId}
                                onClick={() =>
                                  handleClaimMission(dailyMission.MissionId)
                                }
                                className="px-3 py-1 bg-[#f5c767] hover:bg-[#ffdc8a] text-[#060814] font-bold text-[11px] uppercase tracking-wider font-[family-name:var(--font-rajdhani)] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {claimingMissionId === dailyMission.MissionId
                                  ? "Đang nhận..."
                                  : "Điểm Danh"}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* 02. Mã Hỗ Trợ Chỉ Huy (Không Làm Mới) */}
                        <div className="p-4 space-y-4">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-baseline gap-2 min-w-0">
                                <span className="text-[11px] font-bold text-[#f5c767] font-[family-name:var(--font-chakra-petch)] shrink-0">
                                  02
                                </span>
                                <span className="text-xs font-semibold text-white leading-snug">
                                  Mã Hỗ Trợ Chỉ Huy
                                </span>
                              </div>
                              <span className="text-[11px] font-bold text-[#3fe9d6] shrink-0">
                                +{referralReward} Lượt/lần
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed pl-5">
                              Nhập mã giúp người khác hoặc chia sẻ mã để được hỗ trợ. Giới hạn vĩnh viễn 5 lần mỗi chiều, không làm mới.
                            </p>
                          </div>

                          {/* Mã Của Bạn (Chiều được người khác nhập: tối đa 5) */}
                          <div className="p-3 bg-[#050815] border border-[#f5c767]/25 space-y-2.5">
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                              <span className="text-slate-400 font-semibold">
                                Mã Của Bạn (Được Nhập)
                              </span>
                              <span className="font-bold text-[#f5c767] tabular-nums">
                                {helpReceivedCount} / {maxHelpReceived}
                              </span>
                            </div>

                            {currentUser ? (
                              <div className="flex items-center gap-2">
                                <div className="flex-1 px-2.5 py-1.5 bg-[#0a0f25] border border-white/15 font-mono text-xs font-bold tracking-[0.18em] text-[#3fe9d6] text-center select-all">
                                  {playerState?.InviteCode || "ĐANG TẠO..."}
                                </div>
                                <button
                                  type="button"
                                  disabled={!playerState?.InviteCode}
                                  onClick={handleCopyInviteCode}
                                  className="px-3 py-1.5 bg-[#f5c767]/15 hover:bg-[#f5c767]/25 border border-[#f5c767]/40 text-[#f5c767] text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {copiedInvite ? "Đã Chép" : "Sao Chép"}
                                </button>
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-500">
                                Đăng nhập để tạo mã hỗ trợ riêng cho sự kiện này.
                              </div>
                            )}

                            {/* Progress Ticks 0..5 */}
                            <div className="grid grid-cols-5 gap-1">
                              {Array.from({ length: maxHelpReceived }).map((_, i) => (
                                <span
                                  key={i}
                                  className={`h-1 ${
                                    i < helpReceivedCount
                                      ? "bg-[#f5c767]"
                                      : "bg-white/10"
                                  }`}
                                />
                              ))}
                            </div>

                            {playerState?.ReceivedHelps &&
                              playerState.ReceivedHelps.length > 0 && (
                                <div className="pt-1 border-t border-white/10 space-y-1">
                                  {playerState.ReceivedHelps.map((h, idx) => (
                                    <div
                                      key={`${h.Username}-${idx}`}
                                      className="flex items-center justify-between text-[11px]"
                                    >
                                      <span className="text-slate-300 truncate">
                                        {h.Username}
                                      </span>
                                      <span className="text-emerald-400 font-semibold shrink-0">
                                        +{h.TicketsEarned} Lượt
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>

                          {/* Nhập Mã Giúp Người Khác (Chiều đi giúp: tối đa 5) */}
                          <form
                            onSubmit={handleRedeemInviteCode}
                            className="p-3 bg-[#050815] border border-[#3fe9d6]/25 space-y-2.5"
                          >
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                              <span className="text-slate-400 font-semibold">
                                Nhập Mã Giúp Người Khác
                              </span>
                              <span className="font-bold text-[#3fe9d6] tabular-nums">
                                {helpGivenCount} / {maxHelpGiven}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={inviteCodeInput}
                                onChange={(e) =>
                                  setInviteCodeInput(e.target.value)
                                }
                                disabled={!currentUser || hasExhaustedGiving || redeemingCode}
                                placeholder={
                                  hasExhaustedGiving
                                    ? "Đã hết 5/5 lượt"
                                    : "Nhập mã 8 ký tự (VD: aB3xK9m2)"
                                }
                                maxLength={24}
                                className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#0a0f25] border border-white/15 text-xs font-mono tracking-wider text-white placeholder:text-slate-600 focus:outline-none focus:border-[#3fe9d6] disabled:opacity-50"
                              />
                              <button
                                type="submit"
                                disabled={
                                  !currentUser ||
                                  hasExhaustedGiving ||
                                  redeemingCode ||
                                  !inviteCodeInput.trim()
                                }
                                className="px-3 py-1.5 bg-[#3fe9d6] hover:bg-[#6ef5e5] text-[#050814] font-bold text-[11px] uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                              >
                                {redeemingCode
                                  ? "Đang gửi"
                                  : hasExhaustedGiving
                                    ? "Hết Lượt"
                                    : "Hỗ Trợ"}
                              </button>
                            </div>

                            {/* Progress Ticks 0..5 */}
                            <div className="grid grid-cols-5 gap-1">
                              {Array.from({ length: maxHelpGiven }).map((_, i) => (
                                <span
                                  key={i}
                                  className={`h-1 ${
                                    i < helpGivenCount
                                      ? "bg-[#3fe9d6]"
                                      : "bg-white/10"
                                  }`}
                                />
                              ))}
                            </div>

                            {playerState?.UsedHelps &&
                              playerState.UsedHelps.length > 0 && (
                                <div className="pt-1 border-t border-white/10 space-y-1">
                                  {playerState.UsedHelps.map((h, idx) => (
                                    <div
                                      key={`${h.Username}-${idx}`}
                                      className="flex items-center justify-between text-[11px]"
                                    >
                                      <span className="text-slate-300 truncate">
                                        Đã giúp {h.Username}
                                      </span>
                                      <span className="text-[#3fe9d6] font-semibold shrink-0">
                                        +{h.TicketsEarned} Lượt
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </form>
                        </div>
                      </>
                    )}

                    {folioTab === "rewards" && (
                      <>
                        {eventDoc.Rewards.map((item) => {
                          const style =
                            RARITY_STYLES[item.Rarity] || RARITY_STYLES.SR;
                          return (
                            <div
                              key={item.ItemId}
                              className={`p-3.5 border-l-2 ${style.accent} flex items-center justify-between gap-3 hover:bg-white/[0.02]`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-bold border ${style.tag}`}
                                  >
                                    {item.Rarity}
                                  </span>
                                  <span className="text-xs font-semibold text-white truncate">
                                    {item.ItemName}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Số lượng: x{item.Quantity}
                                </div>
                              </div>
                              <div className="text-xs font-semibold text-[#f5c767] tabular-nums shrink-0">
                                {item.Probability}%
                              </div>
                            </div>
                          );
                        })}
                      </>
                    )}

                    {folioTab === "inventory" && (
                      <div className="p-4 space-y-5">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-[family-name:var(--font-rajdhani)]">
                              Kho Đồ Sự Kiện ({inventoryItems.length})
                            </div>
                            {inventoryItems.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOpenClaimModal("ALL")}
                                className="px-2.5 py-1 bg-[#f5c767] hover:bg-[#ffdc8a] text-[#060814] font-bold text-[10px] uppercase tracking-wider font-[family-name:var(--font-rajdhani)] transition-colors cursor-pointer shrink-0"
                              >
                                Nhận Tất Cả Qua Thư
                              </button>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            Nhấn <strong className="text-[#f5c767]">Nhận</strong> để chọn máy chủ và nhân vật. Vật phẩm sẽ được gửi trực tiếp vào Hòm Thư trong game.
                          </p>

                          {inventoryItems.length === 0 ? (
                            <div className="py-6 px-3 text-center text-xs text-slate-500 border border-dashed border-white/10">
                              Chưa có vật phẩm nào trong kho đồ sự kiện.
                            </div>
                          ) : (
                            <div className="divide-y divide-white/10 border border-white/10 bg-[#050815]">
                              {inventoryItems.map((entry) => {
                                const style =
                                  RARITY_STYLES[entry.Rarity] || RARITY_STYLES.SR;
                                return (
                                  <div
                                    key={entry.ItemId}
                                    className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.02]"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`px-1.5 py-0.5 text-[10px] font-bold border shrink-0 ${style.tag}`}
                                      >
                                        {entry.Rarity}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="text-xs font-medium text-white truncate">
                                          {entry.ItemName}
                                        </div>
                                        <div className="text-[10px] text-[#f5c767] font-bold tabular-nums">
                                          Số lượng: x{entry.Quantity}
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenClaimModal(entry.ItemId)
                                      }
                                      className="px-2.5 py-1 bg-[#3fe9d6]/15 hover:bg-[#3fe9d6] border border-[#3fe9d6]/45 text-[#3fe9d6] hover:text-[#050814] text-[10px] font-bold uppercase tracking-wider font-[family-name:var(--font-rajdhani)] transition-colors cursor-pointer shrink-0"
                                    >
                                      Nhận
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {playerState?.ClaimedHistory &&
                          playerState.ClaimedHistory.length > 0 && (
                            <div className="space-y-2 pt-3 border-t border-white/10">
                              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 font-[family-name:var(--font-rajdhani)]">
                                <span>Đã Gửi Vào Hòm Thư</span>
                                <span className="text-emerald-400">
                                  {playerState.ClaimedHistory.length} lần
                                </span>
                              </div>
                              <div className="divide-y divide-white/10 border border-white/10 bg-[#050815]">
                                {playerState.ClaimedHistory.slice(0, 8).map(
                                  (claim) => (
                                    <div
                                      key={claim.ClaimId}
                                      className="p-2.5 space-y-1 text-[11px]"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold text-[#3fe9d6] truncate">
                                          {claim.CharacterName} (Lv.{claim.CharacterLevel})
                                        </span>
                                        <span className="text-[10px] text-slate-400 shrink-0">
                                          {claim.ServerName}
                                        </span>
                                      </div>
                                      <div className="text-slate-200 leading-snug">
                                        {claim.Items.map(
                                          (it) =>
                                            `[${it.Rarity}] ${it.ItemName} x${it.Quantity}`
                                        ).join(", ")}
                                      </div>
                                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                                        <span className="text-emerald-400/90">
                                          Đã chuyển vào thư nhân vật
                                        </span>
                                        <span className="tabular-nums">
                                          {new Date(
                                            claim.ClaimedAt
                                          ).toLocaleTimeString("vi-VN", {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                          })}
                                        </span>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        <div className="space-y-2 pt-3 border-t border-white/10">
                          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 font-[family-name:var(--font-rajdhani)]">
                            <span>Lịch Sử Quay Gần Đây</span>
                            <span className="text-[#3fe9d6]">
                              {playerState?.TotalSpins ?? 0} lượt
                            </span>
                          </div>
                          {!playerState?.RecentRewards ||
                            playerState.RecentRewards.length === 0 ? (
                            <div className="text-xs text-slate-500">
                              Chưa ghi nhận lượt tham gia nào.
                            </div>
                          ) : (
                            <div className="divide-y divide-white/5">
                              {playerState.RecentRewards.map((rec) => (
                                <div
                                  key={rec.SpinId}
                                  className="py-2 flex items-center justify-between text-xs gap-2"
                                >
                                  <div className="truncate">
                                    <span className="text-[#f5c767] font-semibold">
                                      [{rec.Rarity}]
                                    </span>{" "}
                                    <span className="text-slate-200">
                                      {rec.ItemName}
                                    </span>{" "}
                                    <span className="text-slate-400">
                                      x{rec.Quantity}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                                    {new Date(rec.WonAt).toLocaleTimeString("vi-VN", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Reward Celebration Overlay */}
      {wonPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="hsr-card w-full max-w-md bg-[#080c1f] border-[#f5c767]/60 p-7 text-center space-y-5 shadow-[0_0_60px_rgba(245,199,103,0.2)]">
            <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[#3fe9d6] uppercase font-[family-name:var(--font-rajdhani)]">
              <span className="hsr-diamond" /> ĐÃ CẤT VÀO KHO ĐỒ SỰ KIỆN <span className="hsr-diamond" />
            </div>

            <h3 className="text-2xl font-bold font-[family-name:var(--font-chakra-petch)] text-white uppercase tracking-wide">
              NHẬN THƯỞNG THÀNH CÔNG
            </h3>

            <div className="p-5 bg-[#050816] border border-[#f5c767]/35 space-y-2">
              <div className="text-[11px] font-bold tracking-widest uppercase text-[#f5c767]">
                Phẩm Chất {wonPopup.Rarity}
              </div>
              <div className="text-lg font-bold text-white">
                {wonPopup.ItemName}
              </div>
              <div className="text-xs text-slate-400">
                Số lượng: <strong className="text-[#3fe9d6]">x{wonPopup.Quantity}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  const wonItemId = wonPopup.ItemId;
                  setWonPopup(null);
                  setFolioTab("inventory");
                  handleOpenClaimModal(wonItemId);
                }}
                className="hsr-btn-gold w-full py-3 text-xs cursor-pointer"
              >
                <span>Nhận Về Thư Game</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setWonPopup(null);
                  setFolioTab("inventory");
                }}
                className="hsr-btn-glass w-full py-3 text-xs cursor-pointer"
              >
                <span>Xem Kho Đồ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chọn Máy Chủ & Nhân Vật Nhận Quà Qua Hòm Thư */}
      {claimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="hsr-card w-full max-w-xl bg-[#080c1f] border-[#f5c767]/50 overflow-hidden flex flex-col max-h-[90vh] shadow-[0_0_60px_rgba(0,0,0,0.85)]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#050816] border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold tracking-widest text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)]">
                  <span className="hsr-diamond" /> KHO ĐỒ SỰ KIỆN · CHUYỂN VÀO HÒM THƯ
                </div>
                <h3 className="text-lg font-bold font-[family-name:var(--font-chakra-petch)] text-white uppercase tracking-wide mt-0.5">
                  Chọn Máy Chủ & Nhân Vật Nhận Thưởng
                </h3>
              </div>

              <button
                type="button"
                disabled={claimingInventory}
                onClick={() => {
                  soundEngine.playClick();
                  setClaimModalOpen(false);
                }}
                className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
              {claimErrorMsg && (
                <div className="p-3.5 bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
                  {claimErrorMsg}
                </div>
              )}

              {/* 1. Vật phẩm sẽ gửi vào Hòm Thư */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300 font-[family-name:var(--font-rajdhani)]">
                    1. Vật Phẩm Chuyển Về Hòm Thư
                  </span>

                  {inventoryItems.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      {claimTargetItemId !== "ALL" && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setClaimTargetItemId("ALL");
                          }}
                          className="px-2.5 py-1 bg-[#f5c767]/15 hover:bg-[#f5c767]/25 border border-[#f5c767]/40 text-[10px] font-bold uppercase tracking-wider text-[#f5c767] transition-colors cursor-pointer"
                        >
                          Chuyển sang Nhận Tất Cả ({inventoryItems.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="divide-y divide-white/10 border border-white/15 bg-[#050815] max-h-40 overflow-y-auto custom-scrollbar">
                  {(claimTargetItemId === "ALL"
                    ? inventoryItems
                    : inventoryItems.filter(
                        (it) => it.ItemId === claimTargetItemId
                      )
                  ).map((entry) => {
                    const style =
                      RARITY_STYLES[entry.Rarity] || RARITY_STYLES.SR;
                    return (
                      <div
                        key={entry.ItemId}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border shrink-0 ${style.tag}`}
                          >
                            {entry.Rarity}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {entry.ItemName}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[#f5c767] tabular-nums shrink-0">
                          x{entry.Quantity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Chọn Máy chủ & Nhân vật */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300 font-[family-name:var(--font-rajdhani)]">
                    2. Chọn Nhân Vật Theo Máy Chủ
                  </span>

                  <button
                    type="button"
                    disabled={loadingCharacters || claimingInventory}
                    onClick={() => {
                      soundEngine.playClick();
                      void handleFetchServerCharacters();
                    }}
                    className="text-[11px] font-semibold text-[#3fe9d6] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {loadingCharacters ? "Đang tải..." : "Làm mới danh sách"}
                  </button>
                </div>

                {loadingCharacters ? (
                  <div className="p-8 bg-[#050815] border border-white/10 flex flex-col items-center justify-center space-y-2.5">
                    <div className="w-6 h-6 border-2 border-[#3fe9d6] border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs text-slate-400">
                      Đang tra cứu nhân vật trên các cụm máy chủ Veyra...
                    </span>
                  </div>
                ) : serverCharacters.length === 0 ? (
                  <div className="p-5 bg-[#050815] border border-white/10 text-center text-xs text-slate-400">
                    Không tìm thấy cụm máy chủ nào đang hoạt động.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {serverCharacters.map((srv) => {
                      const isSelected =
                        srv.hasCharacter && selectedServerId === srv.serverId;
                      return (
                        <button
                          key={srv.serverId}
                          type="button"
                          disabled={!srv.hasCharacter || claimingInventory}
                          onClick={() => {
                            if (!srv.hasCharacter) return;
                            soundEngine.playClick();
                            setSelectedServerId(srv.serverId);
                            setClaimErrorMsg(null);
                          }}
                          className={`w-full p-3.5 text-left border transition-all flex items-center justify-between gap-3 ${
                            !srv.hasCharacter
                              ? "bg-[#050815]/50 border-white/10 opacity-55 cursor-not-allowed"
                              : isSelected
                                ? "bg-[#0d1435] border-[#f5c767] shadow-[0_0_20px_rgba(245,199,103,0.18)] cursor-pointer"
                                : "bg-[#050815] border-white/15 hover:border-[#3fe9d6]/50 cursor-pointer"
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 bg-white/10 text-[10px] font-mono font-bold uppercase text-[#3fe9d6]">
                                {srv.serverId.toUpperCase()}
                              </span>
                              <span className="text-xs font-bold text-white">
                                {srv.serverName}
                              </span>
                              {srv.isLastPlayed && srv.hasCharacter && (
                                <span className="px-1.5 py-0.5 bg-[#f5c767]/15 border border-[#f5c767]/40 text-[10px] font-bold text-[#f5c767] uppercase">
                                  Chơi gần nhất
                                </span>
                              )}
                            </div>

                            {srv.hasCharacter ? (
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="text-slate-200">
                                  Nhân vật:{" "}
                                  <strong className="text-[#f5c767]">
                                    {srv.inGameName}
                                  </strong>
                                </span>
                                <span className="text-slate-400">
                                  Cấp độ:{" "}
                                  <strong className="text-white">
                                    Lv.{srv.level}
                                  </strong>
                                </span>
                                {srv.totalCombatPower > 0 && (
                                  <span className="text-slate-400">
                                    Lực chiến:{" "}
                                    <strong className="text-[#3fe9d6] tabular-nums">
                                      {srv.totalCombatPower.toLocaleString("vi-VN")}
                                    </strong>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-500">
                                Chưa khởi tạo nhân vật tại máy chủ này
                              </div>
                            )}
                          </div>

                          <div className="shrink-0">
                            {srv.hasCharacter ? (
                              <span
                                className={`inline-block px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border ${
                                  isSelected
                                    ? "bg-[#f5c767] text-[#050814] border-[#f5c767]"
                                    : "bg-white/5 text-slate-300 border-white/15"
                                }`}
                              >
                                {isSelected ? "Đang Chọn" : "Chọn"}
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono uppercase text-slate-600">
                                Chưa có NV
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {!serverCharacters.some((s) => s.hasCharacter) && (
                      <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 leading-relaxed">
                        Tài khoản của Chỉ Huy hiện chưa khởi tạo nhân vật ở bất kỳ máy chủ nào. Vui lòng đăng nhập vào game <strong>Valkyria of Veyra</strong> để tạo nhân vật trước khi nhận quà sự kiện qua thư.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Ghi chú phương thức nhận */}
              <div className="p-3.5 bg-[#050816] border border-[#3fe9d6]/30 text-[11px] text-slate-300 leading-relaxed">
                Sau khi xác nhận, vật phẩm sẽ được trừ khỏi <strong className="text-white">Kho Đồ Sự Kiện</strong> và chuyển ngay vào <strong className="text-[#3fe9d6]">Hòm Thư Cá Nhân</strong> của nhân vật đã chọn trong game.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-[#050816] border-t border-white/10 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={claimingInventory}
                onClick={() => {
                  soundEngine.playClick();
                  setClaimModalOpen(false);
                }}
                className="px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Hủy
              </button>

              <button
                type="button"
                disabled={
                  claimingInventory ||
                  loadingCharacters ||
                  !selectedServerId ||
                  !serverCharacters.some(
                    (s) => s.serverId === selectedServerId && s.hasCharacter
                  )
                }
                onClick={handleConfirmClaimToMail}
                className="px-5 py-2.5 bg-[#f5c767] hover:bg-[#ffdc8a] text-[#050814] font-bold text-xs uppercase tracking-wider font-[family-name:var(--font-rajdhani)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {claimingInventory
                  ? "Đang gửi vào Hòm Thư..."
                  : "Xác Nhận Nhận Qua Thư"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
