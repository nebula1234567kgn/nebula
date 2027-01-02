'use client';
import {useEffect,useMemo,useState} from 'react';
import {createAuthClient} from '@neon/auth/next';
import {downloadTicketPng,downloadTicketPdf,downloadCertificatePng,downloadCertificatePdf} from '../lib/download-ticket';
const auth=createAuthClient();
function useResults(){const [rows,setRows]=useState(null),[error,setError]=useState(''),[preview,setPreview]=useState(false);useEffect(()=>{const controller=new AbortController();fetch('/api/results',{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setRows(d.results);setPreview(!!d.preview)}).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>controller.abort()},[]);return {rows,error,preview}}
export function MobileResultChecker(){
 const [phone,setPhone]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState(''),[data,setData]=useState(null),[nowMs,setNowMs]=useState(null);
 useEffect(()=>{setNowMs(Date.now());const timer=setInterval(()=>setNowMs(Date.now()),1000);return()=>clearInterval(timer)},[]);
 const istTimeStr=nowMs!==null?new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true,timeZone:'Asia/Kolkata'}).format(new Date(nowMs))+' IST':'';
 const next2pm=nowMs!==null?nextDaily2pmIst(nowMs):null;
 const secLeft=next2pm&&nowMs!==null?Math.max(0,Math.floor((next2pm.getTime()-nowMs)/1000)):null;
 const timerParts=secLeft===null?null:[Math.floor(secLeft/3600),Math.floor((secLeft%3600)/60),secLeft%60];
 async function check(e){
  e.preventDefault();
  setLoading(true);setError('');setData(null);
  try{
   const r=await fetch('/api/check-result?phone='+encodeURIComponent(phone.trim()),{cache:'no-store'});
   const d=await r.json();
   if(!r.ok)throw Error(d.error||'Unable to check results.');
   setData(d);
  }catch(err){setError(err.message)}finally{setLoading(false)}
 }
 return <div className="quick-track">
  <h3>Check Ticket &amp; Result by Mobile Number</h3>
  <p>Enter the 10-digit mobile number used during booking — no login required. Daily results are announced at <strong>2:00 PM IST</strong>.</p>
  <form onSubmit={check}>
   <label htmlFor="track-phone">Mobile number</label>
   <div>
    <input id="track-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Enter 10-digit Mobile Number (e.g. 9845000000)" required/>
    <button className="button button-dark" disabled={loading}>{loading?'CHECKING…':'CHECK RESULT →'}</button>
   </div>
   <small>Results appear only after 2:00 PM IST on draw day and only for your booked mobile number.</small>
  </form>
  {error&&<p className="inline-error" role="alert" style={{marginTop:'12px'}}>{error}</p>}
  {data&&data.tickets.length===0&&<p style={{marginTop:'14px',fontWeight:600}}>No ticket bookings found for {data.phone}.</p>}
  {data&&data.tickets.length>0&&<div className="result-check-list">
   <div className="result-time-banner" role="status">
    <div>
     <small>CURRENT TIME (IST)</small>
     <strong>{istTimeStr||'Loading…'}</strong>
    </div>
    <div>
     <small>{data.results_released_today?'RESULT STATUS':'NEXT 2:00 PM IST ANNOUNCEMENT'}</small>
     {data.results_released_today?<strong>● Results Open Now (2:00 PM IST passed)</strong>:timerParts?<strong>{String(timerParts[0]).padStart(2,'0')}h : {String(timerParts[1]).padStart(2,'0')}m : {String(timerParts[2]).padStart(2,'0')}s left</strong>:<strong>Opens at 2:00 PM IST</strong>}
    </div>
   </div>
   {data.tickets.map((t,i)=>t.won?<article key={`${t.ticket_code}-${i}`} className="winner-congrats-banner" role="region" aria-label="Winning Ticket Congratulations">
    <div className="winner-congrats-confetti" aria-hidden="true"/>
    <div className="winner-congrats-top">
     <span className="winner-congrats-badge">★ CONGRATS · WINNER</span>
     <span className="winner-congrats-draw">{t.result.title}</span>
    </div>
    <div className="winner-congrats-hero">
     <div className="winner-trophy" aria-hidden="true">🏆</div>
     <div>
      <p className="winner-congrats-kicker">OFFICIAL RESULT DECLARED</p>
      <h4 className="winner-congrats-title">Congratulations, {t.result.winner_name||t.holder_name||'Winner'}!</h4>
      <p className="winner-congrats-prize">{t.result.prize_label?`${t.result.prize_label}`:'Winning Ticket Confirmed'}</p>
     </div>
    </div>
    <dl className="winner-congrats-grid">
     <div><dt>FULL NAME</dt><dd>{t.result.winner_name||t.holder_name||'—'}</dd></div>
     <div><dt>MOBILE NUMBER</dt><dd>{data.phone}</dd></div>
     <div><dt>TICKET NUMBER</dt><dd className="winner-ticket-code">{t.ticket_code}</dd></div>
    </dl>
    <div className="winner-congrats-foot">
     <span>{t.collection_name} · Draw date: {String(t.result.draw_date).slice(0,10)}</span>
     <div style={{display:'flex',flexWrap:'wrap',gap:'8px'}}>
      <button type="button" className="winner-congrats-link" onClick={()=>downloadCertificatePdf({winnerName:t.result.winner_name||t.holder_name||'Winner',mobile:data.phone,ticketCode:t.ticket_code,winningAmount:t.result.prize_label||'Prize Confirmed',drawDate:t.result.draw_date,collectionName:t.result.title||t.collection_name||'Kerala Lottery',bookingId:t.booking_id||''})}>↓ Certificate (PDF)</button>
      <button type="button" className="winner-congrats-link" onClick={()=>downloadCertificatePng({winnerName:t.result.winner_name||t.holder_name||'Winner',mobile:data.phone,ticketCode:t.ticket_code,winningAmount:t.result.prize_label||'Prize Confirmed',drawDate:t.result.draw_date,collectionName:t.result.title||t.collection_name||'Kerala Lottery',bookingId:t.booking_id||''})}>↓ Certificate (PNG)</button>
      <a href={'/verify-ticket?code='+encodeURIComponent(t.ticket_code)+(t.booking_id?'&ref='+encodeURIComponent(t.booking_id):'')} className="winner-congrats-link">Verify QR →</a>
     </div>
    </div>
    <p style={{margin:'12px 0 0',fontSize:'11.5px',lineHeight:1.45,color:'rgba(255,248,225,.9)',borderTop:'1px dashed rgba(242,202,82,.45)',paddingTop:'8px'}}>
     <strong>Tax &amp; Claim Notice:</strong> Under Section 194B of the Income Tax Act, 1961, applicable TDS on eligible prizes exceeding ₹10,000 is deducted at source prior to disbursement. No upfront payment or GST is required from the winner.
    </p>
   </article>:<article key={`${t.ticket_code}-${i}`} className="result-ticket-card">
    <div className="result-ticket-card-head">
     <div>
      <small>{t.collection_name}</small>
      <strong>{t.ticket_code}</strong>
     </div>
     <span className={'result-status-pill '+(t.disabled||t.payment_status==='disabled'?'is-expired':t.result_expired?'is-expired':t.payment_status==='paid'?'is-paid':t.payment_submitted?'is-submitted':'is-pending')}>
      {t.disabled||t.payment_status==='disabled'?'DISABLED':t.result_expired?'EXPIRED':t.payment_status==='paid'?(t.pending_announcement?'PAID · RESULT AT 2 PM IST':'PAYMENT VERIFIED'):t.payment_submitted?'PAYMENT SUBMITTED':t.payment_status.toUpperCase()}
     </span>
    </div>
    <dl className="result-ticket-meta">
     <div><dt>FULL NAME</dt><dd>{t.holder_name||'—'}</dd></div>
     <div><dt>MOBILE</dt><dd>{data.phone}</dd></div>
     <div><dt>AMOUNT</dt><dd>₹{(Number(t.amount_paise||0)/100).toFixed(2)}</dd></div>
     <div><dt>BOOKED</dt><dd>{new Date(t.booked_at).toLocaleDateString('en-IN')}</dd></div>
    </dl>
    <p className="result-ticket-note">
     {t.disabled||t.payment_status==='disabled'?`Ticket disabled by admin${t.disabled_reason?`: ${t.disabled_reason}`:'.'}`:t.result_expired?'Expired — results older than 7 days are automatically removed.':t.pending_announcement?'Result will be announced at 2:00 PM IST. Please check back after 2:00 PM IST.':t.payment_status==='paid'?'Ticket verified & active. No winning match announced for this ticket.':t.payment_status==='pending'?(t.payment_submitted?'Payment submitted · awaiting staff verification. Result will be checked at 2:00 PM IST once confirmed.':'Pending payment · upload payment screenshot to activate your ticket.'):t.payment_status==='expired'?'Reservation expired.':'Booking cancelled.'}
    </p>
    <div style={{display:'flex',flexWrap:'wrap',gap:'10px',marginTop:'10px'}}>
     <button type="button" className="dash-plain" style={{margin:0,cursor:'pointer'}} onClick={()=>downloadTicketPdf({codes:[t.ticket_code],collectionName:t.collection_name||'Kerala Lottery',name:t.holder_name||'',mobile:data.phone,amount:(Number(t.amount_paise||0)/100).toFixed(2),status:t.result_expired?'EXPIRED':t.payment_status==='paid'?'PAYMENT VERIFIED':t.payment_submitted?'PAYMENT SUBMITTED':t.payment_status.toUpperCase(),bookingId:t.booking_id||'',dateText:t.booked_at})}>↓ Download Ticket (PDF)</button>
     <button type="button" className="dash-plain" style={{margin:0,cursor:'pointer'}} onClick={()=>downloadTicketPng({codes:[t.ticket_code],collectionName:t.collection_name||'Kerala Lottery',name:t.holder_name||'',mobile:data.phone,amount:(Number(t.amount_paise||0)/100).toFixed(2),status:t.result_expired?'EXPIRED':t.payment_status==='paid'?'PAYMENT VERIFIED':t.payment_submitted?'PAYMENT SUBMITTED':t.payment_status.toUpperCase(),bookingId:t.booking_id||'',dateText:t.booked_at})}>↓ Download Ticket (PNG)</button>
    </div>
   </article>)}
  </div>}
 </div>;
}
function ResultCard({row}){return <article className="result-card"><div className="result-card-banner"><span>✦</span><small>{row.prize_label?`${row.prize_label} · DRAW RESULT`:'DRAW RESULT'}</small></div><div className="result-card-body"><small>{String(row.draw_date).slice(0,10)}</small><h3>{row.title}</h3>{row.winner_name&&<p style={{fontWeight:700,color:'#15543c',margin:'4px 0'}}>Winner: {row.winner_name}</p>}<p>{row.details||'Published result'}</p><strong>{row.winning_number}</strong><a href={'/result/'+encodeURIComponent(row.id)} className="result-card-link">VIEW / PRINT RESULT →</a></div></article>}
export function Results(){const {rows,error}=useResults(),[q,setQ]=useState(''),[page,setPage]=useState(0);const filtered=rows?.filter(r=>`${r.title} ${r.winning_number} ${r.winner_name||''}`.toLowerCase().includes(q.toLowerCase()))||[];const pages=Math.max(1,Math.ceil(filtered.length/10));return <><div className="results-shortcut" style={{display:'block'}}><MobileResultChecker/></div><section className="results-gallery"><span className="page-kicker">✦ RECENTLY DECLARED</span><h2>Results <em>Gallery</em></h2><p>Browse daily winners and official draw results published on the platform.</p><label className="result-search"><span>⌕</span><input value={q} onChange={e=>{setQ(e.target.value);setPage(0)}} placeholder="Search draw, winner name or ticket number" aria-label="Search results"/></label>{error&&<p className="inline-error" role="alert">{error}</p>}{!rows&&!error&&<p>Loading results…</p>}{rows&&filtered.length===0&&<p>No matching results have been published.</p>}<div className="results-cards">{filtered.slice(page*10,page*10+10).map(row=><ResultCard row={row} key={row.id}/>)}</div>{filtered.length>10&&<div className="result-pagination"><button disabled={page===0} onClick={()=>setPage(page-1)}>← PREV</button><span>{page+1} / {pages}</span><button disabled={page>=pages-1} onClick={()=>setPage(page+1)}>NEXT →</button></div>}</section></>}
function nextDaily2pmIst(nowMs){
 const offsetMs=330*60*1000;
 const ist=new Date(nowMs+offsetMs);
 let target=Date.UTC(ist.getUTCFullYear(),ist.getUTCMonth(),ist.getUTCDate(),8,30,0);
 if(nowMs>=target)target+=86400*1000;
 return new Date(target);
}
export function HomeJackpots({collection, collections = []}) {
 const [now,setNow]=useState(null);
 useEffect(()=>{setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 const featured=collections.find(c=>/daily/i.test(c.name))||collection||collections[0]||null;
 const explicitDate=featured?.starts_at?new Date(featured.starts_at):null;
 const hasExplicit=explicitDate&&Number.isFinite(explicitDate.getTime());
 const date=hasExplicit?explicitDate:(now!==null?nextDaily2pmIst(now):null);
 const valid=date&&Number.isFinite(date.getTime());
 const remaining=valid&&now!==null?Math.max(0,Math.floor((date.getTime()-now)/1000)):null;
 const parts=remaining===null?null:[Math.floor(remaining/86400),Math.floor(remaining%86400/3600),Math.floor(remaining%3600/60),remaining%60];
 const findCol=(re)=>collections.find(c=>re.test(c.name))||null;
 const dailyCol=findCol(/daily/i);
 const weeklyCol=findCol(/weekly/i);
 const festivalCol=findCol(/festival/i);
 const tierCards=[
  {
   tier:'daily',
   badge:'DAILY DRAW',
   eyebrow:'STANDARD COLLECTION',
   title:dailyCol?.name||'Daily Bumper',
   subtitle:'Fresh lucky numbers every day with fast 2:00 PM IST results.',
   timeLabel:'Daily · 02:00 PM IST',
   dateLabel:valid?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(date):'Every Day',
   price:dailyCol?`₹${(Number(dailyCol.price_paise||5000)/100).toFixed(0)}`:'₹50',
   prizeNote:'Top Prize · ₹1 Crore',
   cta:'Book Daily Bumper',
   href:dailyCol?`/booking?collection=${encodeURIComponent(dailyCol.id)}`:'/booking',
   perks:['Instant digital ticket PDF/PNG','Mobile-number result check','Official daily 2:00 PM IST draw'],
  },
  {
   tier:'weekly',
   badge:'★ BEST VALUE',
   eyebrow:'MOST POPULAR',
   title:weeklyCol?.name||'Weekly Bumper',
   subtitle:'Enhanced weekly bumper draw favored by repeat winners.',
   timeLabel:'Weekly · 02:00 PM IST',
   dateLabel:'Every Week Bumper',
   price:weeklyCol?`₹${(Number(weeklyCol.price_paise||20000)/100).toFixed(0)}`:'₹200',
   prizeNote:'Top Prize · ₹1 Crore',
   cta:'Book Weekly Bumper',
   href:weeklyCol?`/booking?collection=${encodeURIComponent(weeklyCol.id)}`:'/booking',
   perks:['Priority weekly bumper pool','Higher tier bonus prizes','Auto-verified UPI checkout'],
  },
  {
   tier:'vvip',
   badge:'♛ VVIP · VVIP',
   eyebrow:'VVIP EXCLUSIVE COLLECTION',
   title:`${festivalCol?.name||'Festival Bumper'} VVIP`,
   subtitle:'Our flagship grand-festival collector edition with elite presentation.',
   timeLabel:'Special · 02:00 PM IST',
   dateLabel:'Grand Festival Edition',
   price:festivalCol?`₹${(Number(festivalCol.price_paise||50000)/100).toFixed(0)}`:'₹500',
   prizeNote:'Grand Prize · ₹1 Crore+',
   cta:'Book Festival VVIP',
   href:festivalCol?`/booking?collection=${encodeURIComponent(festivalCol.id)}`:'/booking',
   perks:['Luxury gold VVIP ticket & certificate','VIP priority support & tracking','Collector-series bumper allocation'],
  },
 ];
 return <section className="reference-overview home-jackpots" id="events"><span className="page-kicker">✦ DAILY 2:00 PM RESULTS</span><h2>Live <em>Jackpots</em></h2><p>Daily results announced at 2:00 PM IST. Select your lucky numbers before draw time.</p><div className="jackpot-card"><div className="jackpot-art"><span>✦ KERALA LOTTERY</span><strong>YOUR NUMBER.<br/><em>YOUR MOMENT.</em></strong><small>PREMIUM LOTTERY · 18+</small></div><div className="jackpot-info"><div className="jackpot-heading"><div><span className="jackpot-tag">FEATURED COLLECTION</span><h3>{featured?.name||'Daily Bumper'}</h3></div><span className="jackpot-ticket-icon">▰</span></div><div className="jackpot-meta-strip"><div><small>◷ DRAW DATE</small><strong>{valid?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(date):'Daily draw'}</strong></div><div><small>◷ RESULTS TIME</small><strong>{valid?new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(date)+' IST':'02:00 PM IST'}</strong></div></div><div className="daily-timer-panel"><div className="daily-timer-head"><span className="live-dot" aria-hidden="true"/><b>NEXT DAILY DRAW COUNTDOWN</b><small>2:00 PM IST</small></div>{parts&&remaining>0?<div className="jackpot-countdown daily-timer-grid" aria-label="Countdown to daily 2 PM results">{parts.map((value,index)=><div className="daily-timer-box" key={index}><strong>{String(value).padStart(2,'0')}</strong><span>{['DAYS','HRS','MIN','SEC'][index]}</span></div>)}</div>:<div className="daily-timer-live">{remaining===0?'Results announcement live now!':'Loading live countdown…'}</div>}</div><div className="jackpot-bottom"><div><small>STARTING FROM</small><strong>{featured?`₹${(featured.price_paise/100).toFixed(0)}`:'₹50'}</strong></div><a className="jackpot-book" href={featured?`/booking?collection=${encodeURIComponent(featured.id)}`:'/booking'}>BOOK TICKETS <span>→</span></a></div></div></div><div className="collection-tiers-wrap" aria-label="Featured ticket collections">{tierCards.map(card=><article key={card.tier} className={`tier-card tier-${card.tier}`}><div className="tier-top"><span className="tier-eyebrow">{card.eyebrow}</span><span className="tier-badge">{card.badge}</span></div><h3 className="tier-title">{card.title}</h3><p className="tier-subtitle">{card.subtitle}</p><p className="tier-prize-pill">{card.prizeNote}</p><div className="tier-meta-grid"><div><small>◷ RESULT TIME</small><strong>{card.timeLabel}</strong><span>{card.dateLabel}</span></div><div className="tier-price-box"><small>TICKET PRICE</small><strong>{card.price}</strong><span>per ticket</span></div></div><ul className="tier-perks">{card.perks.map(p=><li key={p}>{p}</li>)}</ul><a className="tier-cta" href={card.href}>{card.cta} <span>→</span></a></article>)}</div></section>
}
export function QuickAccess(){
 const [tab,setTab]=useState('track');
 const tabs=[['book','▰','Book Tickets','टिकट बुक करें'],['track','⌕','Check Result','परिणाम जांचें'],['support','✉','Help & Support','सहायता']];
 return <section className="reference-portal" id="about"><span className="page-kicker">✦ QUICK ACCESS PORTAL</span><h2>Everything in <em>One Place</em></h2><p>Check ticket results by mobile number, explore published results and get help when you need it.</p><div className="quick-tabs" role="tablist" aria-label="Quick access">{tabs.map(([id,icon,title,hindi])=><button key={id} type="button" role="tab" aria-selected={tab===id} onClick={()=>setTab(id)}><span>{icon}</span><b>{title}<small>{hindi}</small></b></button>)}</div><div className="quick-panel" role="tabpanel">{tab==='track'?<MobileResultChecker/>:<><div><h3>{tab==='book'?'Book Tickets':'Help & Support'}</h3><p>{tab==='book'?'Browse active draws and reserve your lucky ticket numbers.':'Get help with your booking or payment.'}</p></div><a className="button button-dark" href={tab==='book'?'/booking':'/contact'}>{tab==='book'?'BOOK TICKETS':'CONTACT SUPPORT'} →</a></>}</div></section>
}
export function HomeResults(){const {rows,error}=useResults(),[page,setPage]=useState(0);const archive=(rows||[]).slice(3);const pages=Math.max(1,Math.ceil(archive.length/7));return <section className="home-results section-wrap"><div className="home-results-heading"><div><span className="page-kicker">✦ RECENTLY DECLARED</span><h2>Latest <em>Results</em></h2><p>Today&apos;s daily winners and official draw results published on the platform.</p></div><a href="/results" className="home-results-link">VIEW ALL RESULTS →</a></div>{error?<p className="home-results-empty">Results are currently unavailable.</p>:!rows?<p className="home-results-empty">Loading results…</p>:rows.length===0?<p className="home-results-empty">No results have been published yet.</p>:<><div className="results-cards">{rows.slice(0,3).map(row=><ResultCard row={row} key={row.id}/>)}</div>{archive.length>0&&<div className="archive-panel"><h3>◷ Today&apos;s Winner List</h3><div className="archive-scroll"><table><thead><tr><th>NO.</th><th>WINNER &amp; DRAW</th><th>TICKET</th><th>RESULT</th></tr></thead><tbody>{archive.slice(page*7,page*7+7).map((row,i)=><tr key={row.id}><td>{String(page*7+i+1).padStart(2,'0')}</td><td>{row.winner_name?`${row.winner_name} · `:''}{row.title}</td><td><strong>{row.winning_number}</strong></td><td><a href={'/result/'+encodeURIComponent(row.id)}>VIEW →</a></td></tr>)}</tbody></table></div><div className="archive-footer"><span>Showing {page*7+1}–{Math.min(page*7+7,archive.length)} of {archive.length} more winners</span><div><button disabled={page===0} onClick={()=>setPage(page-1)}>← PREV</button><button disabled={page>=pages-1} onClick={()=>setPage(page+1)}>NEXT →</button></div></div></div>}</>}</section>}
export function Analytics(){const {rows,error}=useResults(),[collections,setCollections]=useState([]),[event,setEvent]=useState(''),[choice,setChoice]=useState(''),[votes,setVotes]=useState([]),[notice,setNotice]=useState(''),[saving,setSaving]=useState(false);useEffect(()=>{fetch('/api/collections').then(r=>r.json()).then(d=>{const list=d.collections||[];setCollections(list);setEvent(list[0]?.id||'')}).catch(()=>setNotice('Collections are unavailable.'))},[]);useEffect(()=>{if(!event)return;const c=new AbortController();fetch('/api/predictions?event='+encodeURIComponent(event),{signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setVotes(d.counts)}).catch(e=>{if(e.name!=='AbortError')setNotice(e.message)});return()=>c.abort()},[event]);const stats=useMemo(()=>{const digit=Array(10).fill(0),heat=Array(100).fill(0);for(const row of (rows||[]).slice(0,100)){const raw=String(row.winning_number);for(const d of raw.replace(/\D/g,''))digit[Number(d)]++;const match=raw.match(/(\d{2})$/);if(match)heat[Number(match[1])]++}return {digit,heat}},[rows]);const max=Math.max(1,...stats.digit),heatMax=Math.max(1,...stats.heat),total=votes.reduce((n,v)=>n+v.votes,0);async function save(e){e.preventDefault();setSaving(true);setNotice('');try{const r=await fetch('/api/predictions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId:event,choice})});const d=await r.json();if(!r.ok)throw Error(d.error);const next=await fetch('/api/predictions?event='+encodeURIComponent(event));const summary=await next.json();if(!next.ok)throw Error(summary.error);setVotes(summary.counts);setNotice('Your choice was saved.')}catch(e){setNotice(e.message)}finally{setSaving(false)}}return <div className="analysis-grid"><div><section className="page-card frequency-card"><div className="analysis-card-head"><h2>▥ &nbsp; Number frequency</h2><span>{rows?`${Math.min(rows.length,100)} published results`:'Loading'}</span></div><p>Digit counts from the most recent published results.</p>{error?<p className="inline-error" role="alert">{error}</p>:rows?.length===0?<div className="analysis-empty">No published results are available yet.</div>:rows&&<div className="frequency-chart" aria-label="Digit frequency chart">{stats.digit.map((count,i)=><div className="frequency-col" key={i}><span>{count}</span><div style={{height:`${Math.max(3,count/max*180)}px`}}/><b>{i}</b></div>)}</div>}<p className="analysis-note">Past results do not predict future outcomes.</p></section><section className="page-card heat-panel"><div className="analysis-card-head"><h2>▦ &nbsp; Winning heatmap</h2><span>Last two digits</span></div><div className="heat-grid">{stats.heat.map((count,i)=><div key={i} title={`${String(i).padStart(2,'0')}: ${count}`} style={{backgroundColor:count?`rgba(12,148,99,${0.15+0.75*count/heatMax})`:undefined,color:count/heatMax>0.55?'white':undefined}}>{String(i).padStart(2,'0')}</div>)}</div><p>Counts are derived from the last two digits of published winning numbers.</p></section></div><aside><section className="page-card analysis-side"><div className="analysis-icon">✦</div><h2>Community choices</h2><p>Choose a two-digit number for the upcoming draw.</p><form onSubmit={save}><label className="sr-only" htmlFor="prediction-collection">Collection</label><select id="prediction-collection" value={event} onChange={e=>{setEvent(e.target.value);setVotes([]);setNotice('')}}>{collections.length===0&&<option value="">No collections</option>}{collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><label className="sr-only" htmlFor="prediction-choice">Two-digit number</label><input id="prediction-choice" value={choice} onChange={e=>setChoice(e.target.value)} pattern="[0-9]{2}" maxLength={2} inputMode="numeric" placeholder="00–99" required/><button className="button button-dark" disabled={!event||saving}>SAVE CHOICE →</button></form>{notice&&<p role="status">{notice}</p>}<a href="/status" className="analysis-link">Sign in to participate</a></section><section className="page-card top-choices"><h2>Top choices</h2>{total===0?<p>No choices submitted yet.</p>:votes.slice(0,5).map(v=><div key={v.choice}><span>#{v.choice}</span><b>{Math.round(v.votes/total*100)}%</b></div>)}<small>Percentages reflect submitted choices, not winning chances.</small></section><section className="page-card top-choices"><h2>Odd vs even</h2><p>Published result endings</p><div><span>Even</span><b>{stats.heat.reduce((n,v,i)=>n+(i%2===0?v:0),0)}</b></div><div><span>Odd</span><b>{stats.heat.reduce((n,v,i)=>n+(i%2===1?v:0),0)}</b></div></section></aside></div>}
export function Contact({phone,email,address,whatsapp,hours}){const [message,setMessage]=useState(''),[name,setName]=useState(''),[contactPhone,setPhone]=useState(''),[user,setUser]=useState(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);useEffect(()=>{auth.getSession().then(r=>{if(r.data?.user){setUser(r.data.user);setName(r.data.user.name||'')}}).catch(()=>{})},[]);async function send(e){e.preventDefault();setBusy(true);setNotice('');try{const r=await fetch('/api/support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,phone:contactPhone,message})});const d=await r.json();if(!r.ok)throw Error(d.error);setMessage('');setNotice('Your message was submitted.')}catch(e){setNotice(e.message)}finally{setBusy(false)}}const wa=/^\d{8,15}$/.test(whatsapp)?'https://wa.me/'+whatsapp:'';return <><div className="contact-cards">{[['☎','CALL US',phone,/^\+?[0-9 ()-]{7,20}$/.test(phone)?'tel:'+phone.replace(/[ ()-]/g,''):''],['✉','EMAIL US',email,/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?'mailto:'+email:''],['◉','WHATSAPP',wa?'Chat with support':'',wa],['⌖','VISIT US',address,'']].map(([icon,title,value,href])=><div className="contact-card" key={title}><span>{icon}</span><b>{title}</b><small>{href?<a href={href} rel={title==='WHATSAPP'?'noopener noreferrer':undefined}>{value}</a>:value||'Contact details pending'}</small></div>)}</div><div className="contact-layout"><article className="page-card"><span className="page-kicker">WE’RE HERE TO HELP</span><h2>Send us a message</h2><p>Sign in to submit a question to our support team.</p><form className="support-form" onSubmit={send}><label htmlFor="support-name">Full name *</label><input id="support-name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={100}/><label htmlFor="support-phone">Phone number</label><input id="support-phone" value={contactPhone} onChange={e=>setPhone(e.target.value)} type="tel" minLength={8} maxLength={18} inputMode="tel"/><label htmlFor="support-email">Account email *</label><input id="support-email" value={user?.email||''} readOnly placeholder="Sign in to use your account email"/><label htmlFor="message">Your message *</label><textarea id="message" value={message} onChange={e=>setMessage(e.target.value)} required minLength={10} maxLength={2000} rows={6} placeholder="How can we help?"/><button className="button button-dark" disabled={busy||!user}>{busy?'SENDING…':'SEND MESSAGE →'}</button></form>{notice&&<p role="status">{notice}</p>}{!user&&<p><a href="/status">Sign in to send a message →</a></p>}</article><aside className="page-card contact-aside"><span className="analysis-icon">✦</span><h2>Support hours</h2><p>{hours?hours.split('|').map((line,i)=><span className="hours-line" key={i}>{line.trim()}</span>):'Support hours have not yet been provided.'}</p>{wa&&<a href={wa} rel="noopener noreferrer">CHAT WITH SUPPORT →</a>}<p>{address||'Office address pending.'}</p><a href="/status">SIGN IN / CHECK STATUS →</a></aside></div></>}
export function ComplianceDraft(){return <section className="compliance-draft section-wrap" id="disclaimer"><div className="compliance-header"><span className="page-kicker">✦ STATUTORY COMPLIANCE</span><h2>Statutory Compliance &amp; <em>Responsible Play</em></h2><p>Important regulatory, age verification, and responsible gaming guidelines for all participants.</p></div><div className="compliance-cards"><article><span>18+</span><h3>18+ Strictly Mandatory</h3><p>Ticket booking and prize claims are strictly restricted to adults aged 18 years or above. Verification of government photo ID is mandatory for high-tier prize claims.</p></article><article><span>♡</span><h3>Play Responsibly</h3><p>Lottery games involve financial risk and may be habit-forming. Please participate within your financial means. Treat lottery participation solely as entertainment.</p></article><article><span>▰</span><h3>Physical Paper Tickets</h3><p>We exclusively facilitate the procurement and safe locker custody of genuine physical paper lottery tickets issued by the Directorate of Kerala State Lotteries.</p></article></div><div className="compliance-copy"><p><strong>Statutory notice &amp; agency role:</strong> Kerala State Lotteries are organized and conducted exclusively by the Government of Kerala through the Directorate of Kerala State Lotteries. Kerala Lottery operates as an authorized ticketing facilitator providing retail procurement, physical custody, high-definition ticket scanning, digital certificate allocation, and claim assistance for verified buyers. This website is not the official portal of the Directorate of Kerala State Lotteries (keralalotteries.com).</p><p><strong>Draws and results:</strong> Official public draws are conducted daily at 3:00 PM at Gorky Bhavan, near Gandhibhavan, Thiruvananthapuram, Kerala, under the direct supervision of the official judges panel appointed by the Government of Kerala. While we publish live results in real-time, the official results published in the Kerala Government Gazette remain the sole conclusive legal authority.</p><p><strong>Tax and claims:</strong> In accordance with Section 194B of the Income Tax Act, 1961, any lottery prize exceeding ₹10,000 is subject to 30% Tax Deduction at Source (TDS) plus applicable cess, deducted by the Government of Kerala prior to disbursement.</p></div><div className="compliance-actions"><a href="/privacy">PRIVACY POLICY →</a><a href="/terms">TERMS &amp; CONDITIONS →</a></div></section>}
