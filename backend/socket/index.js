const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { attachIO } = require('../utils/notify');

// Tracks which user IDs currently have an active socket connection (online status)
const onlineUsers = new Map(); // userId -> Set of socket ids

function initSocket(io) {
  attachIO(io);

  // Authenticate socket connections using the same JWT as the REST API
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication token missing.'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token.'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;

    socket.join(`user:${userId}`);

    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);

    io.emit('presence:update', { userId, online: true });

    // Join all conversation rooms this user belongs to
    socket.on('chat:join', async () => {
      try {
        const [rows] = await pool.query(
          `SELECT conversation_id FROM conversation_participants WHERE user_id = ?`, [userId]
        );
        rows.forEach(r => socket.join(`conversation:${r.conversation_id}`));
      } catch (err) {
        console.error('[Socket] chat:join error:', err.message);
      }
    });

    // Send a text (and/or file already-uploaded) message
    socket.on('chat:message', async (data, ack) => {
      try {
        const { conversationId, text, fileName, filePath, fileType } = data;

        const [access] = await pool.query(
          `SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?`,
          [conversationId, userId]
        );
        if (access.length === 0) {
          return ack && ack({ success: false, message: 'Not a participant of this conversation.' });
        }

        const [result] = await pool.query(
          `INSERT INTO messages (conversation_id, sender_id, message_text, file_name, file_path, file_type)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [conversationId, userId, text || null, fileName || null, filePath || null, fileType || null]
        );

        const [senderRows] = await pool.query(`SELECT full_name FROM users WHERE id = ?`, [userId]);

        const message = {
          id: result.insertId,
          conversationId,
          senderId: userId,
          senderName: senderRows[0]?.full_name,
          text: text || null,
          fileName: fileName || null,
          filePath: filePath || null,
          fileType: fileType || null,
          createdAt: new Date().toISOString()
        };

        io.to(`conversation:${conversationId}`).emit('chat:message', message);

        // Push a lightweight notification to participants who aren't in this room right now
        const [participants] = await pool.query(
          `SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND user_id != ?`,
          [conversationId, userId]
        );
        for (const p of participants) {
          io.to(`user:${p.user_id}`).emit('notification:new', {
            type: 'chat_message',
            title: `New message from ${senderRows[0]?.full_name}`,
            message: text || 'Sent a file',
            referenceType: 'message',
            referenceId: conversationId,
            createdAt: new Date().toISOString()
          });
        }

        ack && ack({ success: true, message });
      } catch (err) {
        console.error('[Socket] chat:message error:', err.message);
        ack && ack({ success: false, message: 'Failed to send message.' });
      }
    });

    // Typing indicator
    socket.on('chat:typing', ({ conversationId, isTyping }) => {
      socket.to(`conversation:${conversationId}`).emit('chat:typing', { conversationId, userId, isTyping });
    });

    // Explicit "seen" event (in addition to the REST getMessages auto-mark-seen)
    socket.on('chat:seen', async ({ conversationId }) => {
      try {
        await pool.query(
          `INSERT INTO message_status (message_id, user_id, is_seen, seen_at)
           SELECT m.id, ?, 1, NOW() FROM messages m WHERE m.conversation_id = ? AND m.sender_id != ?
           ON DUPLICATE KEY UPDATE is_seen = 1, seen_at = NOW()`,
          [userId, conversationId, userId]
        );
        socket.to(`conversation:${conversationId}`).emit('chat:seen', { conversationId, userId });
      } catch (err) {
        console.error('[Socket] chat:seen error:', err.message);
      }
    });

    socket.on('disconnect', () => {
      const set = onlineUsers.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineUsers.delete(userId);
          io.emit('presence:update', { userId, online: false });
        }
      }
    });
  });
}

module.exports = { initSocket, onlineUsers };
