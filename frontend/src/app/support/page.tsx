import type { Metadata } from "next";
import PlayerSupportView from "@/components/support/PlayerSupportView";

export const metadata: Metadata = {
  title: "Hỗ Trợ Chỉ Huy - Valkyria of Veyra",
  description:
    "Gửi phiếu báo lỗi, yêu cầu hỗ trợ và theo dõi tiến độ xử lý từ đội ngũ vận hành Valkyria of Veyra.",
};

export default function PlayerSupportPage() {
  return <PlayerSupportView />;
}
