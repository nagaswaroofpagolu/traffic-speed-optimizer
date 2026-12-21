const el=id=>document.getElementById(id),make=(tag,txt,cls)=>{let n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
let last=null;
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
  const button=el("scenario").querySelector("button[type=submit]")||el("scenario").querySelector("button");button.disabled=true;el("message").textContent="Running model…";
  try{
    const vals=Object.fromEntries(new FormData(el("scenario")));for(const key in vals)if(key!=="phase")vals[key]=Number(vals[key]);
    const res=await fetch("/api/simulate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(vals)});
    if(!res.ok){const detail=await res.json();throw Error(Array.isArray(detail.detail)?detail.detail.map(v=>v.msg).join("; "):"Check scenario inputs.")}
    const d=await res.json(),unit=(n,u)=>n===null?"Unavailable":n+" "+u;last={scenario:vals,result:d};el("export").disabled=false;
    el("red").textContent=unit(d.red_s,"s");el("green").textContent=unit(d.green_s,"s");el("speed").textContent=unit(d.target_speed_kmh,"km/h");
    el("base").textContent=unit(d.baseline_eta_s,"s");el("eta").textContent=unit(d.target_eta_s,"s");el("energy").textContent=unit(d.estimated_avoided_kwh,"kWh");el("wait").textContent=unit(d.baseline_wait_s,"s");
    el("candidates").textContent=d.candidate_count;el("margins").textContent=d.metrics.red_margin_s+" / "+d.metrics.green_margin_s+" s";
    const timeline=el("timeline"),horizon=d.metrics.horizon_s;timeline.replaceChildren();
    for(const s of d.segments){const part=make("div",s.end-s.start>15?s.phase:"","seg "+s.phase);part.style.width=(s.end-s.start)/horizon*100+"%";part.title=s.phase+" "+s.start+"–"+s.end+" s";timeline.append(part)}
    for(const s of d.segments)if(s.buffer_start!==null){const b=make("div",undefined,"buffer");b.style.left=s.buffer_start/horizon*100+"%";b.style.width=(s.buffer_end-s.buffer_start)/horizon*100+"%";b.title="Buffered predicted green window";timeline.append(b)}
    for(const [value,cls] of [[d.baseline_eta_s,""],[d.target_eta_s,"target"]])if(value!==null&&value<=horizon){const marker=make("div",undefined,"pointer "+cls);marker.style.left=value/horizon*100+"%";timeline.append(marker)}
    el("outcome").textContent=d.phase_overrun?"Phase overrun":d.target_speed_kmh===null?"No buffered window":d.baseline_green?"Baseline arrives green":"Candidate found";
    el("explain").textContent=d.phase_overrun?"Observed elapsed time exceeds the predicted phase duration; candidate planning is withheld.":d.target_speed_kmh===null?"No candidate reaches a buffered green window inside the simulation horizon.":d.baseline_green?"Baseline reaches a nominal green interval; no avoided-stop energy is estimated.":"Candidate reaches a buffered predicted green interval. The energy value is only a simplified avoided-stop proxy.";
    el("message").textContent="Simulation complete.";showMetrics(d.metrics);
  }catch(e){el("message").textContent=e.message}finally{button.disabled=false}
}
function preset(values){for(const [k,v] of Object.entries(values))el("scenario").elements[k].value=v;run()}
el("morning").onclick=()=>preset({hour:8,congestion:.65,phase:"red",elapsed:0,distance:400,current_speed:40,speed_limit:50,previous_red:40,previous_green:45});
el("midday").onclick=()=>preset({hour:12,congestion:.2,phase:"green",elapsed:3,distance:250,current_speed:35,speed_limit:50,previous_red:32,previous_green:35});
el("overrun").onclick=()=>preset({phase:"red",elapsed:100});
el("export").onclick=()=>{if(!last)return;const a=make("a");const url=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:"application/json"}));a.href=url;a.download="signalflow-scenario.json";a.click();URL.revokeObjectURL(url)};
el("scenario").addEventListener("submit",run);run();
