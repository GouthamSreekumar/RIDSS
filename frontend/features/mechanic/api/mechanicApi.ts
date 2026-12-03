/**
 * Mechanic Module API client & React Query hooks.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/axios";

// ── Types ────────────────────────────────────────────────────────────────────

export interface ComponentItem {
  component_id: string;
  vehicle_id: string;
  component_name: string;
  part_key?: string | null;
  status: string;
}

export interface PlannedPartUsageInput {
  spare_part_id: string;
  quantity_planned: number;
}

export interface PlannedPartUsage {
  usage_id: string;
  spare_part_id: string;
  part_name: string;
  part_number?: string | null;
  part_key?: string | null;
  quantity_planned: number;
  current_stock: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  would_be_short: boolean;
}

export interface SparePart {
  spare_part_id: string;
  team_id: string;
  name: string;
  part_number?: string | null;
  part_key?: string | null;
  quantity: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  supplier?: string | null;
  notes?: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  movement_id: string;
  spare_part_id: string;
  delta: number;
  reason: "received" | "used_in_maintenance" | "adjustment" | "correction";
  note?: string | null;
  maintenance_id?: string | null;
  user_id: string;
  user_name?: string | null;
  created_at: string;
}

export interface TemplateStep {
  step_id: string;
  position: number;
  text: string;
}

export interface TemplateDefaultPart {
  template_part_id: string;
  spare_part_id: string;
  part_name: string;
  part_number?: string | null;
  quantity_planned: number;
  current_stock: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
}

export interface MaintenanceTemplate {
  template_id: string;
  team_id: string;
  name: string;
  description?: string | null;
  part_key?: string | null;
  estimated_minutes?: number | null;
  active: boolean;
  step_count: number;
  steps: TemplateStep[];
  default_parts: TemplateDefaultPart[];
  created_at: string;
  updated_at: string;
}

export interface ChecklistItem {
  checklist_item_id: string;
  maintenance_id: string;
  position: number;
  text: string;
  done: boolean;
  done_by_user_id?: string | null;
  done_by_name?: string | null;
  done_at?: string | null;
}

export interface MaintenanceItem {
  maintenance_id: string;
  vehicle_id: string;
  component_id?: string | null;
  vehicle_chassis?: string | null;
  mechanic_id: string;
  mechanic_name?: string | null;
  maintenance_date: string;
  description?: string | null;
  status: "scheduled" | "in_progress" | "completed";
  source_template_id?: string | null;
  source_template_name?: string | null;
  checklist_items?: ChecklistItem[];
  checklist_done_count?: number;
  checklist_total_count?: number;
  planned_parts?: PlannedPartUsage[];
}

export type BlueprintPartStatus = "good" | "needs_attention" | "critical" | "not_tracked";

export interface BlueprintPart {
  part_key: string;
  display_name: string;
  group: string;
  hotspots: {
    side: string;
    top: string;
  };
  status: BlueprintPartStatus;
  is_blocking_assignment: boolean;
  components: ComponentItem[];
  last_maintenance_date?: string | null;
  next_due_date?: string | null;
  open_maintenance_count: number;
  recent_maintenance: MaintenanceItem[];
  matching_templates?: MaintenanceTemplate[];
  matching_spare_parts?: SparePart[];
}

export interface VehicleBlueprint {
  vehicle_id: string;
  team_id: string;
  chassis: string;
  engine: string;
  vehicle_status: string;
  health_status: "good" | "needs_attention" | "critical";
  is_blocking_assignment: boolean;
  critical_components: string[];
  needs_attention_components: string[];
  parts: BlueprintPart[];
  unmapped_components: ComponentItem[];
}

export interface VehicleHealthItem {
  vehicle_id: string;
  team_id: string;
  chassis: string;
  engine: string;
  status: string;
  health_status: "good" | "needs_attention" | "critical";
  critical_count: number;
  attention_count: number;
  total_components: number;
  current_driver_name?: string | null;
}

export interface VehicleComponentDetail {
  vehicle_id: string;
  team_id: string;
  chassis: string;
  engine: string;
  status: string;
  health_status: "good" | "needs_attention" | "critical";
  critical_components: string[];
  needs_attention_components: string[];
  components: ComponentItem[];
}

export interface MechanicDashboardSummary {
  total_vehicles: number;
  good_count: number;
  needs_attention_count: number;
  critical_count: number;
  upcoming_maintenance_count: number;
  low_stock_parts_count: number;
  upcoming_maintenance: MaintenanceItem[];
  recent_activity: Array<{
    log_id: string;
    user_name: string;
    action: string;
    entity_type: string;
    entity_id?: string | null;
    details?: Record<string, any> | null;
    created_at: string;
  }>;
}

export interface MaintenanceCreatePayload {
  vehicle_id: string;
  component_id?: string;
  mechanic_id?: string;
  maintenance_date: string;
  description: string;
  log_as_completed?: boolean;
  planned_parts?: PlannedPartUsageInput[];
  source_template_id?: string;
  checklist_items?: string[];
}

export interface MaintenanceUpdatePayload {
  status: "scheduled" | "in_progress" | "completed";
  component_id?: string;
  new_component_status?: string;
  override_without_parts?: boolean;
  override_reason?: string;
  complete_with_unticked_checklist?: boolean;
  unticked_checklist_note?: string;
}

// ── API Fetchers ─────────────────────────────────────────────────────────────

export async function fetchMechanicDashboard(): Promise<MechanicDashboardSummary> {
  const { data } = await apiClient.get<MechanicDashboardSummary>("/api/v1/mechanic/dashboard");
  return data;
}

export async function fetchMechanicVehicles(): Promise<VehicleHealthItem[]> {
  const { data } = await apiClient.get<VehicleHealthItem[]>("/api/v1/mechanic/vehicles");
  return data;
}

export async function fetchVehicleComponents(vehicleId: string): Promise<VehicleComponentDetail> {
  const { data } = await apiClient.get<VehicleComponentDetail>(`/api/v1/mechanic/vehicles/${vehicleId}/components`);
  return data;
}

export async function fetchVehicleBlueprint(vehicleId: string): Promise<VehicleBlueprint> {
  const { data } = await apiClient.get<VehicleBlueprint>(`/api/v1/mechanic/vehicles/${vehicleId}/blueprint`);
  return data;
}

export async function createVehicleComponent(
  vehicleId: string,
  payload: { component_name: string; status: string; part_key?: string }
): Promise<ComponentItem> {
  const { data } = await apiClient.post<ComponentItem>(`/api/v1/mechanic/vehicles/${vehicleId}/components`, payload);
  return data;
}

export async function updateComponentStatus(componentId: string, status: string): Promise<ComponentItem> {
  const { data } = await apiClient.patch<ComponentItem>(`/api/v1/mechanic/components/${componentId}/status`, { status });
  return data;
}

export async function scheduleMaintenance(payload: MaintenanceCreatePayload): Promise<MaintenanceItem> {
  const { data } = await apiClient.post<MaintenanceItem>("/api/v1/mechanic/maintenance", payload);
  return data;
}

export async function updateMaintenanceStatus(
  maintenanceId: string,
  payload: MaintenanceUpdatePayload
): Promise<MaintenanceItem> {
  const { data } = await apiClient.patch<MaintenanceItem>(`/api/v1/mechanic/maintenance/${maintenanceId}`, payload);
  return data;
}

export async function fetchMaintenanceHistory(vehicleId?: string): Promise<MaintenanceItem[]> {
  const { data } = await apiClient.get<MaintenanceItem[]>("/api/v1/mechanic/maintenance/history", {
    params: vehicleId ? { vehicle_id: vehicleId } : undefined,
  });
  return data;
}

// ── React Query Hooks ────────────────────────────────────────────────────────

export function useMechanicDashboard() {
  return useQuery({
    queryKey: ["mechanic-dashboard"],
    queryFn: fetchMechanicDashboard,
    refetchInterval: 15_000,
  });
}

export function useMechanicVehicles() {
  return useQuery({
    queryKey: ["mechanic-vehicles"],
    queryFn: fetchMechanicVehicles,
  });
}

export function useVehicleComponents(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-components", vehicleId],
    queryFn: () => fetchVehicleComponents(vehicleId),
    enabled: Boolean(vehicleId),
  });
}

export function useVehicleBlueprint(vehicleId: string) {
  return useQuery({
    queryKey: ["vehicle-blueprint", vehicleId],
    queryFn: () => fetchVehicleBlueprint(vehicleId),
    enabled: Boolean(vehicleId),
  });
}

export function useCreateComponent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ vehicleId, payload }: { vehicleId: string; payload: { component_name: string; status: string; part_key?: string } }) =>
      createVehicleComponent(vehicleId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-components"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useUpdateComponentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ componentId, status }: { componentId: string; status: string }) =>
      updateComponentStatus(componentId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-components"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useScheduleMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: scheduleMaintenance,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-history"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["part-movements"] });
    },
  });
}

export function useUpdateMaintenanceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ maintenanceId, payload }: { maintenanceId: string; payload: MaintenanceUpdatePayload }) =>
      updateMaintenanceStatus(maintenanceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-components"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-history"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["part-movements"] });
    },
  });
}

export function useMaintenanceHistory(vehicleId?: string) {
  return useQuery({
    queryKey: ["maintenance-history", vehicleId],
    queryFn: () => fetchMaintenanceHistory(vehicleId),
  });
}

// ── Phase A: Spare Parts Inventory Fetchers & Hooks ──────────────────────────

export interface SparePartsFilterParams {
  search?: string;
  low_stock_only?: boolean;
  part_key?: string;
  include_archived?: boolean;
}

export async function fetchSpareParts(params?: SparePartsFilterParams): Promise<SparePart[]> {
  const { data } = await apiClient.get<SparePart[]>("/api/v1/mechanic/spare-parts", { params });
  return data;
}

export async function createSparePart(payload: {
  name: string;
  part_number?: string | null;
  part_key?: string | null;
  quantity: number;
  low_stock_threshold: number;
  supplier?: string | null;
  notes?: string | null;
}): Promise<SparePart> {
  const { data } = await apiClient.post<SparePart>("/api/v1/mechanic/spare-parts", payload);
  return data;
}

export async function updateSparePart(
  sparePartId: string,
  payload: {
    name?: string;
    part_number?: string | null;
    part_key?: string | null;
    low_stock_threshold?: number;
    supplier?: string | null;
    notes?: string | null;
  }
): Promise<SparePart> {
  const { data } = await apiClient.patch<SparePart>(`/api/v1/mechanic/spare-parts/${sparePartId}`, payload);
  return data;
}

export async function archiveSparePart(sparePartId: string): Promise<SparePart> {
  const { data } = await apiClient.post<SparePart>(`/api/v1/mechanic/spare-parts/${sparePartId}/archive`);
  return data;
}

export async function restoreSparePart(sparePartId: string): Promise<SparePart> {
  const { data } = await apiClient.post<SparePart>(`/api/v1/mechanic/spare-parts/${sparePartId}/restore`);
  return data;
}

export async function receiveSparePartStock(
  sparePartId: string,
  payload: { quantity: number; note?: string | null }
): Promise<SparePart> {
  const { data } = await apiClient.post<SparePart>(`/api/v1/mechanic/spare-parts/${sparePartId}/receive`, payload);
  return data;
}

export async function adjustSparePartStock(
  sparePartId: string,
  payload: { delta: number; reason: "adjustment" | "correction"; note: string }
): Promise<SparePart> {
  const { data } = await apiClient.post<SparePart>(`/api/v1/mechanic/spare-parts/${sparePartId}/adjust`, payload);
  return data;
}

export async function fetchSparePartMovements(sparePartId: string): Promise<StockMovement[]> {
  const { data } = await apiClient.get<StockMovement[]>(`/api/v1/mechanic/spare-parts/${sparePartId}/movements`);
  return data;
}

export function useSpareParts(params?: SparePartsFilterParams) {
  return useQuery({
    queryKey: ["spare-parts", params ?? {}],
    queryFn: () => fetchSpareParts(params),
  });
}

export function useCreateSparePart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSparePart,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function useUpdateSparePart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sparePartId, payload }: { sparePartId: string; payload: Parameters<typeof updateSparePart>[1] }) =>
      updateSparePart(sparePartId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function useArchiveSparePart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: archiveSparePart,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function useRestoreSparePart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: restoreSparePart,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function useReceiveStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sparePartId, payload }: { sparePartId: string; payload: { quantity: number; note?: string | null } }) =>
      receiveSparePartStock(sparePartId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["part-movements"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function useAdjustStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sparePartId,
      payload,
    }: {
      sparePartId: string;
      payload: { delta: number; reason: "adjustment" | "correction"; note: string };
    }) => adjustSparePartStock(sparePartId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spare-parts"] });
      queryClient.invalidateQueries({ queryKey: ["part-movements"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

export function usePartMovements(sparePartId?: string | null) {
  return useQuery({
    queryKey: ["part-movements", sparePartId],
    queryFn: () => fetchSparePartMovements(sparePartId!),
    enabled: Boolean(sparePartId),
  });
}

// ── Phase B: Maintenance Templates & Checklists ──────────────────────────────

export interface MaintenanceTemplateFilterParams {
  search?: string;
  part_key?: string;
  include_archived?: boolean;
}

export interface MaintenanceTemplateUpsertPayload {
  name: string;
  description?: string | null;
  part_key?: string | null;
  estimated_minutes?: number | null;
  steps: string[];
  default_parts: PlannedPartUsageInput[];
}

export async function fetchMaintenanceTemplates(
  params?: MaintenanceTemplateFilterParams
): Promise<MaintenanceTemplate[]> {
  const { data } = await apiClient.get<MaintenanceTemplate[]>("/api/v1/mechanic/templates", {
    params,
  });
  return data;
}

export async function createMaintenanceTemplate(
  payload: MaintenanceTemplateUpsertPayload
): Promise<MaintenanceTemplate> {
  const { data } = await apiClient.post<MaintenanceTemplate>("/api/v1/mechanic/templates", payload);
  return data;
}

export async function updateMaintenanceTemplate(
  templateId: string,
  payload: MaintenanceTemplateUpsertPayload
): Promise<MaintenanceTemplate> {
  const { data } = await apiClient.patch<MaintenanceTemplate>(
    `/api/v1/mechanic/templates/${templateId}`,
    payload
  );
  return data;
}

export async function duplicateMaintenanceTemplate(
  templateId: string
): Promise<MaintenanceTemplate> {
  const { data } = await apiClient.post<MaintenanceTemplate>(
    `/api/v1/mechanic/templates/${templateId}/duplicate`
  );
  return data;
}

export async function archiveMaintenanceTemplate(
  templateId: string
): Promise<MaintenanceTemplate> {
  const { data } = await apiClient.post<MaintenanceTemplate>(
    `/api/v1/mechanic/templates/${templateId}/archive`
  );
  return data;
}

export async function restoreMaintenanceTemplate(
  templateId: string
): Promise<MaintenanceTemplate> {
  const { data } = await apiClient.post<MaintenanceTemplate>(
    `/api/v1/mechanic/templates/${templateId}/restore`
  );
  return data;
}

export async function fetchMaintenanceDetail(
  maintenanceId: string
): Promise<MaintenanceItem> {
  const { data } = await apiClient.get<MaintenanceItem>(
    `/api/v1/mechanic/maintenance/${maintenanceId}`
  );
  return data;
}

export async function toggleChecklistItem(
  maintenanceId: string,
  checklistItemId: string,
  done: boolean
): Promise<ChecklistItem> {
  const { data } = await apiClient.patch<ChecklistItem>(
    `/api/v1/mechanic/maintenance/${maintenanceId}/checklist/${checklistItemId}`,
    { done }
  );
  return data;
}

export function useMaintenanceTemplates(params?: MaintenanceTemplateFilterParams) {
  return useQuery({
    queryKey: ["maintenance-templates", params ?? {}],
    queryFn: () => fetchMaintenanceTemplates(params),
  });
}

export function useCreateTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createMaintenanceTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-templates"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useUpdateTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      templateId,
      payload,
    }: {
      templateId: string;
      payload: MaintenanceTemplateUpsertPayload;
    }) => updateMaintenanceTemplate(templateId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-templates"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useDuplicateTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: duplicateMaintenanceTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-templates"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useArchiveTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: archiveMaintenanceTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-templates"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useRestoreTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: restoreMaintenanceTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-templates"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}

export function useMaintenanceDetail(maintenanceId?: string | null) {
  return useQuery({
    queryKey: ["maintenance-detail", maintenanceId],
    queryFn: () => fetchMaintenanceDetail(maintenanceId!),
    enabled: Boolean(maintenanceId),
  });
}

export function useToggleChecklistItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      maintenanceId,
      checklistItemId,
      done,
    }: {
      maintenanceId: string;
      checklistItemId: string;
      done: boolean;
    }) => toggleChecklistItem(maintenanceId, checklistItemId, done),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-history"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-detail"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
    },
  });
}

// ── Phase C: Maintenance Calendar & Rescheduling ─────────────────────────────

export interface MaintenanceCalendarItem extends MaintenanceItem {
  component_name?: string | null;
  part_key?: string | null;
  is_overdue: boolean;
  has_short_parts: boolean;
}

export interface CalendarRaceMarker {
  race_name: string;
  event_date: string;
  location?: string | null;
  round_number?: number | null;
}

export interface MaintenanceCalendarSummary {
  total_in_range: number;
  scheduled_count: number;
  in_progress_count: number;
  completed_count: number;
  overdue_count: number;
  short_parts_count: number;
}

export interface MaintenanceCalendarResponse {
  start: string;
  end: string;
  summary: MaintenanceCalendarSummary;
  items: MaintenanceCalendarItem[];
  race_events: CalendarRaceMarker[];
}

export interface MaintenanceCalendarFilterParams {
  start?: string;
  end?: string;
  vehicle_id?: string;
  status?: string;
  part_key?: string;
}

export interface RescheduleMaintenancePayload {
  maintenance_date: string;
  description?: string | null;
}

export async function fetchMechanicCalendar(
  params?: MaintenanceCalendarFilterParams
): Promise<MaintenanceCalendarResponse> {
  const { data } = await apiClient.get<MaintenanceCalendarResponse>("/api/v1/mechanic/calendar", {
    params,
  });
  return data;
}

export async function rescheduleMaintenance(
  maintenanceId: string,
  payload: RescheduleMaintenancePayload
): Promise<MaintenanceCalendarItem> {
  const { data } = await apiClient.patch<MaintenanceCalendarItem>(
    `/api/v1/mechanic/maintenance/${maintenanceId}/reschedule`,
    payload
  );
  return data;
}

export function useMechanicCalendar(params?: MaintenanceCalendarFilterParams) {
  return useQuery({
    queryKey: ["maintenance-calendar", params ?? {}],
    queryFn: () => fetchMechanicCalendar(params),
  });
}

export function useRescheduleMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      maintenanceId,
      payload,
    }: {
      maintenanceId: string;
      payload: RescheduleMaintenancePayload;
    }) => rescheduleMaintenance(maintenanceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-history"] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-detail"] });
      queryClient.invalidateQueries({ queryKey: ["mechanic-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["vehicle-blueprint"] });
    },
  });
}
