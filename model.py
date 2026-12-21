"""Reproducible synthetic signal simulator, regression and educational optimization."""
import math
from functools import lru_cache
import numpy as np
from sklearn.ensemble import RandomForestRegressor, ExtraTreesRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error

SEED=2026
HORIZON=240

def features(hour,congestion,previous_red,previous_green):
    radians=hour*2*math.pi/24
    return [math.sin(radians),math.cos(radians),congestion,previous_red,previous_green]

def generate_data(days=24,cycles_per_day=80,seed=SEED):
    rng=np.random.default_rng(seed)
    rows=[];targets=[];day_ids=[]
    for day in range(days):
        prior_red,prior_green=38.,42.
        day_factor=rng.normal(0,2)
        for cycle in range(cycles_per_day):
            hour=(cycle+.5)*24/cycles_per_day
            peak=math.exp(-((hour-8)/2.2)**2)+math.exp(-((hour-17)/2.5)**2)
            congestion=float(np.clip(.2+.62*peak+rng.normal(0,.12),0,1))
            red=float(np.clip(27+22*congestion+.25*(prior_red-38)+day_factor+rng.normal(0,3),20,75))
            green=float(np.clip(32+27*congestion+.3*(prior_green-42)-day_factor+rng.normal(0,3),20,85))
            rows.append(features(hour,congestion,prior_red,prior_green));targets.append([red,green]);day_ids.append(day)
            prior_red,prior_green=red,green
    return np.asarray(rows),np.asarray(targets),np.asarray(day_ids)

@lru_cache(maxsize=1)
def train_model():
    x,y,days=generate_data()
    train=days<16;cal=(days>=16)&(days<20);test=days>=20
    model=RandomForestRegressor(n_estimators=100,min_samples_leaf=5,max_depth=9,random_state=SEED,n_jobs=1)
    model.fit(x[train],y[train])
    # Absolute-residual 90th percentile estimated on calibration days, not test.
    margins=np.quantile(np.abs(y[cal]-model.predict(x[cal])),.90,axis=0,method="higher")
    pred=model.predict(x[test]);errors=np.abs(y[test]-pred)
    mae=mean_absolute_error(y[test],pred,multioutput="raw_values")
    baseline=mean_absolute_error(y[test],np.tile(y[train].mean(axis=0),(int(test.sum()),1)),multioutput="raw_values")
    coverage=(errors<=margins).mean(axis=0)
    report={"train_samples":int(train.sum()),"calibration_samples":int(cal.sum()),"test_samples":int(test.sum()),
            "red_mae_s":round(float(mae[0]),2),"green_mae_s":round(float(mae[1]),2),
            "baseline_red_mae_s":round(float(baseline[0]),2),"baseline_green_mae_s":round(float(baseline[1]),2),
            "red_margin_s":round(float(margins[0]),2),"green_margin_s":round(float(margins[1]),2),
            "test_red_coverage_pct":round(100*float(coverage[0]),1),"test_green_coverage_pct":round(100*float(coverage[1]),1),
            "data":"Synthetic, independent held-out days","model":"Random forest regression","horizon_s":HORIZON}
    return model,report

def windows(red,green,phase,elapsed,horizon=HORIZON,red_margin=0.,green_margin=0.):
    # Condition on the phase still being observed. Model miss indicated separately.
    remaining=max(1.,(red if phase=="red" else green)-elapsed)
    segments=[];start=0.;color=phase;cum_margin=0.
    while start<horizon:
        duration=remaining if not segments else (red if color=="red" else green)
        margin=red_margin if color=="red" else green_margin
        end=min(start+duration,horizon)
        # Conservative heuristic: accumulated uncertainty around transitions.
        latest_start=start+(cum_margin if segments else 0.)+2
        earliest_end=min(end,end-(cum_margin+margin)-2)
        segment={"phase":color,"start":round(start,3),"end":round(end,3),
                 "buffer_start":round(latest_start,3) if color=="green" and latest_start<earliest_end else None,
                 "buffer_end":round(earliest_end,3) if color=="green" and latest_start<earliest_end else None}
        segments.append(segment);cum_margin+=margin;start=end;color="green" if color=="red" else "red"
    return segments

def green_at(t,segments,margin=2):
    return any(s["phase"]=="green" and s["start"]+margin<=t<=s["end"]-margin for s in segments)

def buffered_green(t,segments):
    return any(s["buffer_start"] is not None and s["buffer_start"]<=t<=s["buffer_end"] for s in segments)

