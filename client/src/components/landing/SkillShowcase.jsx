import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAllListings } from '../../api/skills';

export function SkillShowcase() {
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getAllListings({ limit: 3 })
      .then((r) => setItems(r.data))
      .catch(() => setFailed(true));
  }, []);
  return (
    <section id="exchange" className="max-w-6xl mx-auto px-6 py-24">
      <h2 className="font-display font-black text-4xl mb-8">Latest learning requests</h2>
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        {failed ? (
          <p>Couldn’t load requests.</p>
        ) : !items ? (
          <p>Loading…</p>
        ) : !items.length ? (
          <Link to="/profile">Post the first request →</Link>
        ) : (
          items.map((item) => (
            <Link
              key={item._id}
              to={'/listings/' + item._id}
              className="rounded-3xl p-7 bg-[#16161B] border border-white/10 hover:border-[#ff5e2b]"
            >
              <p className="text-[#ff855f]">{item.postedBy?.name} wants to learn</p>
              <h3 className="text-2xl font-bold my-3">{item.skillName}</h3>
              <p>
                Offers{' '}
                {item.postedBy?.skillsOffered?.map((s) => s.name).join(', ') ||
                  'open to discussion'}
              </p>
            </Link>
          ))
        )}
      </div>
      <Link to="/browse" className="underline underline-offset-4">
        See all requests →
      </Link>
    </section>
  );
}
