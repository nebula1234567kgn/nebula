'use client';
import {useEffect,useState} from 'react';
import {verifiedOfficials,verifiedBrands,verifiedTestimonials} from './homepage-content';

function SectionIntro({id,eyebrow,title,accent,description}){return <header className="people-intro"><span className="page-kicker">✦ {eyebrow}</span><h2 id={id}>{title} <em>{accent}</em></h2><p>{description}</p></header>}

export function HomepageExtras(){
 const [index,setIndex]=useState(0);
 const [paused,setPaused]=useState(false);
 const total=verifiedTestimonials.length;
 const activeIndex=total?index%total:0;
 const selected=verifiedTestimonials[activeIndex];
 useEffect(()=>{
  if(paused||total<2||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const timer=setInterval(()=>setIndex(i=>(i+1)%total),4500);
  return()=>clearInterval(timer);
 },[paused,total]);
 return <>
  <section className="officials-section" aria-labelledby="officials-title"><SectionIntro id="officials-title" eyebrow="KEY OFFICIALS" title="Public" accent="Officials" description="Department of State Lotteries, Government of Kerala."/>{verifiedOfficials.length?<div className="officials-grid">{verifiedOfficials.map(person=><article className="official-card" key={person.name}><div className="official-portrait"><img src={person.image} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/><span aria-hidden="true">✦</span></div><div className="official-copy"><h3>{person.name}</h3><p>{person.role}</p></div></article>)}</div>:null}<p className="official-source">For current department information, visit the <a href="https://www.statelottery.kerala.gov.in/" target="_blank" rel="noopener noreferrer">Kerala State Lotteries website ↗</a>.</p></section>
  <section className="brands-section" aria-labelledby="brands-title"><SectionIntro id="brands-title" eyebrow="OUR ECOSYSTEM" title="Associated with India’s" accent="Top Brands" description="Trusted banking and digital payment partners across India."/>{verifiedBrands.length?<div className="brands-grid">{verifiedBrands.map(brand=><div className="brand-tile" key={brand.name}><img src={brand.image} alt={brand.name} loading="lazy" onError={e=>{e.currentTarget.hidden=true;e.currentTarget.parentElement.dataset.fallback='true'}}/><span>{brand.name}</span></div>)}</div>:null}</section>
  <section className="testimonials-section" aria-labelledby="testimonials-title" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)}><SectionIntro id="testimonials-title" eyebrow="VOICES OF TRUST" title="What Our Winners Say" accent="Across India" description="Stories from satisfied participants across India."/>{selected?<div className="testimonial-stage"><button type="button" className="testimonial-arrow" aria-label="Previous testimonial" onClick={()=>setIndex(i=>(i+total-1)%total)}>‹</button><article className="testimonial-card"><span className="testimonial-quote-mark" aria-hidden="true">“</span><div className="testimonial-top"><span className="testimonial-stars" aria-hidden="true">✦ ✦ ✦ ✦ ✦</span><span className="testimonial-language">{selected.language} · {activeIndex+1}/{total}</span></div><blockquote lang={selected.lang}>“{selected.quote}”</blockquote><div className="testimonial-person"><span className="testimonial-avatar" aria-hidden="true">✦</span><div><strong>{selected.name}</strong><small>{selected.location}</small></div></div></article><button type="button" className="testimonial-arrow" aria-label="Next testimonial" onClick={()=>setIndex(i=>(i+1)%total)}>›</button></div>:null}{total>1&&<div className="testimonial-dots" aria-label="Choose testimonial">{verifiedTestimonials.map((item,i)=><button key={`${item.name}-${i}`} type="button" aria-label={`Show testimonial ${i+1}`} aria-pressed={i===activeIndex} onClick={()=>setIndex(i)}/>)}</div>}</section>
 </>;
}
