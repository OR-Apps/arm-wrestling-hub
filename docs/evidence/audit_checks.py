"""Read-only source audit; execute legacy application ONLY in a temporary copy.

Run from any directory: python docs/evidence/audit_checks.py
Requires Flask from the review environment; installs nothing.
"""
from pathlib import Path
from collections import Counter
import hashlib
import gc
import importlib.util
import json
import os
import random
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
PRIMARY = ROOT / "Armwrestling_V34_1_Fixed_Download"
REFERENCE = ROOT / "example-project-tsm-manager-hub-main" / "tsm-manager-hub-main"
sys.dont_write_bytecode = True


def snapshot(folder):
    return {p.relative_to(folder).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(folder.rglob("*")) if p.is_file()}


def main():
    before = {"primary": snapshot(PRIMARY), "reference": snapshot(REFERENCE)}
    report = {"source_sha256": before, "observations": {}, "bracket_checks": {}}
    with tempfile.TemporaryDirectory(prefix="armwrestling-audit-", dir=Path(__file__).parent) as temp:
        assert Path(temp).resolve().is_relative_to(Path(__file__).parent.resolve())
        copied = Path(temp) / "legacy"
        shutil.copytree(PRIMARY, copied)
        os.environ["ADMIN_TOKEN"] = "audit-only-password"
        spec = importlib.util.spec_from_file_location("legacy_audit", copied / "app.py")
        legacy = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(legacy)
        legacy.app.config.update(TESTING=True)
        admin = legacy.app.test_client()
        other = legacy.app.test_client()
        public = legacy.app.test_client()
        observations = report["observations"]
        observations["unauthenticated_state_status"] = public.get("/api/state").status_code
        observations["unauthenticated_write_status"] = public.post("/api/divisions", json={"name": "blocked"}).status_code
        admin.post("/login", data={"password": "audit-only-password"})
        other.post("/login", data={"password": "audit-only-password"})
        try:
            observations["initial_rename_status"] = admin.post("/api/tournaments/name", json={"name": "Audit A"}).status_code
        except PermissionError:
            observations["initial_rename_error"] = "PermissionError on Windows while SQLite connections await garbage collection"
            gc.collect()
            observations["rename_after_gc_status"] = admin.post("/api/tournaments/name", json={"name": "Audit A"}).status_code
        admin.post("/api/tournaments", json={"name": "Audit B"})
        observations["other_session_after_create"] = other.get("/api/tournaments").json["name"]
        admin.post("/api/tournaments/select", json={"folder": "Audit_A"})
        observations["other_session_after_select"] = other.get("/api/tournaments").json["name"]
        with legacy.conn() as conn:
            observations["foreign_key_definitions"] = sum(len(conn.execute(f"PRAGMA foreign_key_list({row[0]})").fetchall()) for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall())
            observations["sqlite_foreign_keys_enabled"] = conn.execute("PRAGMA foreign_keys").fetchone()[0]
            observations["schema"] = [dict(row) for row in conn.execute("SELECT name,sql FROM sqlite_master WHERE type IN ('table','index') ORDER BY type,name")]
        # A browser-supplied foreign Origin is accepted by the legacy mutation path.
        observations["foreign_origin_write_status"] = admin.post("/api/divisions", json={"name": "Origin check"}, headers={"Origin": "https://foreign.invalid"}).status_code
        # This is an Origin check, not a claim that browser SameSite protections are bypassed.
        scenarios = []
        errors = []
        for count in (*range(2, 33), 64, 128):
            for seed in (0, 1):
                for reset in (False, True):
                    rng = random.Random(seed)
                    with legacy.conn() as conn:
                        division = conn.execute("INSERT INTO divisions(name) VALUES(?)", (f"simulation-{count}-{seed}-{reset}",)).lastrowid
                        for entrant in range(count):
                            conn.execute("INSERT INTO players(division_id,name) VALUES(?,?)", (division, f"P{entrant}"))
                        legacy.random.seed(seed)
                        legacy.build_fixed(conn, division)
                        decisions = 0
                        while True:
                            nodes = legacy.bracket_nodes(conn, division)
                            ready = [n for n in nodes if n["winner"] is None and not n["inactive"] and n["p1"] is not None and n["p2"] is not None]
                            if not ready:
                                break
                            match = ready[0]
                            winner = match["p2"] if match["stage"] == "GF1" and reset else match["p1"] if match["stage"] == "GF1" else rng.choice((match["p1"], match["p2"]))
                            conn.execute("UPDATE bracket_nodes SET winner=? WHERE id=?", (winner, match["id"]))
                            decisions += 1
                            legacy.resolve(conn, division)
                            if decisions > 3 * count:
                                raise AssertionError("nonterminating simulation")
                        placements = legacy.fixed_placements(conn, division)
                        loss_count = Counter()
                        for match in legacy.bracket_nodes(conn, division):
                            if match["winner"] is not None and not match["bye"] and match["p1"] is not None and match["p2"] is not None:
                                loss_count[match["p2"] if match["winner"] == match["p1"] else match["p1"]] += 1
                        champion = next((p["player_id"] for p in placements if p["place"] == 1), None)
                        expected = 2 * count - (1 if reset else 2)
                        valid = len(placements) == count and len({p["player_id"] for p in placements}) == count and decisions == expected and champion is not None and loss_count[champion] < 2 and all(loss_count[p] == 2 for p in legacy.roster(conn, division) if p != champion)
                        result = {"entrants": count, "seed": seed, "final_reset": reset, "decisions": decisions, "placements": len(placements), "valid": valid}
                        scenarios.append(result)
                        if not valid:
                            errors.append(result)
                        # Each simulation is independent; keep graph traversal bounded.
                        conn.execute("DELETE FROM bracket_edges WHERE source_id IN (SELECT id FROM bracket_nodes WHERE division_id=?)", (division,))
                        conn.execute("DELETE FROM bracket_nodes WHERE division_id=?", (division,))
                        conn.execute("DELETE FROM players WHERE division_id=?", (division,))
                        conn.execute("DELETE FROM divisions WHERE id=?", (division,))
        report["bracket_checks"] = {"scenarios": len(scenarios), "passed": len(scenarios) - len(errors), "failures": errors, "scope": "2..32, 64 and 128 entrants; two random seeds; both final outcomes; termination, match count, unique complete placements and loss invariants"}
        # Isolate a small two-division fixture for table and lifecycle checks.
        admin.post("/api/tournaments", json={"name": "Lifecycle"})
        division_ids = []
        for label, people in (("One", ["Shared Athlete", "One opponent"]), ("Two", ["Shared Athlete", "Two opponent"])):
            response = admin.post("/api/divisions", json={"name": label})
            division = next(d["id"] for d in response.json["divisions"] if d["name"] == label)
            division_ids.append(division)
            for person in people:
                admin.post("/api/players", json={"division_id": division, "name": person})
            admin.post(f"/api/fixed/start/{division}", json={})
        state = public.get("/api/state").json
        observations["auto_assignments_with_shared_athlete"] = len(state["table_assignments"])
        waiting = next(n for n in state["bracket_nodes"] if n["division_id"] == division_ids[1] and n["stage"] == "W")
        observations["manual_assign_shared_athlete_status"] = admin.post("/api/tables/assign", json={"match_id": waiting["id"], "table_number": 2}).status_code
        first = next(n for n in state["bracket_nodes"] if n["division_id"] == division_ids[0] and n["stage"] == "W")
        winner_response = admin.post(f"/api/fixed/winner/{first['id']}", json={"player_id": first["p1"]})
        observations["winner_record_status"] = winner_response.status_code
        observations["winner_repeat_status"] = admin.post(f"/api/fixed/winner/{first['id']}", json={"player_id": first["p1"]}).status_code
        undo_response = admin.post(f"/api/fixed/undo/{first['id']}", json={})
        observations["undo_status"] = undo_response.status_code
        observations["undo_cleared_target"] = next(n for n in undo_response.json["state"]["bracket_nodes"] if n["id"] == first["id"])["winner"] is None
        observations["legacy_generate_while_fixed_exists_status"] = admin.post(f"/api/generate/{division_ids[0]}", json={}).status_code
        # Reverse order exposes the missing fixed/start check against legacy results.
        admin.post("/api/tournaments", json={"name": "Mixed engines"})
        response = admin.post("/api/divisions", json={"name": "Mixed"})
        division = next(d["id"] for d in response.json["divisions"] if d["name"] == "Mixed")
        for person in ("A", "B", "C", "D"):
            admin.post("/api/players", json={"division_id": division, "name": person})
        admin.post(f"/api/generate/{division}", json={})
        observations["fixed_start_while_legacy_exists_status"] = admin.post(f"/api/fixed/start/{division}", json={}).status_code
        # Reset recreates node ids without deleting display win_events.
        admin.post("/api/tournaments", json={"name": "Reset events"})
        response = admin.post("/api/divisions", json={"name": "Reset"})
        division = next(d["id"] for d in response.json["divisions"] if d["name"] == "Reset")
        for person in ("A", "B"):
            admin.post("/api/players", json={"division_id": division, "name": person})
        started = admin.post(f"/api/fixed/start/{division}", json={}).json
        match = next(n for n in started["bracket_nodes"] if n["stage"] == "W")
        admin.post(f"/api/fixed/winner/{match['id']}", json={"player_id": match["p1"]})
        reset_response = admin.post(f"/api/fixed/reset/{division}", json={})
        observations["reset_status"] = reset_response.status_code
        observations["win_events_remaining_after_reset"] = len(reset_response.json["win_events"])
        observations["reset_preserves_first_round"] = any(n["stage"] == "W" and n["p1"] == match["p1"] and n["p2"] == match["p2"] for n in reset_response.json["bracket_nodes"])
        conn.close()
        del conn
        gc.collect()
    report["sources_unchanged"] = before == {"primary": snapshot(PRIMARY), "reference": snapshot(REFERENCE)}
    report["runtime"] = {"python": sys.version.split()[0], "flask": __import__("importlib.metadata", fromlist=["version"]).version("flask")}
    destination = Path(__file__).with_name("audit-results.json")
    destination.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "source_sha256"}, indent=2))
    if not report["sources_unchanged"] or errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
