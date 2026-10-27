# Legacy graph fixtures

`legacy-fixed.json` freezes 132 independent executions of the unchanged Flask graph functions: 2–32, 64 and 128 entrants, two seeds and both final outcomes. It includes draws, initial/final node states, edges, decisions and placements. IDs and names are synthetic. Its `sourceSha256` identifies the original `app.py`; JSON remains standard comment-free fixture data.

Regenerate with `python saas/scripts/generate-legacy-fixtures.py` from a workspace containing the original ignored Flask snapshot. The script reads its AST and executes only named graph functions against in-memory SQLite. It neither imports Flask nor modifies the original. Unit tests compare topology, bye propagation, finals, placements and loss/match counts with these frozen outputs. These are compatibility checks, not IFA certification.
