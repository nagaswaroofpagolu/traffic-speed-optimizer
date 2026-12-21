# SignalFlow Lab · React migration (V4)
A research simulation of predicted traffic phases and candidate approach strategies. React frontend, FastAPI backend, scikit-learn regression models. All 1,920 historical records are synthetic: 1,280 training, 320 calibration, 320 held-out testing. Never use this application to guide real-world driving.

## Run
Prerequisites: Python 3.10+, Node.js 20+ and npm.
```bash
npm install
npm run build
python -m pip install -r requirements.txt
```
On Windows, run `run-windows.bat` after the build; other platforms: `PORTFOLIO_REACT=1 python -m uvicorn app:app --host 127.0.0.1 --port 8002`.
Open http://127.0.0.1:8002. No remote service or paid API is needed.

## Architecture
- `frontend/App.jsx`: React form state, model charts, independent-junction comparison, scenario exports.
- `frontend/road.js`: Canvas rendering helper driven by React playback state.
- `model.py`: deterministic synthetic generation, held-out evaluation, random forest planning, ridge/extra trees/baseline comparison and calibration.
- `app.py`: FastAPI validation and model endpoints.
- `static/`: V3 fallback only; the V4 launcher explicitly serves the React build.

## Verification
Install `requirements-dev.txt`, build the React frontend, set `PORTFOLIO_REACT=1`, and run `python -m unittest discover -s tests -v`. The unchanged Python backend tests passed 14/14 in the authoring workspace. React build/browser verification remains pending until CI or Windows tests complete.

## Limits
Independent scenarios are not a synchronized traffic network. Energy is a simplified avoided-stop proxy; no live GPS, signals, or real-world measured fuel/energy savings. No SQL database is needed for this simulation.
