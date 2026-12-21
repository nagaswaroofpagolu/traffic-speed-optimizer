import unittest
from fastapi.testclient import TestClient
from app import app
class LabTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app,base_url="http://127.0.0.1")
    def test_benchmark(self):
        d=self.client.get("/api/benchmark").json()
        self.assertEqual(d["test_samples"],320);self.assertEqual(len(d["results"]),4)
        self.assertEqual(d["planning_model"],"Random forest")
        self.assertTrue(all(m["red_mae_s"]>=0 and m["green_mae_s"]>=0 for m in d["results"]))
    def test_independent_scenarios(self):
        request={"intersections":[{"name":"A","scenario":{}},{"name":"B","scenario":{"elapsed":100}}]}
        r=self.client.post("/api/corridor",json=request);self.assertEqual(r.status_code,200)
        d=r.json();self.assertEqual(d["summary"]["count"],2)
        self.assertIsNone(d["intersections"][1]["result"]["target_speed_kmh"])
        self.assertTrue(d["intersections"][1]["result"]["phase_overrun"])
        self.assertEqual(d["summary"]["feasible"],int(d["intersections"][0]["result"]["target_speed_kmh"] is not None))
    def test_duplicate_names(self):
        i={"name":"A","scenario":{}}
        self.assertEqual(self.client.post("/api/corridor",json={"intersections":[i,i]}).status_code,422)
