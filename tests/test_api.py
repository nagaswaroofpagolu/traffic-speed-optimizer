import csv,io,unittest
from fastapi.testclient import TestClient
from app import app
class ApiTests(unittest.TestCase):
    def setUp(self):self.client=TestClient(app,base_url='http://127.0.0.1')
    def test_assets(self):
        for url in ("/","/app.js","/style.css","/api/metrics"):self.assertEqual(self.client.get(url).status_code,200)
    def test_default_scenario(self):
        r=self.client.post("/api/simulate",json={})
        self.assertEqual(r.status_code,200);d=r.json()
        self.assertIsNotNone(d["target_speed_kmh"]);self.assertGreater(d["estimated_avoided_kwh"],0)
    def test_validation(self):
        for data in ({"current_speed":60,"speed_limit":40},{"distance":-1},{"phase":"yellow"},{"hour":24},{"congestion":1.5}):
            self.assertEqual(self.client.post("/api/simulate",json=data).status_code,422)
    def test_dataset_split(self):
        r=self.client.get("/api/dataset.csv");data=list(csv.DictReader(io.StringIO(r.text)))
        self.assertEqual(len(data),1920);self.assertEqual(len([v for v in data if v["split"]=="test"]),320)
if __name__=="__main__":unittest.main()
