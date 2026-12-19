const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);


// ── Validation rules (exported so routes can use them as middleware) ──
exports.registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 50 }).withMessage('Name too long'),
  body('email').isEmail().withMessage('Invalid email address').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
];

exports.loginValidation = [
  body('email').isEmail().withMessage('Invalid email address').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

exports.register = async (req, res) => {
  // Surface validation errors from express-validator middleware
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }

  try {
    const { name, email, password, bio, location, skillsOffered } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      bio: bio || '',
      location: location || '',
      skillsOffered: skillsOffered || [],
    });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        bio: user.bio,
        location: user.location,
        skillsOffered: user.skillsOffered,
        avatar: user.avatar,
      },
    });
  } catch (err) {
    console.error('[register] Error:', err.message);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
};

exports.login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }

  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        bio: user.bio,
        location: user.location,
        skillsOffered: user.skillsOffered,
        avatar: user.avatar,
      },
    });
  } catch (err) {
    console.error('[login] Error:', err.message);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
};

exports.googleAuth = async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID) return res.sendStatus(503);
    const { token } = req.body;
    if (typeof token !== 'string' || !token) return res.sendStatus(400);
    const ticket = await client.verifyIdToken({ idToken: token, audience: process.env.GOOGLE_CLIENT_ID }).catch(()=>null);
    if (!ticket) return res.status(401).json({error:'Google sign-in could not be verified.'});
    const payload = ticket.getPayload();
    if (!payload.email_verified) return res.sendStatus(403);
    const { sub, email, name, picture } = payload;

    let user = await User.findOne({googleId:sub});
    if (!user) user = await User.findOne({ email });
    if (user?.googleId && user.googleId !== sub) return res.sendStatus(409);
    if (user && !user.googleId && !payload.hd && !email.endsWith('@gmail.com')) {
      return res.status(409).json({error:'Please use your existing password to sign in.'});
    }
    if (!user) {
      user = await User.create({ name, email, googleId: sub, avatar: picture });
    } else if (!user.googleId) {
      user.googleId = sub;
      if (!user.avatar) user.avatar = picture;
      await user.save();
    }

    const jwtToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.status(200).json({ token: jwtToken, user: { id: user._id, name: user.name, email: user.email, bio: user.bio, location: user.location, skillsOffered: user.skillsOffered, avatar: user.avatar } });
  } catch (err) {
    console.error('[googleAuth] Error:', err.message);
    res.status(500).json({ error: 'Google authentication failed.' });
  }
};