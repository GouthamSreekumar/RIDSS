import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def audit():
    async with AsyncSessionLocal() as session:
        # 1. Count rows in teams table
        team_rows = (await session.execute(text("SELECT team_id, team_name, principal, headquarters FROM teams"))).fetchall()
        print(f"=== TEAM AUDIT ===")
        print(f"Total Team count: {len(team_rows)}")
        for t in team_rows:
            print(f"  Team ID: {t[0]}, Name: {t[1]}, Principal: {t[2]}, HQ: {t[3]}")

        # If more than one team, count referencing records
        if len(team_rows) > 1:
            print("\nMore than one team detected! Counting referencing rows per team:")
            for t in team_rows:
                tid = t[0]
                u_cnt = (await session.execute(text("SELECT count(*) FROM users WHERE team_id = :tid"), {"tid": tid})).scalar()
                v_cnt = (await session.execute(text("SELECT count(*) FROM vehicles WHERE team_id = :tid"), {"tid": tid})).scalar()
                # driver assignments / reports
                d_cnt = (await session.execute(text("SELECT count(*) FROM driver_assignments WHERE vehicle_id IN (SELECT vehicle_id FROM vehicles WHERE team_id = :tid)"), {"tid": tid})).scalar()
                r_cnt = (await session.execute(text("SELECT count(*) FROM reports WHERE team_id = :tid"), {"tid": tid})).scalar()
                print(f"  Team '{t[1]}' ({tid}): users={u_cnt}, vehicles={v_cnt}, assignments={d_cnt}, reports={r_cnt}")

        # 2. Count non-Administrator users whose team_id is null
        # Check users joining roles
        non_admin_null_team = (await session.execute(text("""
            SELECT u.user_id, u.email, r.role_name, u.team_id
            FROM users u
            JOIN roles r ON u.role_id = r.role_id
            WHERE r.role_name != 'Administrator' AND u.team_id IS NULL
        """))).fetchall()
        print(f"\n=== NON-ADMINISTRATOR USERS WITH NULL team_id ===")
        print(f"Count: {len(non_admin_null_team)}")
        for u in non_admin_null_team:
            print(f"  User: {u[1]} ({u[2]}), user_id: {u[0]}")

        # Also count all users by role and team_id status
        all_users = (await session.execute(text("""
            SELECT r.role_name, count(*), count(u.team_id) as with_team
            FROM users u
            JOIN roles r ON u.role_id = r.role_id
            GROUP BY r.role_name
        """))).fetchall()
        print(f"\n=== USER BREAKDOWN BY ROLE ===")
        for row in all_users:
            print(f"  Role '{row[0]}': Total={row[1]}, With team_id={row[2]}")

if __name__ == "__main__":
    asyncio.run(audit())
