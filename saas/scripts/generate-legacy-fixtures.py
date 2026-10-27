"""Freeze graph fixtures from read-only legacy functions; no Flask import or source-directory writes.

Only named pure/SQLite graph functions are compiled from their AST. Every scenario
uses an in-memory database. Fresh clones can run tests with the committed fixture;
regeneration requires the owner's ignored original Flask snapshot.
"""
import ast
import hashlib
import json
from pathlib import Path
import random
import sqlite3

root = Path(__file__).resolve().parents[2]
source = root / "Armwrestling_V34_1_Fixed_Download" / "app.py"
original = source.read_bytes()
names = {"roster", "bracket_nodes", "put_node", "route", "fill_slot", "resolve", "build_fixed", "fixed_placements"}
tree = ast.parse(original)
functions = ast.Module(body=[node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names], type_ignores=[])
namespace = {"random": random}
exec(compile(functions, str(source), "exec"), namespace)

def normalize(connection):
    """Stable domain keys replace SQLite integer node IDs without changing paths."""
    nodes = [dict(row) for row in connection.execute("select * from bracket_nodes order by sort_order")]
    ids = {node["id"]: f'{node["stage"]}:{node["round"]}:{node["slot"]}' for node in nodes}
    participant = lambda value: f"p-{value}" if value is not None else None
    projected = [{"id": ids[node["id"]], "p1": participant(node["p1"]), "p2": participant(node["p2"]), "winner": participant(node["winner"]),
                  "state": "inactive" if node["inactive"] else "bye" if node["bye"] else "completed" if node["winner"] else "ready" if node["p1"] and node["p2"] else "pending"} for node in nodes]
    edges = [{"source": ids[row["source_id"]], "destination": ids[row["dest_id"]], "slot": row["dest_slot"], "kind": row["kind"]} for row in connection.execute("select * from bracket_edges")]
    return projected, edges, ids

cases = []
for count in [*range(2, 33), 64, 128]:
    for seed in [0, 1]:
        for reset in [False, True]:
            connection = sqlite3.connect(":memory:")
            connection.row_factory = sqlite3.Row
            connection.executescript("""
                create table players(id integer primary key,division_id integer);
                create table bracket_nodes(id integer primary key,division_id integer,stage text,round integer,slot integer,sort_order integer,p1 integer,p2 integer,winner integer,bye integer default 0,inactive integer default 0);
                create table bracket_edges(source_id integer,dest_id integer,dest_slot integer,kind text);
            """)
            for person in range(1, count + 1):
                connection.execute("insert into players values(?,1)", (person,))
            entrants = list(range(1, count + 1))
            rng = random.Random(seed)
            rng.shuffle(entrants)
            positions = [1, 2]
            while len(positions) < 1 << (count - 1).bit_length():
                total = 2 * len(positions) + 1
                positions = [value for position in positions for value in (position, total - position)]
            draw = [entrants[position - 1] if position <= count else None for position in positions]
            namespace["build_fixed"](connection, 1, [(index // 2, draw[index], draw[index + 1]) for index in range(0, len(draw), 2)])
            initial, edges, ids = normalize(connection)
            decisions = []
            while True:
                ready = next((dict(row) for row in namespace["bracket_nodes"](connection, 1) if row["winner"] is None and not row["inactive"] and row["p1"] and row["p2"]), None)
                if ready is None:
                    break
                winner = ready["p2"] if reset else ready["p1"]
                if ready["stage"] != "GF1":
                    winner = rng.choice([ready["p1"], ready["p2"]])
                decisions.append({"node": ids[ready["id"]], "winner": f"p-{winner}"})
                connection.execute("update bracket_nodes set winner=? where id=?", (winner, ready["id"]))
                namespace["resolve"](connection, 1)
                assert len(decisions) <= 2 * count
            final, _, _ = normalize(connection)
            placements = [{"participantId": f'p-{row["player_id"]}', "place": row["place"]} for row in namespace["fixed_placements"](connection, 1)]
            cases.append({"count": count, "seed": seed, "reset": reset, "draw": [f"p-{person}" if person else None for person in draw], "initial": initial, "edges": edges, "decisions": decisions, "final": final, "standings": placements})
            connection.close()

destination = root / "saas" / "tests" / "fixtures" / "legacy-fixed.json"
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps({"sourceSha256": hashlib.sha256(original).hexdigest(), "cases": cases}, separators=(",", ":")), encoding="utf-8")
assert source.read_bytes() == original
print(f"Frozen {len(cases)} legacy graph cases; original source unchanged.")
