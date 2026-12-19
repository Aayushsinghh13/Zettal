const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { MongoClient } = require('mongoose').mongo;
const { setTimeout: delay } = require('node:timers/promises');
const { randomUUID } = require('node:crypto');
const { io } = require('../../client/node_modules/socket.io-client');
const { once } = require('node:events');

test('real exchange on an isolated local replica set', { timeout: 60000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zettal-'));
  const port = 30000 + Math.floor(Math.random() * 9000);
  const host = '127.0.0.1:' + port;
  const url = 'mongodb://' + host + '/exchange?directConnection=true';
  const start = (cmd, args, env) =>
    spawn(cmd, args, {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, ...env },
    });
  const mongo = start('mongod', [
    '--dbpath',
    dir,
    '--bind_ip',
    '127.0.0.1',
    '--port',
    String(port),
    '--replSet',
    'test',
  ]);
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 10000 });
  let server;
  const sockets = [];
  t.after(async () => {
    sockets.forEach((s) => s.disconnect());
    server?.kill();
    await client.close();
    if (mongo.exitCode === null) {
      const closed = once(mongo, 'close');
      mongo.kill();
      await closed;
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
  });
  await client.connect();
  const db = client.db();
  await client
    .db('admin')
    .command({ replSetInitiate: { _id: 'test', members: [{ _id: 0, host }] } });
  for (let i = 0; i < 80; i++) {
    if ((await db.command({ hello: 1 })).isWritablePrimary) break;
    await delay(150);
  }
  server = start(process.execPath, [path.join(__dirname, '../server.js')], {
    PORT: String(port + 1),
    DB_URL: url,
    JWT_SECRET: randomUUID(),
    LOCAL_PLAN_MODEL: '', GEMINI_API_KEY:'', GOOGLE_CLIENT_ID:'test-client',
  });
  const root = 'http://127.0.0.1:' + (port + 1);
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(root);
      break;
    } catch {
      await delay(150);
    }
  }
  async function request(auth, path, body, status, method) {
    const res = await fetch(root + '/api/' + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth?.token },
      body: JSON.stringify(body),
    });
    const raw = await res.text();
    assert.ok(
      status ? res.status === status : res.ok,
      path + ' ' + res.status + ' ' + raw.slice(0, 100),
    );
    return res.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw;
  }
  const register = (name) =>
    request(null, 'auth/register', {
      name,
      email: name + '@example.org',
      password: randomUUID(),
      skillsOffered: [{ name: 'Spanish' }],
    });
  const a = await register('Maya'),
    b = await register('Leo'),
    c = await register('Dev');
  await request(null,'auth/google',{token:'invalid'},401);
  await request(a,'community/plan',{skill:'Spanish',provider:'gemini'},400);
  const offline = await request(a,'community/plan',{skill:'Spanish',provider:'gemini',consent:true});
  assert.equal(offline.ai,false);
  assert.equal(offline.unavailable,true);
  const l = await request(b, 'skills', {
    skillName: 'C++',
    category: 'Programming',
    title: 'Learn C++',
    description: 'Start here',
  });
  assert.equal((await request(a, 'skills?skill=C%2B%2B&learn=Spanish')).length, 1);
  assert.equal((await request(a, 'skills?learn=Guitar')).length, 0);
  const proposal = {
    receiverId: b.user.id,
    skillOffered: 'C++',
    skillWanted: 'Spanish',
    listingId: l._id,
  };
  const m = await request(a, 'matches', proposal);
  await request(b, 'matches/' + m._id, { status: 'accepted' }, 200, 'PUT');
  for (const account of [a, b, c]) {
    const socket = io(root, { auth: { token: account.token } });
    sockets.push(socket);
    await once(socket, 'connect');
    socket.emit('join-room', m._id);
  }
  await delay(200);
  const incoming = once(sockets[1], 'incoming-call', { signal: AbortSignal.timeout(5000) });
  sockets[0].emit('call-user', { matchId: m._id, signalData: 'offer' });
  assert.equal((await incoming)[0].from, a.user.id);
  const answer = once(sockets[0], 'call-accepted', { signal: AbortSignal.timeout(5000) });
  sockets[1].emit('answer-call', { matchId: m._id, signal: 'answer' });
  assert.equal((await answer)[0], 'answer');
  let leaked = false;
  sockets[2].on('receive-message', () => {
    leaked = true;
  });
  const received = once(sockets[1], 'receive-message', { signal: AbortSignal.timeout(5000) });
  sockets[0].emit('send-message', { matchId: m._id, senderId: c.user.id, text: 'Hello' });
  assert.equal((await received)[0].sender._id, a.user.id);
  await delay(150);
  assert.equal(leaked, false);
  const home = (auth) => request(auth, 'community');
  await request(a, 'community/member/' + b.user.id, { action: 'save' });
  assert.equal((await home(a)).saved.length, 1);
  await request(a, 'community/schedule', {
    match: m._id,
    start: new Date(Date.now() + 3600000),
    paid: true,
  });
  const s = (await home(b)).sessions[0];
  const act = (auth, action, status) =>
    request(auth, 'community/sessions/' + s._id, { action, stars: 5, endorse: true }, status);
  await act(c, 'accept', 403);
  await act(a, 'accept', 409);
  await act(b, 'accept');
  await act(a, 'confirm', 409);
  await db
    .collection('sessions')
    .updateOne({}, { $set: { start: new Date(Date.now() - 3600000) } });
  await act(a, 'confirm');
  await act(a, 'confirm', 409);
  await act(b, 'confirm');
  await act(b, 'confirm', 409);
  assert.equal((await home(a)).credits, 1);
  assert.equal((await home(b)).credits, 3);
  await act(a, 'review');
  await act(a, 'review', 409);
  assert.deepEqual((await request(a, 'skills/' + l._id)).endorsements, ['Spanish']);
  assert.equal((await request(a, 'community/plan', { skill: 'Spanish' })).ai, false);
  assert.equal((await home(a)).saved[0].rating, 5);
  await request(a, 'community/circles', { topic: 'Study' });
  const circle = (await home(b)).circles[0].id;
  await request(b, 'community/circles', { circle });
  await request(b, 'community/circles', { circle, text: 'Ready' });
  assert.equal((await home(a)).circles[0].posts.length, 1);
  await request(b, 'community/member/' + a.user.id, { action: 'block' });
  await request(a, 'matches', proposal, 403);
  assert.equal((await home(a)).matches.length, 0);
});
