import type { Metadata } from "next";
import AdminAnalyticsView from "@/components/admin/analytics/AdminAnalyticsView";

export const metadata: Metadata = {
  title: "Thống Kê & Báo Cáo | Valkyria of Veyra Admin",
  description:
    "Trung tâm phân tích tăng trưởng DAU/WAU/MAU, kinh tế game, phễu tân thủ, tỷ lệ giữ chân và thống kê theo từng cụm máy chủ của Valkyria of Veyra.",
};

export default function AdminAnalyticsPage() {
  return <AdminAnalyticsView />;
}
