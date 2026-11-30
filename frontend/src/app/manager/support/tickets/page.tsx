import type { Metadata } from "next";
import ManagerPortalView from "@/components/manager/ManagerPortalView";

export const metadata: Metadata = {
  title: "Phiếu Báo Lỗi & Hỗ Trợ - Valkyria of Veyra",
  description:
    "Tiếp nhận phiếu báo lỗi được Quản Trị Viên chuyển giao, đối chiếu nhật ký hoạt động người chơi, xử lý và cập nhật kết quả đóng phiếu.",
};

export default function ManagerSupportTicketsPage() {
  return (
    <ManagerPortalView initialTab="support" initialSupportSubTab="tickets" />
  );
}
