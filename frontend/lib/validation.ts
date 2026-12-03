import { z } from "zod";

/** Reject ASCII C0 control characters and DEL (\x00-\x1f, \x7f). */
export const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;

export function hasControlChars(val: string): boolean {
  return CONTROL_CHAR_REGEX.test(val);
}

/**
 * Shared trimmed required string validator mirroring backend `normalize_and_validate_text`.
 */
export function trimmedRequiredString(label: string, min: number, max: number) {
  return z
    .string()
    .transform((v) => v.trim())
    .refine((v) => !CONTROL_CHAR_REGEX.test(v), {
      message: `${label} cannot contain control characters.`,
    })
    .refine((v) => v.length >= min, {
      message:
        min === 1
          ? `${label} is required.`
          : `${label} must be at least ${min} characters.`,
    })
    .refine((v) => v.length <= max, {
      message: `${label} cannot exceed ${max} characters.`,
    });
}

/**
 * Shared trimmed optional string validator -> returns null/undefined when empty after trim.
 */
export function trimmedOptionalString(label: string, max: number) {
  return z
    .string()
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined || v === null) return null;
      const trimmed = v.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((v) => v === null || !CONTROL_CHAR_REGEX.test(v), {
      message: `${label} cannot contain control characters.`,
    })
    .refine((v) => v === null || v.length <= max, {
      message: `${label} cannot exceed ${max} characters.`,
    });
}

export function nonNegativeIntSchema(label: string, max = 100000) {
  return z.coerce
    .number({ invalid_type_error: `${label} must be a whole number.` })
    .int(`${label} must be a whole integer.`)
    .min(0, `${label} must be 0 or greater.`)
    .max(max, `${label} cannot exceed ${max}.`);
}

export function positiveIntSchema(label: string, max = 100000) {
  return z.coerce
    .number({ invalid_type_error: `${label} must be a whole number.` })
    .int(`${label} must be a whole integer.`)
    .min(1, `${label} must be at least 1.`)
    .max(max, `${label} cannot exceed ${max}.`);
}

export interface ShortPartDetail {
  spare_part_id: string;
  name: string;
  part_number?: string | null;
  requested: number;
  available: number;
  shortfall: number;
}

export interface UntickedItemDetail {
  checklist_item_id: string;
  position: number;
  text: string;
}

export interface ParsedApiError {
  message: string;
  code?: string;
  shortParts?: ShortPartDetail[];
  untickedCount?: number;
  untickedItems?: UntickedItemDetail[];
}

export function extractApiError(err: any, fallback = "Operation failed."): ParsedApiError {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string") {
    return { message: detail };
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    return { message: first?.msg ?? fallback };
  }
  if (detail && typeof detail === "object") {
    return {
      message: detail.message ?? fallback,
      code: detail.code,
      shortParts: Array.isArray(detail.short_parts) ? detail.short_parts : undefined,
      untickedCount: typeof detail.unticked_count === "number" ? detail.unticked_count : undefined,
      untickedItems: Array.isArray(detail.unticked_items) ? detail.unticked_items : undefined,
    };
  }
  return { message: err?.message ?? fallback };
}
