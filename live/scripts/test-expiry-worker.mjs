import assert from 'node:assert/strict';
import {runExpiryBatch,runWorker} from './expiry-worker.mjs';
const counts=[1000,1000,4];
assert.equal(await runExpiryBatch({query:async()=>({rows:[{expired:counts.shift()}]})}),2004);
await assert.rejects(()=>runExpiryBatch({query:async()=>({rows:[{expired:-1}]})}));
const controller=new AbortController();let runs=0,errors=0;
await runWorker({query:async()=>{runs++;if(runs===1)throw Error('temporary');controller.abort();return {rows:[{expired:0}]}}},{intervalMs:1,signal:controller.signal,log:{info(){},error(){errors++}}});
assert.equal(runs,2);assert.equal(errors,1);
console.log('Expiry worker batch, retry and shutdown checks passed.');
