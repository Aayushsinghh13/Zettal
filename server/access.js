const User = require('./models/User');
exports.blocked = (a, b) =>
  User.exists({
    $or: [
      { _id: a, blocked: b },
      { _id: b, blocked: a },
    ],
  });
