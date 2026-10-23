"""
Seed all F1 Races for seasons 2023, 2024, 2025, and 2026 into RIDSS PostgreSQL database.
Also fixes any encoding issues in circuit names.
"""
import asyncio
import logging
import sys
from datetime import datetime, timezone

sys.path.insert(0, r"d:\RIDSS\backend")

from sqlalchemy import select
from app.db.session import AsyncSessionLocal
from app.models.race_circuit import Circuit, Race
from app.services.telemetry_provider import telemetry_provider

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)

CIRCUIT_NAME_FIXES = {
    "Autdromo Hermanos Rodrguez": "Autódromo Hermanos Rodríguez",
    "Autdromo Jos Carlos Pace": "Autódromo José Carlos Pace",
    "Autodromo Hermanos Rodriguez": "Autódromo Hermanos Rodríguez",
    "Autodromo Jose Carlos Pace": "Autódromo José Carlos Pace",
}

# Country / Event name matching to canonical circuit names
EVENT_TO_CIRCUIT = {
    "Bahrain Grand Prix": "Bahrain International Circuit",
    "Saudi Arabian Grand Prix": "Jeddah Corniche Circuit",
    "Australian Grand Prix": "Albert Park Circuit",
    "Japanese Grand Prix": "Suzuka International Racing Course",
    "Chinese Grand Prix": "Shanghai International Circuit",
    "Miami Grand Prix": "Miami International Autodrome",
    "Emilia Romagna Grand Prix": "Autodromo Enzo e Dino Ferrari",
    "Monaco Grand Prix": "Circuit de Monaco",
    "Canadian Grand Prix": "Circuit Gilles-Villeneuve",
    "Spanish Grand Prix": "Circuit de Barcelona-Catalunya",
    "Austrian Grand Prix": "Red Bull Ring",
    "British Grand Prix": "Silverstone Circuit",
    "Hungarian Grand Prix": "Hungaroring",
    "Belgian Grand Prix": "Circuit de Spa-Francorchamps",
    "Dutch Grand Prix": "Circuit Zandvoort",
    "Italian Grand Prix": "Autodromo Nazionale Monza",
    "Azerbaijan Grand Prix": "Baku City Circuit",
    "Singapore Grand Prix": "Marina Bay Street Circuit",
    "United States Grand Prix": "Circuit of the Americas",
    "Mexico City Grand Prix": "Autódromo Hermanos Rodríguez",
    "São Paulo Grand Prix": "Autódromo José Carlos Pace",
    "Sao Paulo Grand Prix": "Autódromo José Carlos Pace",
    "Las Vegas Grand Prix": "Las Vegas Strip Circuit",
    "Qatar Grand Prix": "Lusail International Circuit",
    "Abu Dhabi Grand Prix": "Yas Marina Circuit",
}

# Fallback by country
COUNTRY_TO_CIRCUIT = {
    "Bahrain": "Bahrain International Circuit",
    "Saudi Arabia": "Jeddah Corniche Circuit",
    "Australia": "Albert Park Circuit",
    "Japan": "Suzuka International Racing Course",
    "China": "Shanghai International Circuit",
    "Monaco": "Circuit de Monaco",
    "Canada": "Circuit Gilles-Villeneuve",
    "Spain": "Circuit de Barcelona-Catalunya",
    "Austria": "Red Bull Ring",
    "United Kingdom": "Silverstone Circuit",
    "Great Britain": "Silverstone Circuit",
    "Hungary": "Hungaroring",
    "Belgium": "Circuit de Spa-Francorchamps",
    "Netherlands": "Circuit Zandvoort",
    "Azerbaijan": "Baku City Circuit",
    "Singapore": "Marina Bay Street Circuit",
    "Mexico": "Autódromo Hermanos Rodríguez",
    "Brazil": "Autódromo José Carlos Pace",
    "Qatar": "Lusail International Circuit",
    "United Arab Emirates": "Yas Marina Circuit",
    "UAE": "Yas Marina Circuit",
}


