import {smoke,assert} from './harness.mjs';
process.env.PORTFOLIO_REACT='1';
await smoke({command:'python',args:['-m','uvicorn','app:app','--host','127.0.0.1','--port','8002'],base:'http://127.0.0.1:8002',ready:'/api/metrics',run:async page=>{
 await page.getByText('Simulation complete.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Play',exact:false}).click();
 await page.waitForFunction(()=>Number(document.querySelector('input[aria-label="Simulation clock"]').value)>1);
 await page.getByRole('button',{name:'Phase overrun',exact:true}).click();
 await page.getByText('Phase overrun',{exact:true}).last().waitFor();
 await page.getByText('Observed elapsed exceeds predicted phase; planning withheld.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Play',exact:false}).isDisabled(),true);
 await page.getByRole('button',{name:'Morning rush'}).click();
 await page.getByText('Simulation complete.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Compare approaches'}).click();
 await page.getByText(/3\/3 feasible/).waitFor();
 await page.getByRole('button',{name:'Compare models'}).click();
 await page.getByRole('heading',{name:'Extra trees',exact:false}).waitFor();
}});
