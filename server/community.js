const mongoose = require('mongoose');
const router = require('express').Router();
const User = require('./models/User');
const Match = require('./models/Match');
const Listing = require('./models/SkillListing');
const { blocked } = require('./access');
const Id = mongoose.Schema.Types.ObjectId;
const Session = mongoose.model(
  'Session',
  new mongoose.Schema(
    {
      match: Id,
      members: [Id],
      proposer: Id,
      teacher: Id,
      learner: Id,
      start: Date,
      status: { type: String, default: 'proposed' },
      confirmations: [Id],
      reviews: [{ author: Id, recipient: Id, stars: Number, comment: String, skill: String }],
    },
    { timestamps: true },
  ),
);
const Report = mongoose.model(
  'Report',
  new mongoose.Schema(
    {
      reporter: Id,
      member: Id,
      reason: String,
    },
    { timestamps: true },
  ),
);
const Circle = mongoose.model(
  'Circle',
  new mongoose.Schema(
    {
      topic: String,
      host: Id,
      members: [Id],
      posts: [{ name: String, author: Id, text: String, at: Date }],
    },
    { timestamps: true },
  ),
);
const pair = (id) => ({ $or: [{ sender: id }, { receiver: id }] });
const publicFields = 'name skillsOffered rating avatar';
const clean = (value) => (typeof value === 'string' ? value.trim().slice(0, 300) : '');
const same = (a, b) => String(a) === String(b);
router.use(require('./middleware/auth'));
router.use(async (req, res, next) => {
  req.member = await User.findById(req.user.id);
  if (!req.member) return res.sendStatus(401);
  next();
});