async def seed_races():
    async with AsyncSessionLocal() as db:
        # 1. Fix circuit names in DB
        circuits_res = await db.execute(select(Circuit))
        circuits = circuits_res.scalars().all()
        for c in circuits:
            for bad_name, good_name in CIRCUIT_NAME_FIXES.items():
                if bad_name in c.circuit_name:
                    logger.info("Fixing circuit name: %s -> %s", c.circuit_name, good_name)
                    c.circuit_name = good_name

        await db.commit()

        # Re-fetch circuits map
        circuits_res = await db.execute(select(Circuit))
        circuits = circuits_res.scalars().all()
        circuit_map = {c.circuit_name.lower().strip(): c for c in circuits}

        logger.info("Loaded %d circuits from database.", len(circuits))

        # 2. Existing races in DB
        races_res = await db.execute(select(Race))
        existing_races = races_res.scalars().all()
        existing_keys = {(r.season, r.race_name.lower().strip()) for r in existing_races}
        logger.info("Found %d existing races in DB.", len(existing_races))

        # 3. Iterate over seasons 2023, 2024, 2025, 2026
        total_added = 0
        for season in [2023, 2024, 2025, 2026]:
            logger.info("Fetching official FastF1 schedule for season %d...", season)
            events = telemetry_provider.get_event_schedule(season)
            if not events:
                logger.warning("No FastF1 events returned for season %d", season)
                continue

            for ev in events:
                event_name = ev.get("event_name", "").strip()
                if not event_name or ev.get("round_number", 0) <= 0:
                    continue

                key = (season, event_name.lower().strip())
                if key in existing_keys:
                    continue

                # Match to circuit
                circuit_obj = None
                matched_name = EVENT_TO_CIRCUIT.get(event_name)
                if matched_name and matched_name.lower() in circuit_map:
                    circuit_obj = circuit_map[matched_name.lower()]
                else:
                    # Try country
                    country = ev.get("country", "").strip()
                    c_name = COUNTRY_TO_CIRCUIT.get(country)
                    if c_name and c_name.lower() in circuit_map:
                        circuit_obj = circuit_map[c_name.lower()]
                    elif "miami" in event_name.lower():
                        circuit_obj = circuit_map.get("miami international autodrome")
                    elif "las vegas" in event_name.lower():
                        circuit_obj = circuit_map.get("las vegas strip circuit")
                    elif "united states" in event_name.lower() or "cota" in event_name.lower() or "austin" in event_name.lower():
                        circuit_obj = circuit_map.get("circuit of the americas")
                    elif "imola" in event_name.lower() or "emilia" in event_name.lower():
                        circuit_obj = circuit_map.get("autodromo enzo e dino ferrari")
                    elif "monza" in event_name.lower() or "italian" in event_name.lower():
                        circuit_obj = circuit_map.get("autodromo nazionale monza")
                    elif "barcelona" in event_name.lower() or "spanish" in event_name.lower():
                        circuit_obj = circuit_map.get("circuit de barcelona-catalunya")

                if not circuit_obj:
                    # Fallback to first circuit
                    circuit_obj = circuits[0]
                    logger.warning("Could not explicitly match '%s' (%s), using %s", event_name, ev.get("country"), circuit_obj.circuit_name)

                # Parse date
                date_str = ev.get("event_date")
                race_dt = None
                if date_str:
                    try:
                        race_dt = datetime.fromisoformat(str(date_str).replace("Z", "+00:00"))
                        if race_dt.tzinfo is None:
                            race_dt = race_dt.replace(tzinfo=timezone.utc)
                    except Exception:
                        race_dt = None

                if not race_dt:
                    race_dt = datetime(season, 7, 1, 14, 0, 0, tzinfo=timezone.utc)

                new_race = Race(
                    race_name=event_name,
                    circuit_id=circuit_obj.circuit_id,
                    race_date=race_dt,
                    season=season,
                )
                db.add(new_race)
                existing_keys.add(key)
                total_added += 1

        await db.commit()
        logger.info("Successfully added %d official races to the database across seasons 2023-2026!", total_added)


if __name__ == "__main__":
    asyncio.run(seed_races())
