import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ArrowRight, ArrowLeftRight, Search, MessagesSquare, Video, Sparkles, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SkillShowcase } from '../components/landing/SkillShowcase';
import './studio.css';

const skills = ['Guitar','React','Spanish','Illustration','Python','Photography','Piano','Cooking','Figma','Japanese'];
const steps = [
  [Plus, 'List your skills', 'Add what you can teach and what you’d like to learn to your profile.'],
  [MessagesSquare, 'Meet your match', 'Find someone with complementary skills and send a swap request.'],
  [Video, 'Learn together', 'Agree on a time, join a video call and take turns teaching.']
];

export default function Landing(){
  const {user} = useAuth();
  const navigate=useNavigate();
  const [teach,setTeach]=useState('React');
  const [learn,setLearn]=useState('Guitar');
  return <div className="studio">
    <header className="studio-nav wrap">
      <Link to="/" className="wordmark"><ArrowLeftRight/>Zettal</Link>
      <nav><Link to="/browse">Explore skills</Link><a href="#how">How it works</a><a href="#exchange">Community</a></nav>
      <div>{!user && <Link to="/login">Log in</Link>}<Link data-testid="nav-start-button" className="ink-button" to={user?'/dashboard':'/register'}>{user?'Dashboard':'Get started'} <ArrowUpRight size={17}/></Link></div>
    </header>
    <main>
      <div className="wrap">
        <section className="spotlight">
          <div>
            <p className="eyebrow"><Sparkles size={17}/> Peer-to-peer learning</p>
            <h1>Trade skills.<br/><em>Grow together.</em></h1>
            <p className="intro">Teach what you know. Learn what you love. Find a partner for a one-on-one skill swap, free of charge.</p>
            <div className="hero-links"><Link className="ink-button" to="/browse">Explore skills <ArrowUpRight size={19}/></Link><a href="#how">How it works <ArrowRight size={17}/></a></div>
          </div>
          <img src="/swap.svg" alt="Illustrated skill cards showing a swap between coding and guitar" width="590" height="468"/>
        </section>
        <form className="finder" onSubmit={e=>{e.preventDefault();navigate('/browse?'+new URLSearchParams({teach:teach.trim(),learn:learn.trim()}))}}>
          <datalist id="skills">{skills.map(s=><option key={s}>{s}</option>)}</datalist>
          <label>I can teach<input list="skills" value={teach} placeholder="Any skill" onChange={e=>setTeach(e.target.value)} onFocus={e=>e.target.select()}/></label>
          <button type="button" aria-label="Switch skills" onClick={()=>{setTeach(learn);setLearn(teach)}}><ArrowLeftRight size={20}/></button>
          <label>I want to learn<input list="skills" value={learn} placeholder="Any skill" onChange={e=>setLearn(e.target.value)} onFocus={e=>e.target.select()}/></label>
          <button className="ink-button"><Search size={19}/> Find my match</button>
        </form>
        <div className="quick">Popular {skills.slice(2,7).map(s=><Link key={s} to={'/browse?learn='+s}>{s}</Link>)}</div>
      </div>
      <section id="how"><div className="wrap">
        <p className="eyebrow">How it works</p><h2>Your first swap in three steps</h2>
        <div className="steps">{steps.map(([Icon,title,copy],i)=><article key={title}><Icon/><small>0{i+1}</small><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </div></section>
      <SkillShowcase/>
    </main>
    <footer className="wrap"><Link className="wordmark" to="/"><ArrowLeftRight/>Zettal</Link><Link to="/browse">Explore skills ↗</Link></footer>
  </div>
}
