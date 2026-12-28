"""Read the existing literal match_test cases without importing the Python extension or Nose."""

import ast
import json
from pathlib import Path

source = Path(__file__).resolve().parents[3] / "tests" / "test_matching.py"
cases = [
    [ast.literal_eval(arg) for arg in call.args]
    for call in ast.walk(ast.parse(source.read_text(encoding="utf-8")))
    if isinstance(call, ast.Call) and isinstance(call.func, ast.Name) and call.func.id == "match_test"
]
print(json.dumps(cases))
