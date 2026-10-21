import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { WorkspaceRoleGuard } from "@/components/auth/WorkspaceRoleGuard";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-graphite">
      <AdminSidebar />
      {/* Content area — offset by sidebar width */}
      <main className="ml-64 min-h-screen">
        <div className="max-w-screen-xl px-8 py-8">
          <WorkspaceRoleGuard
            allowedRoles={["Administrator"]}
            workspaceName="Administrator Control Center"
            requiredClearance="System Administrator Clearance"
          >
            {children}
          </WorkspaceRoleGuard>
        </div>
      </main>
    </div>
  );
}
