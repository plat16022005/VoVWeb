import type { Metadata } from "next";
import AdminTicketsView from "@/components/admin/tickets/AdminTicketsView";

export const metadata: Metadata = {
  title: "Phiếu Báo Lỗi | Valkyria of Veyra Admin",
  description:
    "Tiếp nhận, phân loại mức độ ưu tiên, chuyển giao phiếu báo lỗi cho Quản Lý phụ trách và giám sát tiến độ xử lý.",
};

export default function AdminTicketsPage() {
  return <AdminTicketsView />;
}
