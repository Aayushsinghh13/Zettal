require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');           // Node's built-in HTTP module
const { Server } = require('socket.io'); // Socket.io
const cron = require('node-cron');       // For scheduled tasks

const Message = require('./models/Message'); // needed to save messages from socket
const Match = require('./models/Match');     // needed to authorize socket users
const User = require('./models/User');       // needed to push notifications

const app = express();
const path = require('node:path');
const production = process.env.NODE_ENV === 'production';
if (!process.env.DB_URL || !process.env.JWT_SECRET) {
  throw new Error('DB_URL and JWT_SECRET must be configured');
}
if (process.env.RENDER === 'true') app.set('trust proxy', 1);
const allowedOrigin = process.env.CLIENT_ORIGIN || (production ? false : '*');

// -----------------------------------------------------------------
// Why create an HTTP server manually?
// Express normally creates one internally with app.listen().
// But Socket.io must attach to the SAME HTTP server as Express.
// So we create it explicitly, attach both Express and Socket.io to it.
// -----------------------------------------------------------------
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: allowedOrigin,
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 8000;

app.use(cors({ origin: allowedOrigin }));
app.use(express.json());

// Routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const skillRoutes = require('./routes/skillRoutes');
const matchRoutes = require('./routes/matchRoutes');
const messageRoutes = require('./routes/messageRoutes');

app.use('/api/community', require('./community')(io));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/messages', messageRoutes);

// Inject Socket.io instance into matchController for real-time notifications
const matchController = require('./controllers/matchController');
matchController.setIo(io);