module.exports = (io) => {
  router.post(
    '/plan',
    require('express-rate-limit').rateLimit({ windowMs: 60000, limit: 6 }),
    async (req, res) => {
      const skill = clean(req.body.skill).slice(0, 80);
      if (!skill) return res.sendStatus(400);
      const fallback = [
        'Pick one small project in ' + skill + ' and agree on a goal with your partner.',
        'Watch a demonstration, then repeat it with feedback.',
        'Practice the hardest step alone and write down two questions.',
        'Show your project in your next session and ask for a review.',
      ].join('\n');
      if (req.body.provider === 'gemini') {
        if (req.body.consent !== true) return res.status(400).json({message:'Confirm eligibility and opt in first.'});
        const level = ['Beginner','Intermediate','Advanced'].includes(req.body.level) ? req.body.level : 'Beginner';
        const minutes = [15,30,60].includes(req.body.minutes) ? req.body.minutes : 30;
        try {
          const plan = await require('./learningPlan').generatePlan(skill,level,minutes);
          if (plan) return res.json({plan, ai:true, provider:'gemini'});
        } catch (err) { console.warn('Plan generation unavailable', err.name); }
        return res.json({plan:fallback,ai:false,unavailable:true});
      }
      if (process.env.LOCAL_PLAN_MODEL) {
        try {
          const response = await fetch('http://127.0.0.1:11434/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(20000),
            body: JSON.stringify({
              model: process.env.LOCAL_PLAN_MODEL,
              stream: false,
              prompt: 'Give four concise beginner exercises for peer lessons in ' + skill,
              options: { num_predict: 350 },
            }),
          });
          const result = await response.json();
          if (response.ok && typeof result.response === 'string' && result.response.trim())
            return res.json({ plan: result.response, ai: true });
        } catch {
          /* use the offline plan when the local model is unavailable */
        }
      }
      res.json({ plan: fallback, ai: false });
    },
  );
  router.get('/', async (req, res) => {
    const me = req.member;
    const hidden = [...me.blocked, ...(await User.find({ blocked: me._id }).distinct('_id'))];
    const visible = { $nin: hidden };
    const matches = await Match.find({ ...pair(me.id), sender: visible, receiver: visible })
      .populate('sender receiver', publicFields)
      .sort('-updatedAt');
    const sessions = await Session.find({
      members: me.id,
      match: { $in: matches.map((m) => m.id) },
    }).sort('start');
    const wanted = await Listing.find({ postedBy: me.id, isActive: true }).distinct('skillName');
    const terms = me.skillsOffered.map(
      (s) => new RegExp('^' + s.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'),
    );
    const suggestions = await Listing.find({
      postedBy: { $nin: [me._id, ...hidden] },
      isActive: true,
      skillName: { $in: terms },
    })
      .populate('postedBy', publicFields)
      .sort('-createdAt')
      .limit(100);
    const saved = await User.find({ _id: { $in: me.saved, $nin: hidden } }).select(publicFields);
    const circles = await Circle.find({ host: visible }).sort('-updatedAt').limit(30);
    const active = [
      ...new Set(
        [...saved, ...matches.flatMap((m) => [m.sender, m.receiver])]
          .filter((u) => u && io.sockets.adapter.rooms.has(u.id))
          .map((u) => u.id),
      ),
    ];
    const leaders = await Session.aggregate([
      { $match: { status: 'complete' } },
      { $unwind: '$members' },
      { $match: { members: visible } },
      { $group: { _id: '$members', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'users' } },
      { $project: { count: 1, name: { $first: '$users.name' } } },
    ]);
    res.json({
      matches: matches.filter((m) => m.sender && m.receiver),
      sessions,
      saved,
      wanted,
      suggestions,
      active,
      leaders,
      credits: me.credits,
      blocked: me.blocked,
      notifications: me.notifications,
      circles: circles.map((c) => ({
        id: c.id,
        topic: c.topic,
        count: c.members.length,
        posts: c.members.includes(me.id)
          ? c.posts.filter((p) => !hidden.some((x) => same(x, p.author)))
          : null,
      })),
    });
  });

  router.post('/member/:id', async (req, res) => {
    const member = req.params.id,
      me = req.member;
    if (
      !/^[a-f0-9]{24}$/.test(member) ||
      same(member, me.id) ||
      !(await User.exists({ _id: member }))
    )
      return res.sendStatus(400);
    const { action, reason } = req.body;
    if (action === 'report') {
      if (!clean(reason)) return res.sendStatus(400);
      await Report.create({ reporter: me.id, member, reason: clean(reason) });
    } else if (action === 'block') {
      await me.updateOne({ $addToSet: { blocked: member }, $pull: { saved: member } });
    } else if (action === 'unblock') await me.updateOne({ $pull: { blocked: member } });
    else if (action === 'save' && !(await blocked(me.id, member)))
      await me.updateOne({ $addToSet: { saved: member } });
    else if (action === 'remove') await me.updateOne({ $pull: { saved: member } });
    else return res.sendStatus(400);
    res.sendStatus(204);
  });

  router.post('/circles', async (req, res) => {
    const id = req.user.id;
    const { circle, topic, text } = req.body;
    if (!circle && clean(topic))
      await Circle.create({ topic: clean(topic), host: id, members: [id] });
    else {
      const room = await Circle.findById(circle);
      if (!room || (await blocked(id, room.host))) return res.sendStatus(403);
      if (!text) await room.updateOne({ $addToSet: { members: id } });
      else if (room.members.includes(id) && clean(text))
        await room.updateOne({
          $push: {
            posts: {
              $each: [{ author: id, name: req.member.name, text: clean(text), at: new Date() }],
              $slice: -50,
            },
          },
        });
      else return res.sendStatus(400);
    }
    res.sendStatus(204);
  });

  router.post('/schedule', async (req, res) => {
    const id = req.user.id;
    const { match, start, paid } = req.body;
    const m = await Match.findOne({ _id: match, status: 'accepted', ...pair(id) });
    if (!m || (await blocked(m.sender, m.receiver))) return res.sendStatus(403);
    if (!(new Date(start) > new Date()))
      return res.status(400).json({ message: 'Choose a future time.' });
    const other = same(m.sender, id) ? m.receiver : m.sender;
    await Session.create({
      match,
      start,
      proposer: id,
      members: [id, other],
      ...(paid === true ? { learner: id, teacher: other } : {}),
    });
    await User.updateOne(
      { _id: other },
      {
        $push: {
          notifications: {
            $each: [
              {
                message: req.member.name + ' proposed a session',
                link: '/dashboard',
              },
            ],
            $position: 0,
            $slice: 20,
          },
        },
      },
    );
    res.sendStatus(201);
  });

  router.post('/sessions/:id', async (req, res) => {
    const id = req.user.id;
    const { action, stars, comment, endorse } = req.body;
    const s = await Session.findOne({ _id: req.params.id, members: id });
    if (!s || (await blocked(...s.members))) return res.sendStatus(403);
    const recipient = s.members.find((x) => !same(x, id));
    const filter = { _id: s.id, status: s.status };
    let updated;
    if (
      action === 'accept' &&
      s.status === 'proposed' &&
      !same(s.proposer, id) &&
      s.start > Date.now()
    )
      updated = await Session.findOneAndUpdate(filter, { status: 'booked' });
    if (action === 'cancel' && ['proposed', 'booked'].includes(s.status) && !s.confirmations.length)
      updated = await Session.findOneAndUpdate(
        { ...filter, confirmations: { $size: 0 } },
        { status: 'cancelled' },
      );
    if (
      action === 'confirm' &&
      s.status === 'booked' &&
      Date.now() >= s.start.getTime() + 1800000
    ) {
      if (!s.confirmations.length)
        updated = await Session.findOneAndUpdate(
          { ...filter, confirmations: { $size: 0 } },
          { $addToSet: { confirmations: id } },
        );
      else if (!s.confirmations.includes(id)) {
        const complete = async (session) => {
          updated = await Session.findOneAndUpdate(
            { ...filter, confirmations: { $ne: id } },
            { $addToSet: { confirmations: id }, $set: { status: 'complete' } },
            { session },
          );
          if (!updated || !s.learner) return;
          // Existing accounts predate the two introductory credits.
          await User.updateOne(
            { _id: s.learner, credits: { $exists: false } },
            { $set: { credits: 2 } },
            { session },
          );
          await User.updateOne(
            { _id: s.teacher, credits: { $exists: false } },
            { $set: { credits: 2 } },
            { session },
          );
          const debit = await User.updateOne(
            { _id: s.learner, credits: { $gte: 1 } },
            { $inc: { credits: -1 } },
            { session },
          );
          if (!debit.modifiedCount) throw new Error('Insufficient credits');
          await User.updateOne({ _id: s.teacher }, { $inc: { credits: 1 } }, { session });
        };
        if (s.learner) {
          try {
            await mongoose.connection.transaction(complete);
          } catch (err) {
            return res
              .status(409)
              .json({
                message:
                  err.message === 'Insufficient credits'
                    ? err.message
                    : 'Transfer unavailable. Credit sessions require a MongoDB replica set.',
              });
          }
        } else await complete(null);
      }
    }
    if (
      action === 'review' &&
      s.status === 'complete' &&
      Number.isInteger(stars) &&
      stars >= 1 &&
      stars <= 5
    ) {
      const match = await Match.findById(s.match);
      let skill;
      if (endorse && match && (!s.teacher || same(s.teacher, recipient))) {
        const taught = same(match.sender, recipient) ? match.skillOffered : match.skillWanted;
        if (taught !== '1 session credit') skill = taught;
      }
      updated = await Session.findOneAndUpdate(
        { ...filter, 'reviews.author': { $ne: id } },
        { $push: { reviews: { author: id, recipient, stars, skill, comment: clean(comment) } } },
      );
      if (updated) {
        const [result] = await Session.aggregate([
          { $match: { members: recipient } },
          { $unwind: '$reviews' },
          { $match: { 'reviews.recipient': recipient } },
          { $group: { _id: null, avg: { $avg: '$reviews.stars' } } },
        ]);
        await User.updateOne({ _id: recipient }, { rating: result.avg });
      }
    }
    if (!updated)
      return res
        .status(409)
        .json({ message: 'Session changed or action unavailable. Refresh and try again.' });
    res.sendStatus(204);
  });
  return router;
};