def phase_at(t,segments):
    return next((s["phase"] for s in segments if s["start"]<=t<s["end"]),None)

def plan(hour,congestion,previous_red,previous_green,phase,elapsed,distance,current_speed,speed_limit,mass,idle_watts=600):
    model,metrics=train_model()
    red,green=map(float,model.predict([features(hour,congestion,previous_red,previous_green)])[0])
    phase_overrun=elapsed>=(red if phase=="red" else green)
    segments=windows(red,green,phase,elapsed,red_margin=metrics["red_margin_s"],green_margin=metrics["green_margin_s"])
    baseline_eta=distance/(current_speed/3.6);baseline_phase=phase_at(baseline_eta,segments)
    baseline_green=baseline_phase=="green"
    baseline_buffered=buffered_green(baseline_eta,segments)
    # When observed phase outlasts prediction, do not pretend the forecast is reliable.
    candidates=[(float(speed),float(distance/(speed/3.6))) for speed in np.arange(10,speed_limit+.001,.5)]
    candidates=[(speed,t) for speed,t in candidates if buffered_green(t,segments)] if not phase_overrun else []
    target=min(candidates,key=lambda v:(abs(v[0]-current_speed),v[1])) if candidates else None
    next_green=next((s["start"] for s in segments if s["phase"]=="green" and s["start"]>=baseline_eta),None)
    # Energy proxy only for nominal red arrival with a predicted next green.
    wait=0. if baseline_green else (max(0.,next_green-baseline_eta) if next_green is not None else None)
    stop_energy=(0. if baseline_green else (0.5*mass*(current_speed/3.6)**2+idle_watts*wait)/3_600_000) if wait is not None else None
    avoided=stop_energy if target and baseline_phase=="red" and stop_energy is not None else (0. if stop_energy is not None else None)
    return {"red_s":round(red,1),"green_s":round(green,1),"segments":segments,
        "baseline_eta_s":round(baseline_eta,1),"baseline_green":baseline_green if baseline_phase else None,
        "baseline_buffered":baseline_buffered,"phase_overrun":phase_overrun,
        "target_speed_kmh":round(target[0],1) if target else None,"target_eta_s":round(target[1],1) if target else None,
        "baseline_wait_s":round(wait,1) if wait is not None else None,
        "estimated_stop_energy_kwh":round(stop_energy,4) if stop_energy is not None else None,
        "estimated_avoided_kwh":round(avoided,4) if avoided is not None else None,
        "candidate_count":len(candidates),"metrics":metrics}

@lru_cache(maxsize=1)
def benchmark():
    """All candidates train on identical days; test set never fits a model."""
    x,y,days=generate_data();train=days<16;test=days>=20
    estimators=[("Training mean",None),("Ridge regression",Ridge(alpha=1.0)),
                ("Random forest",train_model()[0]),("Extra trees",ExtraTreesRegressor(n_estimators=100,min_samples_leaf=5,random_state=SEED,n_jobs=1))]
    results=[]
    for name,estimator in estimators:
        if estimator is None:pred=np.tile(y[train].mean(axis=0),(int(test.sum()),1))
        else:
            if name!="Random forest":estimator.fit(x[train],y[train])
            pred=estimator.predict(x[test])
        mae=mean_absolute_error(y[test],pred,multioutput="raw_values")
        results.append({"model":name,"red_mae_s":round(float(mae[0]),2),"green_mae_s":round(float(mae[1]),2)})
    return {"results":results,"train_days":16,"test_days":4,"test_samples":int(test.sum()),"planning_model":"Random forest","note":"Identical synthetic held-out days; no model selection on test results."}

def compare_scenarios(scenarios):
    """Independent local intersection approaches; not a synchronized network."""
    results=[{"name":name,"scenario":scenario,"result":plan(**scenario)} for name,scenario in scenarios]
    usable=[v["result"] for v in results if not v["result"]["phase_overrun"] and v["result"]["target_eta_s"] is not None]
    return {"intersections":results,"summary":{"count":len(results),"feasible":len(usable),
                "nominal_red_arrivals":sum(r["baseline_green"] is False for r in usable),
                "estimated_avoided_kwh":round(sum(r["estimated_avoided_kwh"] or 0 for r in usable),4),
                "baseline_wait_s":round(sum(r["baseline_wait_s"] or 0 for r in usable),1)},
            "note":"Independent synthetic approaches; aggregates cover feasible candidates only, not a real synchronized journey."}
