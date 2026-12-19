import { ArrowLeftRight, Inbox, CalendarDays, MessagesSquare, BookOpen, Trophy, Flame, Clock, Coins } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import api from '../api/axios';
import { updateMatchStatus } from '../api/matches';

function streak(sessions) {
  const days = new Set(sessions.map((s) => new Date(s.start).toDateString()));
  const day = new Date();
  if (!days.has(day.toDateString())) day.setDate(day.getDate() - 1);
  let count = 0;
  while (days.has(day.toDateString())) {
    count++;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [useAI,setUseAI] = useState(false);
  const [planning,setPlanning] = useState(false);
  const [plan, setPlan] = useState(null);
  const [tab, setTab] = useState('Overview');
  async function refresh() {
    try {
      setData((await api.get('/community')).data);
    } catch {
      setNotice('Could not load your dashboard. Try refreshing.');
    }
  }
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const timer = setInterval(() => setNow(Date.now()), 30000);
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  async function run(path, body, form) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (path === 'match') await updateMatchStatus(body.id, body.status);
      else await api.post('/community/' + path, body);
      form?.reset();
      await refresh();
      setNotice('Saved');
    } catch (err) {
      setNotice(err.response?.data?.message || 'Could not save that change. Try again.');
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <>
        <Navbar />
        <p role="status" className="p-10">
          {notice || 'Loading your dashboard…'}
        </p>
      </>
    );
  const { matches, sessions, suggestions, wanted, saved, active, credits, leaders, circles } = data;
  const other = (m) => (m.sender._id === user.id ? m.receiver : m.sender);
  const online = (u) => (active.includes(u._id) ? ' · Online' : '');
  const accepted = matches.filter((m) => m.status === 'accepted');
  const pending = matches.filter((m) => m.status === 'pending' && m.receiver._id === user.id);
  const done = sessions.filter((s) => s.status === 'complete');
  const score = (l) =>
    l.postedBy.skillsOffered.some((s) =>
      wanted.some((w) => w.toLowerCase() === s.name.toLowerCase()),
    )
      ? 100
      : 50;
  const progress =
    [user.bio, user.location, user.skillsOffered?.length, wanted.length].filter(Boolean).length *
    25;
  const memberAction = (id, action) => run('member/' + id, { action });
  const sessionAction = (s, action) => run('sessions/' + s._id, { action });
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />
      <main className="max-w-6xl mx-auto px-5 py-10 space-y-6 pb-28">
        <header className="welcome">
          <div>
            <p className="uppercase text-xs font-bold tracking-widest">Your exchange</p>
            <h1>Welcome, {user.name}</h1>
            <Link to="/profile" className="inline-flex items-center gap-3 text-sm font-medium">
              <span className="w-20 rounded-full bg-white/60 h-2 overflow-hidden"><span className="block bg-black h-full" style={{width:progress+'%'}}/></span>
              Profile {progress}% complete →
            </Link>
          </div>
          <div className="metrics">
            <div><Coins/><b>{credits}</b>Credits</div>
            <div><Clock/><b>{done.length/2}</b>Hours</div>
            <div><Flame/><b>{streak(done)}</b>Day streak</div>
          </div>
        </header>
        {done.length>0 && <p className="text-sm font-semibold">{done.length>=10?'Mentor':'First swap complete'}</p>}
        <div className="dash-tabs">
          {['Overview', 'Sessions', 'People', 'Groups'].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              className={tab === t ? 'btn-primary' : 'btn-ghost'}
              onClick={() => {
                setTab(t);
                setNotice('');
                refresh();
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="empty:hidden" role="status">{busy ? 'Saving…' : notice}</p>
        <fieldset disabled={busy} className="dashboard grid md:grid-cols-2 gap-5 min-w-0">
          {tab === 'Overview' && (
            <>
              <section>
                <h2><ArrowLeftRight/>Suggested swaps</h2>
                {suggestions.length>0 ? <p>50% matches what you teach. 100% also matches what you want to learn.</p> : <p>Tell us what you want to learn so we can suggest people who want to learn from you.</p>}
                {suggestions
                  .filter((l) => l.postedBy)
                  .sort((a, b) => score(b) - score(a))
                  .slice(0, 6)
                  .map((l) => (
                    <Link key={l._id} to={'/listings/' + l._id} className="block py-3 border-b">
                      <strong>
                        {score(l)}% · {l.postedBy.name}
                      </strong>{' '}
                      wants {l.skillName} →
                    </Link>
                  ))}
                {!suggestions.length && (
                  <Link to="/profile">
                    Update my profile →
                  </Link>
                )}
                <Link className="btn-primary" to="/browse">
                  Explore skills
                </Link>
              </section>
              <section>
                <h2><Inbox/>Incoming requests · {pending.length}</h2>
                {pending.map((m) => (
                  <div key={m._id}>
                    <p>
                      {m.sender.name} offers {m.skillOffered} for {m.skillWanted}
                    </p>
                    {['accepted', 'rejected'].map((status) => (
                      <button
                        className="btn-ghost"
                        key={status}
                        onClick={() => run('match', { id: m._id, status })}
                      >
                        {status === 'accepted' ? 'Accept' : 'Decline'}
                      </button>
                    ))}
                  </div>
                ))}
                <Link to="/matches" className="underline">
                  View all matches
                </Link>
                <h2><CalendarDays/>Next sessions</h2>
                {!sessions.some(s=>s.status==="booked" && Date.parse(s.start)+1800000>now) && <p>No upcoming sessions yet.</p>}
                {sessions
                  .filter((s) => s.status === 'booked' && Date.parse(s.start) + 1800000 > now)
                  .slice(0, 3)
                  .map((s) => (
                    <Link key={s._id} className="block" to={'/messages/' + s.match}>
                      {new Date(s.start).toLocaleString()} ·{' '}
                      {Math.max(0, Math.ceil((Date.parse(s.start) - now) / 60000))} min · Open chat
                      →
                    </Link>
                  ))}
                <button className="btn-ghost" onClick={() => setTab('Sessions')}>
                  Manage sessions
                </button>
              </section>
              <section>
                <h2><MessagesSquare/>Recent conversations</h2>
                {!accepted.length && <p>Accept a swap to start chatting.</p>}
                {accepted.slice(0, 6).map((m) => (
                  <Link className="block" key={m._id} to={'/messages/' + m._id}>
                    {other(m).name}
                    {online(other(m))} →
                  </Link>
                ))}
                {data.notifications
                  .filter((n) => !n.read)
                  .slice(0, 4)
                  .map((n) => (
                    <Link className="block text-sm" key={n._id} to={n.link}>
                      {n.message}
                    </Link>
                  ))}
              </section>
              <section>
                <h2><BookOpen/>Learning plan</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    setPlanning(true);
                    setPlan(null);
                    setNotice('');
                    try {
                      const response = await api.post('/community/plan', {
                        skill: fields.get('skill'),
                        provider: useAI ? 'gemini' : 'guide',
                        consent: fields.has('consent'),
                        level: fields.get('level'),
                        minutes: Number(fields.get('minutes'))
                      });
                      setPlan(response.data);
                    } catch (err) {
                      setNotice(err.response?.status===429 ? 'Too many requests. Wait a minute and try again.' : 'Unable to prepare a plan. Please try again later.');
                    } finally {
                      setPlanning(false);
                    }
                  }}
                >
                  <input
                    className="input"
                    name="skill"
                    maxLength={80}
                    placeholder="What do you want to learn?"
                    defaultValue={wanted[0]}
                    required
                  />
                  <label className="block mt-4 font-semibold">
                    <input type="checkbox" checked={useAI} disabled={planning} onChange={e=>{setUseAI(e.target.checked);setPlan(null);}}/> Personalize with Gemini AI
                  </label>
                  {useAI && <div className="space-y-3 my-3">
                    <div className="flex gap-2">
                      <select aria-label="Experience level" name="level" className="input">
                        <option>Beginner</option><option>Intermediate</option><option>Advanced</option>
                      </select>
                      <select aria-label="Session duration" name="minutes" defaultValue="30" className="input">
                        {[15,30,60].map(n=><option key={n} value={n}>{n} min</option>)}
                      </select>
                    </div>
                    <p>Google receives the skill, level and duration and may use them to improve its products. Leave out private details. <a className="underline" href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
                    <label className="block text-sm"><input required type="checkbox" name="consent"/> I’m 18 or older, agree to this sharing and am in a <a className="underline" href="https://ai.google.dev/gemini-api/docs/available-regions" target="_blank" rel="noreferrer">supported region</a> outside the EEA, UK and Switzerland.</label>
                  </div>}
                  <button disabled={planning} className="btn-primary mt-3">{planning?'Preparing your plan…':useAI?'Generate AI plan':'Create a plan'}</button>
                </form>
                {plan && (
                  <>
                    {plan.unavailable && <p role="status">Gemini is unavailable. Here’s a practice guide instead.</p>}
                    <strong>{plan.provider==='gemini'?'Gemini AI · 4 sessions':plan.ai ? 'Local AI suggestions' : 'Practice guide'}</strong>
                    <p className="whitespace-pre-line">{plan.plan}</p>
                  </>
                )}
              </section>
              <section>
                <h2><Trophy/>Community leaderboard</h2>
                {leaders.map((l, i) => (
                  <p key={l._id}>
                    {i + 1}. {l.name} · {l.count} sessions
                  </p>
                ))}
                {!leaders.length && <p>Complete a session to appear here.</p>}
              </section>
            </>
          )}
          {tab === 'Sessions' && (
            <>
              <section>
                <h2>Plan 30 minutes</h2>
                <p>
                  Swap for free or spend one credit to learn. Both partners confirm after the
                  session.
                </p>
                {!accepted.length ? (
                  <Link to="/matches">Find an accepted match first →</Link>
                ) : (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = e.currentTarget;
                      run(
                        'schedule',
                        {
                          match: f.partner.value,
                          start: new Date(f.start.value).toISOString(),
                          paid: f.paid.checked,
                        },
                        f,
                      );
                    }}
                  >
                    <select name="partner" aria-label="Partner" className="input">
                      {accepted.map((m) => (
                        <option key={m._id} value={m._id}>
                          {other(m).name} · {m.skillOffered} ⇄ {m.skillWanted}
                        </option>
                      ))}
                    </select>
                    <label>
                      Start in your local time
                      <input required className="input" type="datetime-local" name="start" />
                    </label>
                    <label className="block">
                      <input type="checkbox" name="paid" disabled={!credits} /> Pay one credit to
                      learn
                    </label>
                    <button className="btn-primary">Propose session</button>
                  </form>
                )}
              </section>
              <section>
                <h2>Your sessions</h2>
                {sessions
                  .filter((s) => s.status !== 'cancelled')
                  .map((s) => {
                    const m = accepted.find((item) => item._id === s.match);
                    if (!m) return null;
                    return (
                      <article className="py-4 border-b space-y-3" key={s._id}>
                        <strong>
                          {other(m).name} · {s.status}
                        </strong>
                        <p>
                          {new Date(s.start).toLocaleString()} ·{' '}
                          {!s.learner
                            ? 'Free swap'
                            : s.teacher === user.id
                              ? 'Earn 1 credit'
                              : 'Spend 1 credit'}
                        </p>
                        {s.status === 'proposed' && s.proposer !== user.id && (
                          <button
                            className="btn-primary"
                            onClick={() => sessionAction(s, 'accept')}
                          >
                            Accept
                          </button>
                        )}
                        {s.status !== 'complete' && !s.confirmations.length && (
                          <button className="btn-ghost" onClick={() => sessionAction(s, 'cancel')}>
                            Cancel
                          </button>
                        )}
                        {s.status === 'booked' && (
                          <Link
                            className="btn-primary"
                            state={{ isInitiator: true, calleeId: other(m)._id }}
                            to={'/call/' + m._id}
                          >
                            Join call
                          </Link>
                        )}
                        {s.status === 'booked' &&
                          now >= Date.parse(s.start) + 1800000 &&
                          (s.confirmations.includes(user.id) ? (
                            <p>Waiting for partner</p>
                          ) : (
                            <button
                              className="btn-ghost"
                              onClick={() => sessionAction(s, 'confirm')}
                            >
                              Confirm completion
                            </button>
                          ))}
                        {s.reviews.map((r) => (
                          <p key={r._id}>
                            {r.stars} ★ {r.comment}
                          </p>
                        ))}
                        {s.status === 'complete' &&
                          !s.reviews.some((r) => r.author === user.id) && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const f = e.currentTarget;
                                run('sessions/' + s._id, {
                                  action: 'review',
                                  stars: Number(f.stars.value),
                                  comment: f.comment.value,
                                  endorse: f.endorse?.checked,
                                });
                              }}
                            >
                              <select aria-label="Stars" name="stars" className="input">
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    {n} ★
                                  </option>
                                ))}
                              </select>
                              <input
                                className="input"
                                name="comment"
                                placeholder="How did it go?"
                                maxLength={300}
                              />
                              {(!s.teacher || s.teacher !== user.id) && (
                                <label className="block my-2">
                                  <input type="checkbox" name="endorse" /> I saw this partner
                                  demonstrate the agreed skill. Show my endorsement on their
                                  listings.
                                </label>
                              )}
                              <button className="btn-primary">Review partner</button>
                            </form>
                          )}
                      </article>
                    );
                  })}
              </section>
            </>
          )}
          {tab === 'People' && (
            <>
              <section>
                <h2>Saved profiles</h2>
                {!saved.length && <p>Save a member from their listing.</p>}
                {saved.map((u) => (
                  <div key={u._id}>
                    <strong>
                      {u.name}
                      {online(u)}
                    </strong>
                    <p>{u.skillsOffered.map((s) => s.name).join(', ')}</p>
                    <button className="btn-ghost" onClick={() => memberAction(u._id, 'remove')}>
                      Remove
                    </button>
                  </div>
                ))}
              </section>
              <section>
                <h2>Contact controls</h2>
                {matches.map((m) => (
                  <div key={m._id}>
                    {other(m).name}{' '}
                    <button
                      className="btn-ghost"
                      onClick={() => memberAction(other(m)._id, 'block')}
                    >
                      Block
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => {
                        const reason = window.prompt('What happened?');
                        if (reason) run('member/' + other(m)._id, { action: 'report', reason });
                      }}
                    >
                      Report
                    </button>
                  </div>
                ))}
                {data.blocked.map((id) => (
                  <button
                    key={id}
                    className="btn-ghost"
                    onClick={() => memberAction(id, 'unblock')}
                  >
                    Unblock …{id.slice(-6)}
                  </button>
                ))}
              </section>
            </>
          )}
          {tab === 'Groups' && (
            <>
              <section>
                <h2>Start a study group</h2>
                <p>Groups and posts are open to members.</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    run('circles', { topic: f.topic.value }, f);
                  }}
                >
                  <input
                    name="topic"
                    required
                    maxLength={80}
                    className="input"
                    placeholder="Group topic"
                  />
                  <button className="btn-primary">Create group</button>
                </form>
              </section>
              {circles.map((room) => (
                <section key={room.id}>
                  <h2>
                    {room.topic} · {room.count}
                  </h2>
                  {!room.posts ? (
                    <button
                      className="btn-ghost"
                      onClick={() => run('circles', { circle: room.id })}
                    >
                      Join group
                    </button>
                  ) : (
                    <>
                      <div className="max-h-64 overflow-auto">
                        {room.posts.map((post) => (
                          <p key={post._id}>
                            <strong>{post.name}</strong> {post.text}
                          </p>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = e.currentTarget;
                          run('circles', { circle: room.id, text: f.post.value }, f);
                        }}
                      >
                        <input
                          className="input"
                          name="post"
                          placeholder="Share a question"
                          required
                          maxLength={300}
                        />
                        <button className="btn-primary">Post</button>
                      </form>
                    </>
                  )}
                </section>
              ))}
            </>
          )}
        </fieldset>
      </main>
    </div>
  );
}