app.get('/healthz', (_req,res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ready});
});
app.use('/api', (_req,res) => res.sendStatus(404));
if (production) {
  const dist = path.resolve(__dirname, '../client/dist');
  app.use(express.static(dist));
  app.get('/{*route}', (req,res) => {
    if (!req.accepts('html') || path.extname(req.path)) return res.sendStatus(404);
    res.sendFile(path.join(dist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => res.send('Zettal API is running'));
}

// -----------------------------------------------------------------
// SOCKET.IO — Real-Time Event Handlers
// io.on('connection') fires every time a new client connects.
// 'socket' represents that one specific connected client.
// -----------------------------------------------------------------
const jwt = require('jsonwebtoken');
const { blocked } = require('./access');
io.use(async (socket, next) => {
  try {
    const { id } = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
    const member = await User.findById(id).select('name');
    if (!member) throw new Error();
    socket.data = { id, name: member.name };
    next();
  } catch { next(new Error('Sign in required')); }
});

io.on('connection', socket => {
  const { id, name } = socket.data;
  socket.join(id);
  // Authorize every event, including after a block or reconnect.
  socket.use(async ([event, data], next) => {
    try {
      const matchId = event === 'join-room' ? data : data?.matchId;
      if (!mongoose.isObjectIdOrHexString(matchId)) return;
      const match = await Match.findOne({ _id:matchId, status:'accepted',
        $or:[{sender:id},{receiver:id}] });
      if (!match || await blocked(match.sender, match.receiver)) return;
      const other = String(match.sender) === id ? String(match.receiver) : String(match.sender);
      if (event !== 'join-room') Object.assign(data, {
        userId:id, senderId:id, from:id, name, userToCall:other, to:other
      });
      next();
    } catch { next(new Error('Invalid event')); }
  });
  socket.on('join-room', matchId => socket.join(matchId));

  socket.on('typing', ({ matchId, userId, name }) => {
    socket.to(matchId).emit('user-typing', { userId, name });
  });

  // ---------------------------------------------------------------
  // WebRTC Signaling Events
  // ---------------------------------------------------------------
  socket.on('call-user', (data) => {
    // data = { userToCall, signalData, from, name, matchId }
    io.to(data.userToCall).emit('incoming-call', {
      signal: data.signalData,
      from: data.from,
      name: data.name,
      matchId: data.matchId
    });
  });

  socket.on('answer-call', (data) => {
    // data = { to, signal }
    io.to(data.to).emit('call-accepted', data.signal);
  });

  socket.on('end-call', (data) => {
    // data = { to }
    io.to(data.to).emit('call-ended');
  });

  socket.on('decline-call', (data) => {
    // data = { to }
    io.to(data.to).emit('call-declined');
  });


  // ---------------------------------------------------------------
  // Event: send-message
  // The client fires this when the user clicks "Send".
  // We receive the data, save it to MongoDB, then broadcast it
  // back to everyone in the room (including the sender).
  // ---------------------------------------------------------------
  socket.on('send-message', async (data) => {
    // data = { matchId, senderId, text }
    try {
      const { matchId, senderId, text } = data;
      if (typeof text !== 'string' || !text.trim() || text.length > 4000) return;

      // Authorization: verify user belongs to this match
      const match = await Match.findById(matchId);
      if (!match) return;

      const isParticipant =
        match.sender.toString() === senderId ||
        match.receiver.toString() === senderId;

      if (!isParticipant || match.status !== 'accepted') return;

      // Save the message to the database
      const message = await Message.create({ matchId, sender: senderId, text });

      // Populate sender info before broadcasting
      const populated = await message.populate('sender', 'name avatar');

      // Broadcast to everyone in the chat room (both participants)
      io.to(matchId).emit('receive-message', populated);

      // ── Real-time message notification ─────────────────────────
      // Determine the OTHER participant (the recipient)
      const recipientId = match.sender.toString() === senderId
        ? match.receiver.toString()
        : match.sender.toString();

      const senderName = populated.sender?.name || 'Someone';
      const preview    = text.length > 50 ? text.slice(0, 50) + '…' : text;

      // Persist notification to DB
      const notif = {
        message: `💬 ${senderName}: "${preview}"`,
        link: '/messages',
        read: false,
        createdAt: new Date(),
      };
      await User.findByIdAndUpdate(recipientId, {
        $push: {
          notifications: {
            $each: [notif],
            $position: 0,
            $slice: 20,
          },
        },
      });

      // Emit to recipient's personal room (instantly — no refresh needed)
      io.to(recipientId).emit('notification', notif);

    } catch (err) {
      console.error('Socket send-message error:', err.message);
    }
  });


  // ---------------------------------------------------------------
  // Event: disconnect
  // Fires automatically when a user closes the tab or loses network.
  // Socket.io automatically removes the socket from all rooms.
  // ---------------------------------------------------------------
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

// -----------------------------------------------------------------
// CRON JOB: Send expiry-warning notifications daily at midnight.
// Finds pending matches expiring within the next 24 hours that
// haven't been notified yet, then pushes an in-app alert to both
// the sender and receiver.
// -----------------------------------------------------------------
cron.schedule('0 0 * * *', async () => {
  console.log('[CRON] Running match expiry notification job...');
  try {
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Find pending matches expiring in the next 24 hours that haven't been notified
    const expiringMatches = await Match.find({
      status: 'pending',
      expiresAt: { $lte: in24h, $gt: now },
      expiryNotified: false,
    }).populate('sender', 'name').populate('receiver', 'name');

    for (const match of expiringMatches) {
      const pushNotif = async (userId, otherName) => {
        await User.findByIdAndUpdate(userId, {
          $push: {
            notifications: {
              $each: [{
                message: `⏳ Your swap request with ${otherName} expires in less than 24 hours!`,
                link: '/matches',
              }],
              $position: 0,
              $slice: 20,
            },
          },
        });
      };

      await pushNotif(match.sender._id, match.receiver.name);
      await pushNotif(match.receiver._id, match.sender.name);

      // Mark as notified so we don't send it again
      match.expiryNotified = true;
      await match.save();
    }

    console.log(`[CRON] Notified ${expiringMatches.length} expiring matches.`);
  } catch (err) {
    console.error('[CRON] Error in expiry notification job:', err.message);
  }
});

// -----------------------------------------------------------------
// Use server.listen instead of app.listen
// This starts BOTH the Express HTTP server AND the Socket.io server
// on the same port.
// -----------------------------------------------------------------
mongoose.connect(process.env.DB_URL)
  .then(() => {
    console.log('Connected to database');
    server.listen(PORT, () => console.log(`Server is running at ${PORT}`));
  })
  .catch((err) => {
    console.error('Database connection failed', err.name);
    process.exit(1);
  });
