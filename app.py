import os
import csv
import io
from pathlib import Path
from typing import Literal
from fastapi import FastAPI
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field, model_validator
from model import plan, train_model, generate_data, benchmark, compare_scenarios

app=FastAPI(title="SignalFlow Simulation API",version="2.0")
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost"])

@app.middleware("http")
async def security_headers(request,call_next):
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["X-Frame-Options"]="DENY"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["Cache-Control"]="no-store"
    return response


class Scenario(BaseModel):
    hour: float=Field(default=8,ge=0,lt=24)
    congestion:float=Field(default=.65,ge=0,le=1)
    previous_red:float=Field(default=40,ge=10,le=100)
    previous_green:float=Field(default=45,ge=10,le=100)
    phase:Literal["red","green"]="red"
    elapsed:float=Field(default=0,ge=0,le=100)
    distance:float=Field(default=400,ge=50,le=1500)
    current_speed:float=Field(default=40,ge=10,le=80)
    speed_limit:float=Field(default=50,ge=10,le=80)
    mass:float=Field(default=1200,ge=500,le=3500)
    idle_watts:float=Field(default=600,ge=0,le=2000)
    @model_validator(mode="after")
    def speed_bound(self):
        if self.current_speed>self.speed_limit:raise ValueError("Starting speed must not exceed the simulated speed limit.")
        return self

@app.get("/api/metrics")
def metrics():return train_model()[1]

@app.post("/api/simulate")
def simulate(scenario:Scenario):return plan(**scenario.model_dump())

class Intersection(BaseModel):
    name:str=Field(min_length=1,max_length=60)
    scenario:Scenario

class Corridor(BaseModel):
    intersections:list[Intersection]=Field(min_length=2,max_length=5)
    @model_validator(mode="after")
    def unique(self):
        if len({i.name for i in self.intersections})!=len(self.intersections):raise ValueError("Intersection names must be unique")
        return self

@app.get("/api/benchmark")
def model_benchmark():return benchmark()

@app.post("/api/corridor")
def corridor(payload:Corridor):
    return compare_scenarios([(i.name,i.scenario.model_dump()) for i in payload.intersections])

@app.get("/api/dataset.csv")
def dataset():
    x,y,days=generate_data();stream=io.StringIO();writer=csv.writer(stream)
    writer.writerow(["day","sin_time","cos_time","congestion","previous_red_s","previous_green_s","red_target_s","green_target_s","split"])
    for inputs,targets,day in zip(x,y,days):
        writer.writerow([int(day),*[round(float(v),6) for v in inputs],*[round(float(v),6) for v in targets],"train" if day<16 else "calibration" if day<20 else "test"])
    return Response(stream.getvalue(),media_type="text/csv",headers={"Content-Disposition":'attachment; filename="signalflow-synthetic.csv"'})

app.mount("/",StaticFiles(directory=Path(__file__).parent/("static-react" if os.environ.get("PORTFOLIO_REACT")=="1" else "static"),html=True),name="ui")
