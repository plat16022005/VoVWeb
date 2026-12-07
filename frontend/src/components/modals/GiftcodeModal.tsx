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

interface GiftcodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TONE_CLASSES: Record<GiftcodeRewardBadge["tone"], string> = {
  gold: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/35",
  cyan: "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/35",
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  purple: "bg-purple-500/15 text-purple-200 border-purple-500/35",
};

function GiftcodeModalContent({ onClose }: { onClose: () => void }) {
  const [giftcodes, setGiftcodes] = useState<PublicGiftcodeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    giftcodesService
      .getPublicGiftcodes()
      .then((list) => {
        if (active) setGiftcodes(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setGiftcodes([]);
      })
      .finally(() => {
        if (active) setLoading(false);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-xl bg-[#090d24] border border-[#f5c767]/40 rounded-2xl overflow-hidden shadow-2xl p-6 text-center">
        <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-[#f5c767] mb-2">
          <span className="hsr-diamond" />
          <span>Mã Quà Tặng Công Khai</span>
          <span className="hsr-diamond" />
        </div>
        <h4 className="text-2xl font-black text-white uppercase font-[family-name:var(--font-rajdhani)] mb-1">
          GIFTCODE CHIẾN DỊCH VEYRA
        </h4>
        <p className="text-xs text-slate-400 mb-5">
          Sao chép mã bên dưới và nhập vào mục Cài Đặt → Đổi Quà trong game.
        </p>

        <div className="max-h-[58vh] overflow-y-auto space-y-3 mb-6 text-left pr-1">
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-xl bg-white/[0.04] border border-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : giftcodes.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#0e1438]/90 border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-200">
                Hiện chưa có mã quà tặng công khai nào đang mở.
              </p>
              <p className="text-xs text-slate-400">
                Vui lòng theo dõi mục Tin Tức & Sự Kiện để nhận các mã Giftcode mới nhất từ lục địa Veyra!
              </p>
            </div>
          ) : (
            giftcodes.map((gift) => {
              const catMeta = getCampaignCategoryMeta(gift.CampaignCategory);
              const rewardBadges = formatGiftcodeRewardBadges(gift.Rewards);
              return (
                <div
                  key={gift.Code}
                  className="p-4 rounded-xl bg-[#10163c]/95 border border-[#f5c767]/30 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${catMeta.badgeClass}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                        {gift.CampaignName && (
                          <span className="text-[11px] text-slate-400 truncate">
                            {gift.CampaignName}
                          </span>
                        )}
                      </div>
                      <h5 className="text-sm font-bold text-white">
                        {gift.Title}
                      </h5>
                      {gift.Description && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {gift.Description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Code Box */}
                  <div className="px-3.5 py-2.5 rounded-lg bg-[#090d24] border border-[#f5c767]/35 flex items-center justify-between gap-3">
                    <span className="text-base sm:text-lg font-mono font-black tracking-wider text-[#f5c767] truncate">
                      {gift.Code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(gift.Code)}
                      className="text-xs bg-[#f5c767] text-black font-bold px-3.5 py-1.5 rounded-lg hover:bg-[#ffe394] transition-colors shrink-0 cursor-pointer"
                    >
                      {copiedCode === gift.Code ? "Đã Chép" : "Sao Chép"}
                    </button>
                  </div>

                  {/* Real Rewards */}
                  {rewardBadges.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rewardBadges.map((badge, idx) => (
                        <span
                          key={`${gift.Code}-rw-${idx}`}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                            TONE_CLASSES[badge.tone]
                          }`}
                        >
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Expiry & Server */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px] font-mono text-slate-400">
                    <span>{formatGiftcodeExpiry(gift.ExpiresAt)}</span>
                    <span>
                      Máy chủ: {formatGiftcodeServers(gift.AllowedServers)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onClose();
          }}
          className="hsr-btn-glass py-2.5 px-8 text-xs font-bold w-full cursor-pointer"
        >
          <span>ĐÓNG</span>
        </button>
      </div>
    </div>
  );
}

export default function GiftcodeModal({ isOpen, onClose }: GiftcodeModalProps) {
  if (!isOpen) return null;
  return <GiftcodeModalContent onClose={onClose} />;
}
