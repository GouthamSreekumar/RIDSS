import assert from "node:assert/strict";
import test from "node:test";
import {
  formatLocalDatetimeInput,
  localDayBoundsISO,
  parsePlainDate,
  todayLocalDateString,
} from "./dates.ts";

test("parsePlainDate preserves calendar Y/M/D in current TZ", () => {
  const dt = parsePlainDate("2026-12-05");
  assert.ok(dt !== null);
  assert.equal(dt.getFullYear(), 2026);
  assert.equal(dt.getMonth(), 11);
  assert.equal(dt.getDate(), 5);
  assert.equal(dt.getHours(), 0);
  assert.equal(dt.getMinutes(), 0);
  assert.equal(parsePlainDate("2026-02-30"), null);
});

test("localDayBoundsISO spans exact local midnight-to-23:59:59.999", () => {
  const { startIso, endIso } = localDayBoundsISO("2026-12-05");
  const start = new Date(startIso);
  const end = new Date(endIso);
  assert.equal(start.getFullYear(), 2026);
  assert.equal(start.getMonth(), 11);
  assert.equal(start.getDate(), 5);
  assert.equal(start.getHours(), 0);
  assert.equal(end.getFullYear(), 2026);
  assert.equal(end.getMonth(), 11);
  assert.equal(end.getDate(), 5);
  assert.equal(end.getHours(), 23);
  assert.equal(end.getMinutes(), 59);
  assert.equal(end.getSeconds(), 59);
  assert.equal(end.getMilliseconds(), 999);
});

test("formatLocalDatetimeInput returns local YYYY-MM-DDTHH:MM and matches todayLocalDateString", () => {
  const dt = new Date(2026, 11, 31, 23, 30, 0, 0);
  assert.equal(formatLocalDatetimeInput(dt), "2026-12-31T23:30");
  assert.equal(todayLocalDateString(dt), "2026-12-31");
});
