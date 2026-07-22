const { pool } = require('../config/db');

let ioInstance = null;
function attachIO(io) {
  ioInstance = io;
}

/**
 * Creates a notification row for a user and pushes it in real-time
 * over socket.io if the user is connected (room = `user:<id>`).
 */
async function notifyUser(userId, { type, title, message, referenceType = null, referenceId = null }) {
  const [result] = await pool.query(
    `INSERT INTO notifications (user_id, type, title, message, reference_type, reference_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, type, title, message, referenceType, referenceId]
  );

  const payload = {
    id: result.insertId,
    userId, type, title, message,
    referenceType, referenceId,
    isRead: false,
    createdAt: new Date().toISOString()
  };

  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit('notification:new', payload);
  }

  return payload;
}

module.exports = { attachIO, notifyUser };
