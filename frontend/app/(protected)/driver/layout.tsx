import { DriverSidebar } from "@/components/driver/DriverSidebar";
import { WorkspaceRoleGuard } from "@/components/auth/WorkspaceRoleGuard";

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-graphite">
      <DriverSidebar />
      {/* Content area — offset by sidebar width */}
      <main className="ml-64 min-h-screen">
        <div className="max-w-screen-xl px-8 py-8">
          <WorkspaceRoleGuard
            allowedRoles={["Driver"]}
            workspaceName="Driver Cockpit"
            requiredClearance="Driver Clearance"
          >
            {children}
          </WorkspaceRoleGuard>
        </div>
      </main>
    </div>
  );
}
