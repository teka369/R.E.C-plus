"use client";
import { DocenteTourProvider } from "@/components/docente/DocenteTourProvider";
import DocenteTourToolbar from "@/components/docente/DocenteTourToolbar";
import Sidebar from "@/components/layouts/Sidebar";
import Protected from "@/components/layouts/Protected";
import WelcomeOnboardingGate from "@/components/onboarding/WelcomeOnboardingGate";
import { useNotifications } from "@/hooks/useNotifications";
import "@/styles/dashboard.css";

export default function DocenteLayout({ children }: { children: React.ReactNode }) {
  const { unreadCount } = useNotifications();
  return (
    <Protected>
      <DocenteTourProvider>
        <WelcomeOnboardingGate role="PROFESOR" />
        <div className="dashboard-wrapper docente-theme">
          <Sidebar role="PROFESOR" notificationUnreadCount={unreadCount} />
          <div className="dashboard-content flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-4 sm:py-5 lg:px-6 lg:py-6 xl:px-8">
            <div className="min-w-0 flex-1">{children}</div>
            <DocenteTourToolbar />
          </div>
        </div>
      </DocenteTourProvider>
    </Protected>
  );
}