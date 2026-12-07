"use client";

import { useEffect, useState } from "react";
import { soundEngine } from "@/services/audio.service";
import {
  PublicGiftcodeItem,
  getCampaignCategoryMeta,
  giftcodesService,
} from "@/services/giftcodes.service";
import {
  GiftcodeRewardBadge,
  formatGiftcodeExpiry,
  formatGiftcodeRewardBadges,
  formatGiftcodeServers,
} from "@/utils/giftcodeDisplay";

interface MilestoneSectionProps {
  onOpenRewardsModal: () => void;
}

const TONE_CLASSES: Record<GiftcodeRewardBadge["tone"], string> = {
  gold: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/35",
  cyan: "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/35",
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  purple: "bg-purple-500/15 text-purple-200 border-purple-500/35",
};

export default function MilestoneSection({
  onOpenRewardsModal,
}: MilestoneSectionProps) {
  const [publicCodes, setPublicCodes] = useState<PublicGiftcodeItem[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    giftcodesService
      .getPublicGiftcodes()
      .then((list) => {
        if (active) setPublicCodes(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setPublicCodes([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    soundEngine.playClick();
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2500);
  };

  const featuredCodes = publicCodes.slice(0, 3);

  return (
    <section
      id="milestones"
      className="relative w-full py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-[#04050d] via-[#090d24] to-[#04050d] border-t border-b border-[#f5c767]/15 flex justify-center"
    >
      <div className="w-full max-w-7xl mx-auto flex flex-col items-center">
        {/* Section Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)] mb-2">
            <span className="hsr-diamond" /> CỘT MỐC ĐĂNG KÝ TOÀN CẦU <span className="hsr-diamond" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white uppercase font-[family-name:var(--font-rajdhani)]">
            PHÚC LỢI KHỞI HÀNH <span className="text-gold-gradient">5.000.000 CHỈ HUY</span>
          </h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto mt-2">
            Tất cả các cột mốc đã chính thức được mở khóa! Đăng ký ngay để nhận trọn bộ quà tặng độc quyền khi bước vào thế giới VoV.
          </p>
        </div>

        {/* Progress Bar Container */}
        <div className="relative mb-12 max-w-5xl mx-auto w-full">
          {/* Glowing Bar Background */}
          <div className="h-4 bg-[#10142e] rounded-full overflow-hidden border border-[#f5c767]/30 shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-[#d8a83a] via-[#f5c767] to-[#3fe9d6] shadow-[0_0_20px_rgba(245,199,103,0.8)] relative"
              style={{ width: "100%" }}
            >
              <div className="absolute inset-0 bg-white/20 animate-pulse" />
            </div>
          </div>

          {/* Milestones Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {/* Milestone 1 */}
            <div className="hsr-card p-5 text-center border-[#f5c767]/40 bg-[#0e132e]/90 flex flex-col items-center justify-between gap-2.5">
              <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-slate-400">
                MỐC 01
              </div>
              <div className="text-xs font-bold text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
                500.000 Người
              </div>
              <div className="font-bold text-sm text-white">50.000 Vàng</div>
              <div className="mt-1 inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                ĐÃ ĐẠT
              </div>
            </div>

            {/* Milestone 2 */}
            <div className="hsr-card p-5 text-center border-[#f5c767]/40 bg-[#0e132e]/90 flex flex-col items-center justify-between gap-2.5">
              <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-slate-400">
                MỐC 02
              </div>
              <div className="text-xs font-bold text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
                1.000.000 Người
              </div>
              <div className="font-bold text-sm text-white">Lõi Cộng Hưởng x3</div>
              <div className="mt-1 inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                ĐÃ ĐẠT
              </div>
            </div>

            {/* Milestone 3 */}
            <div className="hsr-card p-5 text-center border-[#f5c767]/40 bg-[#0e132e]/90 flex flex-col items-center justify-between gap-2.5">
              <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-slate-400">
                MỐC 03
              </div>
              <div className="text-xs font-bold text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
                3.000.000 Người
              </div>
              <div className="font-bold text-sm text-white">Khung Avatar Độc Quyền</div>
              <div className="mt-1 inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                ĐÃ ĐẠT
              </div>
            </div>

            {/* Milestone 4 (Ultimate) */}
            <div className="hsr-card p-5 text-center border-[#3fe9d6]/60 bg-gradient-to-b from-[#141d40] to-[#0e132e] shadow-[0_0_25px_rgba(63,233,214,0.25)] flex flex-col items-center justify-between gap-2.5">
              <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#3fe9d6]/80">
                MỐC 04
              </div>
              <div className="text-xs font-bold text-[#3fe9d6] uppercase font-[family-name:var(--font-rajdhani)] tracking-wider">
                5.000.000 Người
              </div>
              <div className="font-bold text-sm text-[#3fe9d6]">Valkyria 4 Sao & Lõi x10</div>
              <div className="mt-1 inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-[#3fe9d6]/20 text-[#3fe9d6] border border-[#3fe9d6]/40">
                PHÚC LỢI TỐI THƯỢNG
              </div>
            </div>
          </div>
        </div>

        {/* Live Public Giftcodes Preview (Synced from Manager) */}
        {featuredCodes.length > 0 && (
          <div className="w-full max-w-5xl mx-auto mb-10">
            <div className="text-center mb-5">
              <div className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-[#3fe9d6]">
                MÃ QUÀ TẶNG ĐANG MỞ ({publicCodes.length})
              </div>
            </div>
            <div
              className={`grid gap-4 ${
                featuredCodes.length === 1
                  ? "grid-cols-1 max-w-lg mx-auto"
                  : featuredCodes.length === 2
                    ? "grid-cols-1 md:grid-cols-2"
                    : "grid-cols-1 md:grid-cols-3"
              }`}
            >
              {featuredCodes.map((gift) => {
                const catMeta = getCampaignCategoryMeta(gift.CampaignCategory);
                const rewardBadges = formatGiftcodeRewardBadges(gift.Rewards);
                return (
                  <div
                    key={gift.Code}
                    className="hsr-card p-5 bg-[#0e1334]/95 border-[#f5c767]/35 flex flex-col justify-between gap-3 text-left"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${catMeta.badgeClass}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {formatGiftcodeExpiry(gift.ExpiresAt)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        {gift.Title}
                      </h3>
                      <div className="px-3 py-2 rounded-lg bg-[#070a1c] border border-[#f5c767]/35 flex items-center justify-between gap-2">
                        <span className="font-mono font-black text-base text-[#f5c767] truncate">
                          {gift.Code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(gift.Code)}
                          className="px-2.5 py-1 rounded bg-[#f5c767] hover:bg-[#ffe394] text-black text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          {copiedCode === gift.Code ? "Đã Chép" : "Sao Chép"}
                        </button>
                      </div>
                      {rewardBadges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {rewardBadges.map((b, idx) => (
                            <span
                              key={`${gift.Code}-badge-${idx}`}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                                TONE_CLASSES[b.tone]
                              }`}
                            >
                              {b.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="pt-2 border-t border-white/10 text-[10px] font-mono text-slate-400">
                      Máy chủ: {formatGiftcodeServers(gift.AllowedServers)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Action to Claim Code */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenRewardsModal();
            }}
            className="hsr-btn-gold py-3 px-8 text-sm sm:text-base font-bold cursor-pointer"
          >
            <span>
              {publicCodes.length > 1
                ? "XEM TẤT CẢ MÃ QUÀ TẶNG (GIFTCODE)"
                : "NHẬN MÃ QUÀ TẶNG KHỞI HÀNH (GIFTCODE)"}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
