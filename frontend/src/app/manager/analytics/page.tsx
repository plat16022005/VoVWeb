import type { Metadata } from "next";
import ManagerPortalView from "@/components/manager/ManagerPortalView";

export const metadata: Metadata = {
  title: "Thống Kê & Báo Cáo — Valkyria of Veyra",
  description:
    "Phân hệ Thống Kê & Báo Cáo vận hành: theo dõi DAU/WAU/MAU, phễu tân thủ, tỷ lệ giữ chân và hiệu suất từng cụm máy chủ.",
};

export default function ManagerAnalyticsPage() {
  return <ManagerPortalView initialTab="analytics" />;
}
