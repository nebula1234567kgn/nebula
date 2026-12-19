'use client';
import {useEffect,useState} from 'react';
import {useParams} from 'next/navigation';
export default function ResultDetail(){
 const {id}=useParams(),[result,setResult]=useState(null),[error,setError]=useState('');
 useEffect(()=>{const controller=new AbortController();fetch('/api/results/'+encodeURIComponent(id),{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setResult(d.result)}).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>controller.abort()},[id]);
 return <main className="result-print-page"><header><a className="brand" href="/"><img className="brand-logo" src="https://keralakinglottery.online/assets/uploads/1768986864_kerala%20lottery.png" alt=""/><span>KERALA LOTTERY<small>PREMIUM LOTTERY</small></span></a><a href="/results">← Back to results</a></header><section className="printable-result"><p className="page-kicker">PUBLISHED RESULT</p><h1>{result?.title||'Result details'}</h1>{error&&<p role="alert">{error}</p>}{!result&&!error&&<p>Loading result…</p>}{result&&<><dl><div><dt>DRAW DATE</dt><dd>{String(result.draw_date).slice(0,10)}</dd></div><div><dt>WINNING NUMBER</dt><dd>{result.winning_number}</dd></div></dl><p>{result.details||'No additional details supplied.'}</p><p className="result-disclaimer">Official results published in the Kerala Government Gazette remain the conclusive authority.</p><button type="button" className="button button-dark result-print-button" onClick={()=>window.print()}>PRINT / SAVE AS PDF →</button></>}</section></main>;
}
