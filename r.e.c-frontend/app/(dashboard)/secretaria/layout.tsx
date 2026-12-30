"use client";
import Sidebar from "@/components/layouts/Sidebar";
import Protected from "@/components/layouts/Protected";
import { useNotifications } from "@/hooks/useNotifications";
import "@/styles/dashboard.css";

export default function SecretariaLayout({ children }: { children: React.ReactNode }) {
  const { unreadCount } = useNotifications();
  return (
    <Protected>
      <div className="dashboard-wrapper secretaria-theme">
        <Sidebar role="SECRETARIA" notificationUnreadCount={unreadCount} />
        <div className="dashboard-content px-3 py-4 sm:px-4 sm:py-5 lg:px-6 lg:py-6 xl:px-8">{children}</div>
      </div>
    </Protected>
  );
}