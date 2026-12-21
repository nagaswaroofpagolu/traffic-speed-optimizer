export function drawRoad(canvas,last,t){
 const ctx=canvas.getContext("2d");if(!ctx)return;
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
