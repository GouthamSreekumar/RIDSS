import { RaceEngineerSidebar } from "@/components/race-engineer/RaceEngineerSidebar";
import { WorkspaceRoleGuard } from "@/components/auth/WorkspaceRoleGuard";

export default function RaceEngineerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-graphite text-slate-100 font-sans">
      <RaceEngineerSidebar />
      <main className="ml-64 min-h-screen">
        <div className="max-w-7xl px-8 py-8">
          <WorkspaceRoleGuard
            allowedRoles={["Race Engineer"]}
            workspaceName="Race Engineering Telemetry Suite"
            requiredClearance="Race Engineer Clearance"
          >
            {children}
          </WorkspaceRoleGuard>
        </div>
      </main>
    </div>
  );
}
