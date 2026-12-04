import base64
from datetime import datetime, timedelta, timezone
import re
import zlib

from app.services.telemetry_export import (
    export_lap_telemetry_pdf,
    format_note_timestamp_utc,
)


def _extract_pdf_stream_text(pdf_bytes: bytes) -> str:
    """Decode ASCII85/FlateDecode PDF streams to inspect rendered ReportLab text."""
    chunks: list[str] = [pdf_bytes.decode("latin1", errors="ignore")]
    for match in re.finditer(rb"stream\r?\n(.*?)endstream", pdf_bytes, re.DOTALL):
        raw_stream = match.group(1).strip()
        for decoder in (
            lambda b: zlib.decompress(base64.a85decode(b.rstrip(b"~> \r\n"))),
            lambda b: zlib.decompress(b),
        ):
            try:
                chunks.append(decoder(raw_stream).decode("latin1", errors="ignore"))
                break
            except Exception:
                pass
    return "\n".join(chunks)


def test_format_note_timestamp_utc_normalizes_offsets_and_labels_utc() -> None:
    assert format_note_timestamp_utc("2026-12-04T19:00:00Z") == "Dec 04, 19:00 UTC"
    assert format_note_timestamp_utc("2026-12-05T00:30:00+05:30") == "Dec 04, 19:00 UTC"
    ist_dt = datetime(2026, 12, 5, 0, 30, tzinfo=timezone(timedelta(hours=5, minutes=30)))
    assert format_note_timestamp_utc(ist_dt) == "Dec 04, 19:00 UTC"
    assert format_note_timestamp_utc(None) == ""


def test_export_lap_telemetry_pdf_labels_note_timestamps_utc() -> None:
    pdf_bytes = export_lap_telemetry_pdf(
        session_name="Race",
        circuit_name="Yas Marina Circuit",
        season=2026,
        driver_code="VER",
        driver_number=1,
        lap_number=12,
        lap_time_str="1:27.456",
        telemetry_points=[],
        corners=[],
        notes=[
            {
                "author_name": "Race Engineer",
                "created_at": "2026-12-05T00:30:00+05:30",
                "content": "Front wing balance check before final stint.",
            }
        ],
        engineer_name="Engineer User",
    )
    assert pdf_bytes.startswith(b"%PDF")
    extracted = _extract_pdf_stream_text(pdf_bytes)
    assert "Dec 04, 19:00 UTC" in extracted
