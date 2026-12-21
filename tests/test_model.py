import unittest
from model import generate_data,train_model,windows,green_at,buffered_green,plan,phase_at
class SimulationTests(unittest.TestCase):
    def test_train_calibration_and_holdout(self):
        x,y,d=generate_data()
        self.assertEqual(x.shape,(1920,5))
        m,metrics=train_model()
        self.assertEqual(metrics["train_samples"],1280);self.assertEqual(metrics["calibration_samples"],320);self.assertEqual(metrics["test_samples"],320)
        self.assertLess(metrics["red_mae_s"],metrics["baseline_red_mae_s"])
        self.assertLess(metrics["green_mae_s"],metrics["baseline_green_mae_s"])
    def test_windows(self):
        s=windows(35,45,"red",5)
        self.assertEqual(s[0]["end"],30)
        self.assertTrue(green_at(35,s));self.assertFalse(green_at(5,s))
        self.assertEqual(phase_at(30,s),"green")
        self.assertEqual(s[-1]["end"],240)
    def test_candidate_limit(self):
        p=plan(8,.65,40,45,"red",0,400,40,50,1200)
        if p["target_speed_kmh"] is not None:
            self.assertLessEqual(p["target_speed_kmh"],50)
            self.assertTrue(buffered_green(p["target_eta_s"],p["segments"]) or buffered_green(400/(p["target_speed_kmh"]/3.6),p["segments"]))
        self.assertGreaterEqual(p["estimated_avoided_kwh"],0)
    def test_no_candidate(self):
        p=plan(8,.65,40,45,"red",0,1500,10,10,1200)
        self.assertIsNone(p["target_speed_kmh"]);self.assertIsNone(p["estimated_avoided_kwh"])
    def test_phase_overrun(self):
        p=plan(8,.65,40,45,"red",100,400,40,50,1200)
        self.assertTrue(p["phase_overrun"]);self.assertIsNone(p["target_speed_kmh"])
    def test_buffer_with_uncertainty(self):
        s=windows(40,50,"red",0,red_margin=5,green_margin=6)
        self.assertFalse(buffered_green(43,s));self.assertTrue(buffered_green(55,s))
    def test_coverage(self):
        _,metrics=train_model()
        for k in ("test_red_coverage_pct","test_green_coverage_pct"):self.assertTrue(0<=metrics[k]<=100)

if __name__=="__main__":unittest.main()
