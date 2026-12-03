import sys
from pathlib import Path

# The evaluation scripts live in the repo-level eval/ folder, outside the ai-service package.
EVAL_DIR = Path(__file__).resolve().parents[3] / "eval"
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))
