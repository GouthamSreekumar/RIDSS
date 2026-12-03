import { z } from "zod";
import {
  nonNegativeIntSchema,
  positiveIntSchema,
  trimmedOptionalString,
  trimmedRequiredString,
} from "@/lib/validation";

export const sparePartCreateSchema = z.object({
  name: trimmedRequiredString("Part name", 2, 80),
  part_number: trimmedOptionalString("Part number", 60),
  part_key: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
  quantity: nonNegativeIntSchema("Quantity"),
  low_stock_threshold: nonNegativeIntSchema("Low-stock threshold"),
  supplier: trimmedOptionalString("Supplier", 80),
  notes: trimmedOptionalString("Notes", 500),
});

export type SparePartCreateFormValues = z.input<typeof sparePartCreateSchema>;
export type SparePartCreatePayload = z.output<typeof sparePartCreateSchema>;

export const sparePartEditSchema = z.object({
  name: trimmedRequiredString("Part name", 2, 80),
  part_number: trimmedOptionalString("Part number", 60),
  part_key: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
  low_stock_threshold: nonNegativeIntSchema("Low-stock threshold"),
  supplier: trimmedOptionalString("Supplier", 80),
  notes: trimmedOptionalString("Notes", 500),
});

export type SparePartEditFormValues = z.input<typeof sparePartEditSchema>;
export type SparePartEditPayload = z.output<typeof sparePartEditSchema>;

export const receiveStockSchema = z.object({
  quantity: positiveIntSchema("Received quantity"),
  note: trimmedOptionalString("Delivery note", 300),
});

export type ReceiveStockFormValues = z.input<typeof receiveStockSchema>;
export type ReceiveStockPayload = z.output<typeof receiveStockSchema>;

export const adjustStockSchema = z.object({
  delta: z.coerce
    .number({ invalid_type_error: "Delta must be a non-zero integer." })
    .int("Delta must be a whole integer.")
    .refine((v) => v !== 0, { message: "Adjustment delta cannot be 0." }),
  reason: z.enum(["adjustment", "correction"]),
  note: trimmedRequiredString("Adjustment reason", 3, 300),
});

export type AdjustStockFormValues = z.input<typeof adjustStockSchema>;
export type AdjustStockPayload = z.output<typeof adjustStockSchema>;

export const scheduleMaintenanceSchema = z
  .object({
    vehicle_id: z.string().min(1, "Please select a target vehicle."),
    component_id: z.string().optional(),
    maintenance_date: z.string().min(1, "Maintenance date & time is required."),
    description: trimmedRequiredString("Work order description", 1, 500),
    log_as_completed: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const parsed = new Date(data.maintenance_date);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maintenance_date"],
        message: "Enter a valid maintenance date and time.",
      });
      return;
    }
    if (!data.log_as_completed && parsed.getTime() < Date.now() - 2 * 60 * 1000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maintenance_date"],
        message: "Past dates are only allowed when logging an already-completed record.",
      });
    }
  });

export type ScheduleMaintenanceFormValues = z.input<typeof scheduleMaintenanceSchema>;

export const overrideCompletionSchema = z.object({
  override_reason: trimmedRequiredString("Override justification", 3, 300),
});

export type OverrideCompletionFormValues = z.input<typeof overrideCompletionSchema>;

export const maintenanceTemplateSchema = z.object({
  name: trimmedRequiredString("Template name", 3, 60),
  description: trimmedOptionalString("Template description", 300),
  part_key: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
  estimated_minutes: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === undefined || v === null || String(v).trim() === "") return null;
      const n = Number(v);
      return Number.isNaN(n) ? NaN : n;
    })
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 10080), {
      message: "Estimated duration must be a whole number of minutes (1-10080).",
    }),
  steps: z
    .array(trimmedRequiredString("Checklist step", 3, 200))
    .min(1, "Template must include at least 1 checklist step.")
    .max(30, "Maximum 30 steps allowed per template.")
    .refine(
      (steps) => {
        const seen = new Set<string>();
        for (const s of steps) {
          const low = s.trim().toLowerCase();
          if (seen.has(low)) return false;
          seen.add(low);
        }
        return true;
      },
      { message: "Duplicate checklist steps are not allowed within a template." }
    ),
});

export type MaintenanceTemplateFormValues = z.input<typeof maintenanceTemplateSchema>;

export const rescheduleMaintenanceSchema = z
  .object({
    maintenance_date: z.string().min(1, "Maintenance date & time is required."),
    description: trimmedOptionalString("Work order description", 500),
  })
  .superRefine((data, ctx) => {
    const parsed = new Date(data.maintenance_date);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maintenance_date"],
        message: "Enter a valid maintenance date and time.",
      });
      return;
    }
    if (parsed.getTime() < Date.now() - 2 * 60 * 1000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maintenance_date"],
        message: "Rescheduled date & time cannot be in the past.",
      });
    }
  });

export type RescheduleMaintenanceFormValues = z.input<typeof rescheduleMaintenanceSchema>;

