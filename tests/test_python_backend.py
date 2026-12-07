import importlib
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend_python"))


class PythonDatabaseTests(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "py_qa.db")
        os.environ["SQLITE_DB_PATH"] = self.db_path
        import database as py_db

        importlib.reload(py_db)
        py_db.init_db()
        self.db = py_db

    def tearDown(self):
        self.tmp_dir.cleanup()

    def test_project_crud_status_and_restart_persistence(self):
        created = self.db.create_project(
            raw_idea="Automated cold-chain temperature monitoring SaaS for Indian pharma logistics",
            title="ColdPulse",
            target_industry="Logistics & Supply Chain",
        )
        pid = created["id"]
        self.assertEqual(created["status"], "initialized")
        self.assertEqual(created["title"], "ColdPulse")

        # Partial state merge -> in_progress
        self.db.save_version_state(pid, 1, {"idea_expansion": {"startupName": "ColdPulse AI"}})
        mid = self.db.get_project_detail(pid)
        self.assertEqual(mid["title"], "ColdPulse AI")
        self.assertEqual(mid["status"], "in_progress")

        # Complete all 8 stages -> investor_ready
        full_patch = {
            "market_research": {"ok": True},
            "competitor_analysis": {"ok": True},
            "feasibility_analysis": {"ok": True},
            "mvp_architecture": {"ok": True},
            "mvp_prototyping": {"ok": True},
            "pitch_deck": {"ok": True},
            "investor_feedback": {"ok": True},
        }
        self.db.save_version_state(pid, 1, full_patch)
        ready = self.db.get_project_detail(pid)
        self.assertEqual(ready["status"], "investor_ready")
        self.assertEqual(len(ready["versions"][0]["state"]), 8)

        # Single-row log lifecycle
        log_id = self.db.log_agent_event(pid, 1, "idea_expansion", "running", "Started")
        self.db.update_agent_log(log_id, "completed", "Done in 4.2s", 4200)
        reloaded = self.db.get_project_detail(pid)
        self.assertEqual(len(reloaded["logs"]), 1)
        self.assertEqual(reloaded["logs"][0]["status"], "completed")
        self.assertEqual(reloaded["logs"][0]["duration_ms"], 4200)

        # Delete cascade
        self.assertTrue(self.db.delete_project(pid))
        self.assertIsNone(self.db.get_project_detail(pid))
        self.assertFalse(self.db.delete_project(pid))

    def test_python_graph_helpers(self):
        # Test pure helpers in graph.py by compiling & testing syntax cleanly
        graph_src = (ROOT / "backend_python" / "graph.py").read_text(encoding="utf-8")
        compile(graph_src, "backend_python/graph.py", "exec")
        main_src = (ROOT / "backend_python" / "main.py").read_text(encoding="utf-8")
        compile(main_src, "backend_python/main.py", "exec")

        # Verify model guard logic directly via isolated namespace extraction
        ns = {"os": os, "json": __import__("json"), "re": __import__("re"), "Dict": dict, "Any": object}
        for fn_name in ("get_model_name", "extract_json_text"):
            start = graph_src.index(f"def {fn_name}(")
            next_def = graph_src.find("\n\n", start)
            # Extract up to next top-level def/async def
            lines = graph_src[start:].splitlines()
            fn_lines = [lines[0]]
            for line in lines[1:]:
                if line and not line[0].isspace():
                    break
                fn_lines.append(line)
            exec("\n".join(fn_lines), ns)

        prev = os.environ.get("GEMINI_MODEL")
        try:
            os.environ["GEMINI_MODEL"] = "gemini-2.5-flash"
            self.assertEqual(ns["get_model_name"](), "gemini-4-hydrogen")
            os.environ["GEMINI_MODEL"] = "models/gemini-2.0-flash"
            self.assertEqual(ns["get_model_name"](), "gemini-4-hydrogen")
        finally:
            if prev is None:
                os.environ.pop("GEMINI_MODEL", None)
            else:
                os.environ["GEMINI_MODEL"] = prev

        self.assertEqual(ns["extract_json_text"]('```json\n{"ok": 1}\n```'), {"ok": 1})
        self.assertEqual(ns["extract_json_text"]('Result: {"a": "b"} end'), {"a": "b"})


if __name__ == "__main__":
    unittest.main()
