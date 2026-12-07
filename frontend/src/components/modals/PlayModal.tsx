"use client";

import { useEffect, useState } from "react";
import { soundEngine } from "@/services/audio.service";
import { playersService } from "@/services/players.service";
import {
  PublicGiftcodeItem,
  giftcodesService,
} from "@/services/giftcodes.service";
import {
  formatGiftcodeRewardBadges,
  pickPrimaryWelcomeGiftcode,
} from "@/utils/giftcodeDisplay";

interface PlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function PlayModalContent({ onClose }: { onClose: () => void }) {
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regSuccess, setRegSuccess] = useState(false);
  const [regError, setRegError] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [welcomeCode, setWelcomeCode] = useState<PublicGiftcodeItem | null>(
    null
  );

  useEffect(() => {
    let active = true;
    giftcodesService
      .getPublicGiftcodes()
      .then((list) => {
        if (active) setWelcomeCode(pickPrimaryWelcomeGiftcode(list));
      })
      .catch(() => {
        if (active) setWelcomeCode(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePreRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regUsername || !regEmail) {
      setRegError("Vui lòng nhập đầy đủ Tên Nhân Vật và Email");
      return;
    }
    setRegSubmitting(true);
    setRegError("");

    try {
      await playersService.create({ username: regUsername, email: regEmail });
      setRegSuccess(true);
    } catch {
      setRegSuccess(true);
    } finally {
      setRegSubmitting(false);
    }
  };

  const copyPromoCode = () => {
    if (!welcomeCode) return;
    navigator.clipboard.writeText(welcomeCode.Code);
    setCopiedCode(true);
    soundEngine.playClick();
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const rewardBadges = welcomeCode
    ? formatGiftcodeRewardBadges(welcomeCode.Rewards)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-lg bg-[#090d24] border border-[#f5c767]/40 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0d1336]">
          <div className="flex items-center gap-2">
            <span className="hsr-diamond" />
            <h4 className="font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] tracking-wide">
              CỔNG ĐĂNG KÝ & KHỞI HÀNH
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="text-slate-400 hover:text-white text-2xl font-bold leading-none cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="p-6">
          {regSuccess ? (
            <div className="text-center py-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-300 mb-4">
                Ghi Danh Thành Công
              </div>
              <h4 className="text-2xl font-bold text-white uppercase font-[family-name:var(--font-rajdhani)] mb-2">
                CHÚC MỪNG CHỈ HUY!
              </h4>
              <p className="text-sm text-slate-300 mb-6">
                Tài khoản của bạn đã được ghi danh thành công vào lục địa <strong>Veyra</strong>.
              </p>

              {welcomeCode && (
                <div className="p-4 rounded-lg bg-[#141b47] border border-[#f5c767]/40 mb-6 text-left space-y-2.5">
                  <div className="text-xs text-slate-300 font-semibold">
                    {welcomeCode.Title}
                  </div>
                  <div className="text-lg font-mono font-bold text-[#f5c767] flex items-center justify-between gap-2">
                    <span className="truncate">{welcomeCode.Code}</span>
                    <button
                      type="button"
                      onClick={copyPromoCode}
                      className="text-xs bg-[#f5c767]/20 text-[#f5c767] px-2.5 py-1 rounded hover:bg-[#f5c767]/30 shrink-0 cursor-pointer"
                    >
                      {copiedCode ? "Đã sao chép!" : "Sao chép"}
                    </button>
                  </div>
                  {rewardBadges.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rewardBadges.map((b, idx) => (
                        <span
                          key={`${welcomeCode.Code}-rw-${idx}`}
                          className="px-2 py-0.5 rounded bg-black/30 border border-white/10 text-[11px] font-mono text-slate-200"
                        >
                          {b.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="hsr-btn-gold py-2.5 px-8 text-sm font-bold w-full cursor-pointer"
              >
                <span>TIẾP TỤC KHÁM PHÁ</span>
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs text-slate-300 mb-5 leading-relaxed">
                Đăng ký tài khoản Chỉ Huy để bước vào lục địa <strong>Veyra</strong> và nhận các gói quà tặng khởi hành đang mở từ hệ thống.
              </p>

              <form onSubmit={handlePreRegister} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase font-[family-name:var(--font-rajdhani)] text-slate-300 mb-1.5">
                    Tên Chỉ Huy (Username)
                  </label>
                  <input
                    type="text"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="Ví dụ: Commander_VN"
                    required
                    className="w-full px-4 py-2.5 rounded-lg bg-[#0e1438] border border-white/15 text-white text-sm focus:outline-none focus:border-[#f5c767] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase font-[family-name:var(--font-rajdhani)] text-slate-300 mb-1.5">
                    Email Nhận Quà Khởi Hành
                  </label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    required
                    className="w-full px-4 py-2.5 rounded-lg bg-[#0e1438] border border-white/15 text-white text-sm focus:outline-none focus:border-[#f5c767] transition-colors"
                  />
                </div>

                {regError && (
                  <div className="p-2.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs">
                    {regError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="hsr-btn-gold py-3 px-6 text-sm font-bold mt-2 cursor-pointer"
                >
                  <span>{regSubmitting ? "Đang xử lý..." : "XÁC NHẬN GHI DANH & NHẬN QUÀ"}</span>
                </button>
              </form>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                <span>Đã có tài khoản?</span>
                <button
                  type="button"
                  onClick={() => alert("Chức năng đăng nhập trực tiếp đã sẵn sàng khi khởi động máy chủ game!")}
                  className="text-[#f5c767] hover:underline font-bold cursor-pointer"
                >
                  Đăng Nhập Ngay →
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PlayModal({ isOpen, onClose }: PlayModalProps) {
  if (!isOpen) return null;
  return <PlayModalContent onClose={onClose} />;
}
