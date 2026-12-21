const el=id=>document.getElementById(id),make=(tag,txt,cls)=>{let n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
let last=null,runSequence=0;
function showMetrics(m){
  el("train").textContent=m.train_samples;el("cal").textContent=m.calibration_samples;el("test").textContent=m.test_samples;
  el("redmae").textContent=m.red_mae_s+"s ("+m.baseline_red_mae_s+"s)";
  el("greenmae").textContent=m.green_mae_s+"s ("+m.baseline_green_mae_s+"s)";
  el("coverage").textContent="Test coverage within calibration margins: red "+m.test_red_coverage_pct+"%, green "+m.test_green_coverage_pct+"%. Synthetic test days only; not a real-world confidence guarantee.";
  const target=el("evalbars");target.replaceChildren();const max=Math.max(m.red_mae_s,m.green_mae_s,m.baseline_red_mae_s,m.baseline_green_mae_s,1);
  for(const [label,value,baseline] of [["Red MAE",m.red_mae_s,m.baseline_red_mae_s],["Green MAE",m.green_mae_s,m.baseline_green_mae_s]]){
    const group=make("div");group.append(make("b",label));
    for(const [name,num,cls] of [["Model",value,""],["Mean baseline",baseline," baseline"]]){const row=make("div",undefined,"chartrow"),track=make("div",undefined,"bartrack"),fill=make("div",undefined,"barfill"+cls);fill.style.width=num/max*100+"%";track.append(fill);row.append(make("span",name),track,make("strong",num+" s"));group.append(row)}
    target.append(group);
  }
}
async function run(e){
  if(e)e.preventDefault();
  const seq=++runSequence;
  const button=el("scenario").querySelector("button[type=submit]")||el("scenario").querySelector("button");button.disabled=true;el("message").textContent="Running model…";
  try{
    const vals=Object.fromEntries(new FormData(el("scenario")));for(const key in vals)if(key!=="phase")vals[key]=Number(vals[key]);
    const res=await fetch("/api/simulate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(vals)});
    if(!res.ok){const detail=await res.json();throw Error(Array.isArray(detail.detail)?detail.detail.map(v=>v.msg).join("; "):"Check scenario inputs.")}
    const d=await res.json();if(seq!==runSequence)return;const unit=(n,u)=>n===null?"Unavailable":n+" "+u;last={scenario:vals,result:d};el("export").disabled=false;
    el("red").textContent=unit(d.red_s,"s");el("green").textContent=unit(d.green_s,"s");el("speed").textContent=unit(d.target_speed_kmh,"km/h");
    el("base").textContent=unit(d.baseline_eta_s,"s");el("eta").textContent=unit(d.target_eta_s,"s");el("energy").textContent=unit(d.estimated_avoided_kwh,"kWh");el("wait").textContent=unit(d.baseline_wait_s,"s");
    el("candidates").textContent=d.candidate_count;el("margins").textContent=d.metrics.red_margin_s+" / "+d.metrics.green_margin_s+" s";
    const timeline=el("timeline"),horizon=d.metrics.horizon_s;timeline.replaceChildren();
    for(const s of d.segments){const part=make("div",s.end-s.start>15?s.phase:"","seg "+s.phase);part.style.width=(s.end-s.start)/horizon*100+"%";part.title=s.phase+" "+s.start+"–"+s.end+" s";timeline.append(part)}
    for(const s of d.segments)if(s.buffer_start!==null){const b=make("div",undefined,"buffer");b.style.left=s.buffer_start/horizon*100+"%";b.style.width=(s.buffer_end-s.buffer_start)/horizon*100+"%";b.title="Buffered predicted green window";timeline.append(b)}
    for(const [value,cls] of [[d.baseline_eta_s,""],[d.target_eta_s,"target"]])if(value!==null&&value<=horizon){const marker=make("div",undefined,"pointer "+cls);marker.style.left=value/horizon*100+"%";timeline.append(marker)}
    el("outcome").textContent=d.phase_overrun?"Phase overrun":d.target_speed_kmh===null?"No buffered window":d.baseline_green?"Baseline arrives green":"Candidate found";
    el("explain").textContent=d.phase_overrun?"Observed elapsed time exceeds the predicted phase duration; candidate planning is withheld.":d.target_speed_kmh===null?"No candidate reaches a buffered green window inside the simulation horizon.":d.baseline_green?"Baseline reaches a nominal green interval; no avoided-stop energy is estimated.":"Candidate reaches a buffered predicted green interval. The energy value is only a simplified avoided-stop proxy.";
    el("message").textContent="Simulation complete.";showMetrics(d.metrics);stopPlayback();el("clock").value=0;el("play").disabled=d.phase_overrun;el("clock").disabled=d.phase_overrun;drawRoad();
  }catch(e){if(seq===runSequence)el("message").textContent=e.message}finally{if(seq===runSequence)button.disabled=false}
}
function preset(values){for(const [k,v] of Object.entries(values))el("scenario").elements[k].value=v;run()}
el("morning").onclick=()=>preset({hour:8,congestion:.65,phase:"red",elapsed:0,distance:400,current_speed:40,speed_limit:50,previous_red:40,previous_green:45});
el("midday").onclick=()=>preset({hour:12,congestion:.2,phase:"green",elapsed:3,distance:250,current_speed:35,speed_limit:50,previous_red:32,previous_green:35});
el("overrun").onclick=()=>preset({phase:"red",elapsed:100});
el("export").onclick=()=>{if(!last)return;const a=make("a");const url=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:"application/json"}));a.href=url;a.download="signalflow-scenario.json";a.click();URL.revokeObjectURL(url)};
el("scenario").addEventListener("submit",run);
let playing=false,frame=0,previousTime=0,playbackClock=0;
const canvas=el("road"),ctx=canvas.getContext("2d");
function drawRoad(){
 const t=Number(el("clock").value);el("timeLabel").textContent=t.toFixed(1)+" s";
 const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle="#132e29";ctx.fillRect(0,0,w,h);
 ctx.fillStyle="#8ab6a4";ctx.font="13px Segoe UI";ctx.fillText("SIMULATED APPROACH",24,25);
 const r=last?.result,s=last?.scenario,phase=r?.segments.find(x=>x.start<=t&&t<x.end)?.phase;
 if(r?.phase_overrun){ctx.fillStyle="#e0f5eb";ctx.font="bold 22px Segoe UI";ctx.fillText("Phase overrun — playback withheld",30,110);ctx.font="15px Segoe UI";ctx.fillText("The observed phase exceeds the model prediction.",30,145);ctx.fillText("Select another scenario to resume playback.",30,171);return}
 const rows=[{name:"Baseline",color:"#8fb8ed",eta:r?.baseline_eta_s,wait:r?.baseline_wait_s||0,y:92},{name:"Buffered candidate",color:"#8de0b6",eta:r?.target_eta_s,wait:0,y:205}];
 for(const lane of rows){
  const y=lane.y;ctx.fillStyle="#24463e";ctx.fillRect(22,y-33,w-44,66);
  ctx.strokeStyle="#829b90";ctx.setLineDash([14,14]);ctx.beginPath();ctx.moveTo(22,y+25);ctx.lineTo(w-22,y+25);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle="#d6e8de";ctx.font="bold 15px Segoe UI";ctx.fillText(lane.name,32,y-43);
  const line=w-142;ctx.fillStyle="#e6f3ed";ctx.fillRect(line,y-30,5,60);
  ctx.fillStyle="#102820";ctx.fillRect(line+30,y-24,29,48);
  for(let j=0;j<2;j++){ctx.beginPath();ctx.arc(line+44,y-11+j*23,8,0,Math.PI*2);ctx.fillStyle=(j===0&&phase==="red")?"#ff6e72":(j===1&&phase==="green")?"#8af3b0":"#536f63";ctx.fill()}
  if(lane.eta==null){ctx.fillStyle="#adc0b7";ctx.font="14px Segoe UI";ctx.fillText("No candidate available",180,y+5);continue}
  const initial=52,stop=line-50,progress=Math.min(1,t/Math.max(lane.eta,.1));let x=initial+(stop-initial)*progress;if(t>lane.eta+lane.wait)x=Math.min(w-70,stop+(t-lane.eta-lane.wait)*9);
  ctx.fillStyle=lane.color;ctx.beginPath();ctx.roundRect(x,y-15,44,29,6);ctx.fill();ctx.fillStyle="#193630";ctx.fillRect(x+12,y-10,19,19);
  ctx.fillStyle="#0e201c";for(const px of [x+7,x+29]){ctx.fillRect(px,y-18,9,5);ctx.fillRect(px,y+13,9,5)}
  ctx.fillStyle="#d8e9df";ctx.font="12px Segoe UI";ctx.fillText((lane.eta??0).toFixed(1)+"s ETA"+(lane.wait?" · "+lane.wait.toFixed(1)+"s wait":""),32,y+45);
 }
 ctx.fillStyle="#9fb8aa";ctx.font="12px Segoe UI";ctx.fillText(s?"Initial approach: "+s.distance+" m":"Run a scenario first",w-233,25);
}
function stopPlayback(){playing=false;cancelAnimationFrame(frame);el("play").textContent="▶ Play"}
function loop(timestamp){if(!playing)return;if(!previousTime)previousTime=timestamp;const dt=Math.min((timestamp-previousTime)/1000,.2);previousTime=timestamp;playbackClock=Math.min(240,playbackClock+dt*8);const t=playbackClock;el("clock").value=t;drawRoad();if(t>=240)stopPlayback();else frame=requestAnimationFrame(loop)}
el("play").onclick=()=>{if(!last||last.result.phase_overrun)return;if(playing){stopPlayback();return}if(Number(el("clock").value)>=240)el("clock").value=0;playing=true;previousTime=0;playbackClock=Number(el("clock").value);el("play").textContent="Ⅱ Pause";frame=requestAnimationFrame(loop)};
el("reset").onclick=()=>{stopPlayback();el("clock").value=0;drawRoad()};el("clock").oninput=()=>{stopPlayback();drawRoad()};
const controls=el("intersections");let intersectionId=0,comparison=null;
function addIntersection(values={}){
 if(controls.children.length>=5)return;const id=++intersectionId,card=make("div",undefined,"mini"),head=make("div",undefined,"panelhead"),name=make("input"),remove=make("button","Remove","secondary");name.value=values.name||"Intersection "+id;name.maxLength=60;name.setAttribute("aria-label","Intersection name");head.append(name,remove);card.append(head);const fields=make("div",undefined,"fields");
 const specifications=[["distance","Distance (m)",values.distance||400,50,1500,1],["congestion","Congestion",values.congestion??.65,0,1,.01],["previous_red","Previous red (s)",values.previous_red||40,10,100,1],["previous_green","Previous green (s)",values.previous_green||45,10,100,1],["elapsed","Elapsed (s)",values.elapsed??0,0,100,1]];
 for(const [key,label,value,min,max,step] of specifications){const l=make("label",label),i=make("input");i.name=key;i.type="number";i.min=min;i.max=max;i.step=step;i.value=value;i.required=true;l.append(i);fields.append(l)}
 const phase=make("label","Phase"),select=make("select");select.name="phase";for(const v of ["red","green"]){const o=make("option",v);o.value=v;select.append(o)}select.value=values.phase||"red";phase.append(select);fields.append(phase);card.append(fields,make("div","Run comparison to evaluate.","miniresult"));remove.onclick=()=>{if(controls.children.length>2){card.remove();resetComparison()}else el("corridorSummary").textContent="At least two intersections are required."};card.oninput=resetComparison;controls.append(card);resetComparison()
}
function resetComparison(){comparison=null;el("exportCorridor").disabled=true;el("corridorSummary").textContent="Run comparison to refresh results.";for(const c of controls.children)c.querySelector(".miniresult").textContent="Awaiting comparison."}
addIntersection({name:"Junction A",distance:400,congestion:.65});addIntersection({name:"Junction B",distance:320,congestion:.4,phase:"green",elapsed:4});addIntersection({name:"Junction C",distance:550,congestion:.8,previous_red:48});
el("addIntersection").onclick=()=>{if(controls.children.length<5)addIntersection();else el("corridorSummary").textContent="Maximum five intersections."};
el("runCorridor").onclick=async()=>{
 const btn=el("runCorridor");btn.disabled=true;el("addIntersection").disabled=true;
 try{
 const scenario=Object.fromEntries(new FormData(el("scenario")));for(const k in scenario)if(k!=="phase")scenario[k]=Number(scenario[k]);
 const list=[...controls.children].map(card=>{const name=card.querySelector("input").value.trim();const local={...scenario};for(const e of card.querySelectorAll("[name]")){if(!e.reportValidity())throw Error("Correct intersection inputs.");local[e.name]=e.name==="phase"?e.value:Number(e.value)}return {name,scenario:local}});
 el("corridorSummary").textContent="Evaluating independent approaches…";for(const e of controls.querySelectorAll("input,select,button"))e.disabled=true;
 const r=await fetch("/api/corridor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({intersections:list})});if(!r.ok)throw Error("Invalid scenario or duplicate intersection name.");comparison=await r.json();
 comparison.intersections.forEach((x,i)=>{const d=x.result;controls.children[i].querySelector(".miniresult").textContent=d.target_speed_kmh==null?"No candidate · planning withheld":d.target_speed_kmh+" km/h · "+d.target_eta_s+" s candidate ETA · "+d.estimated_avoided_kwh+" kWh proxy"});const s=comparison.summary;el("corridorSummary").textContent=s.feasible+"/"+s.count+" feasible • "+s.nominal_red_arrivals+" nominal red arrivals among feasible approaches • "+s.estimated_avoided_kwh+" kWh summed proxy. "+comparison.note;el("exportCorridor").disabled=false;
 }catch(e){el("corridorSummary").textContent=e.message}finally{btn.disabled=false;el("addIntersection").disabled=false;for(const e of controls.querySelectorAll("input,select,button"))e.disabled=false}
};
el("exportCorridor").onclick=()=>{if(!comparison)return;const a=make("a"),u=URL.createObjectURL(new Blob([JSON.stringify(comparison,null,2)],{type:"application/json"}));a.href=u;a.download="signalflow-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
el("benchmark").onclick=async()=>{const root=el("benchmarkResults"),b=el("benchmark");b.disabled=true;root.textContent="Training comparison models…";try{const r=await fetch("/api/benchmark");if(!r.ok)throw Error("Benchmark unavailable.");const d=await r.json();root.replaceChildren();const max=Math.max(...d.results.flatMap(x=>[x.red_mae_s,x.green_mae_s]));for(const item of d.results){const card=make("div",undefined,"benchcard");card.append(make("h3",item.model));for(const [label,value] of [["Red MAE",item.red_mae_s],["Green MAE",item.green_mae_s]]){const row=make("div",undefined,"chartrow"),track=make("div",undefined,"bartrack"),fill=make("div",undefined,"barfill");fill.style.width=value/max*100+"%";track.append(fill);row.append(make("span",label),track,make("strong",value+" s"));card.append(row)}root.append(card)}}catch(e){root.textContent=e.message}finally{b.disabled=false}};
drawRoad();run();
