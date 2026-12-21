# SignalFlow — Predictive Traffic Signal & Speed Optimization for Energy Savings

A reproducible educational ML and optimization simulator. **Not a road navigation or actual traffic-control system. Use only simulated scenarios, never as driving guidance.**

## Run
Windows: double-click `run-windows.bat`. Or, using Python 3.10–3.12:
```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8002
```
Open http://127.0.0.1:8002. API docs: /docs. Training is deterministic with fixed seed and occurs at first request.

## Features
- Interactive scenario form and morning, midday and phase-overrun presets.
- 240-second predicted signal timeline, nominal baseline/candidate arrival and buffered predicted green intervals.
- Calibrated duration-error margins and held-out MAE comparison against a constant training-mean baseline.
- Estimated baseline red wait and illustrative avoided-stop energy; explicit null when no estimate is available.
- Export simulated scenario as JSON and synthetic training data as CSV, including split labels.

## Model and optimization
The simulator creates 24 independent synthetic days with 80 cycles each. Features: sin/cos time, congestion, previous red and green durations. Targets: red/green durations. Scikit-learn RandomForestRegressor uses first 16 days (1,280 samples); four days (320 samples) estimate the 90th percentile absolute residual of each target; four held-out days (320 samples) evaluate MAE and empirical margin coverage. These are synthetic results only. Margins are empirical, not a formal guarantee.

Combine predicted durations with the phase reported as active and elapsed time to build a 240-second simulation. Accumulate residual-based margins and a two-second heuristic boundary buffer to define narrower green windows. If elapsed exceeds prediction, withhold candidate planning. Search candidate constant speeds 10–configured limit in 0.5 km/h increments and choose feasible speed closest to baseline. No real-world safety guidance.

Energy proxy is dissipated kinetic energy (0.5 * mass * speed^2) plus an adjustable illustrative idle load in watts times predicted baseline red wait. Convert joules to kWh. A candidate only avoids this proxy when nominal baseline arrival is red and a buffered candidate exists; no actual fuel, battery, drag, acceleration, regen or road-grade prediction.

## Architecture
Browser scenario dashboard → FastAPI → synthetic data / random forest → calibration margins and predicted phase timeline → discrete search → wait and energy proxy → JSON and timeline.

## Tests
```bash
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
```
Tests cover split counts, held-out performance, windows, bounds, calibration buffer, overrun, no candidate, validation and actual CSV export.

## Limitations
No real-world signal logs/GPS, no LSTM, fixed-duration forecast per scenario, no actual transport or energy validation. Synthetic data generated from a known distribution. Future work: licensed real signal history, external validation and uncertainty calibration for real settings.

## Verification status

Core unit and API integration suites passed in the development environment. Run the documented tests and verify the UI on your own machine before presenting the project. The portfolio was developed with AI assistance; this repository documents the implemented scope rather than claiming production certification.

## Version 3 — Simulation Lab
The interface includes animated approach playback and a clock scrubber; phase overrun withholds the playback and candidate. The intersection comparison endpoint accepts 2–5 independent scenarios and aggregates estimates only for feasible candidates. It is not a synchronized multi-intersection traffic network. The benchmark evaluates training-mean, Ridge, random forest and Extra Trees on identical synthetic held-out days; random forest remains the planning model.
