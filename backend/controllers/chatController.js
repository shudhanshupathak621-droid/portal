const path = require('path');
const { pool } = require('../config/db');

// GET /api/chat/conversations - list current user's conversations with last message preview
async function listConversations(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.is_group, c.group_name,
              (SELECT message_text FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
              (SELECT COUNT(*) FROM messages m
                 LEFT JOIN message_status ms ON ms.message_id = m.id AND ms.user_id = ?
                 WHERE m.conversation_id = c.id AND m.sender_id != ? AND (ms.is_seen IS NULL OR ms.is_seen = 0)) AS unread_count
       FROM conversations c
       JOIN conversation_participants cp ON cp.conversation_id = c.id
       WHERE cp.user_id = ?
       ORDER BY last_message_at DESC`,
      [req.user.id, req.user.id, req.user.id]
    );

    // Attach participant names for each conversation
    for (const conv of rows) {
      const [participants] = await pool.query(
        `SELECT u.id, u.full_name, u.email FROM conversation_participants cp
         JOIN users u ON cp.user_id = u.id WHERE cp.conversation_id = ? AND u.id != ?`,
        [conv.id, req.user.id]
      );
      conv.participants = participants;
    }

    res.json({ success: true, conversations: rows });
  } catch (err) { next(err); }
}

// POST /api/chat/conversations - start 1:1 or group chat
async function createConversation(req, res, next) {
  try {
    const { userIds, isGroup, groupName } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'userIds array is required.' });
    }

    // For 1:1 chats, reuse existing conversation if one already exists
    if (!isGroup && userIds.length === 1) {
      const [existing] = await pool.query(
        `SELECT cp1.conversation_id FROM conversation_participants cp1
         JOIN conversation_participants cp2 ON cp1.conversation_id = cp2.conversation_id
         JOIN conversations c ON c.id = cp1.conversation_id
         WHERE cp1.user_id = ? AND cp2.user_id = ? AND c.is_group = 0`,
        [req.user.id, userIds[0]]
      );
      if (existing.length > 0) {
        return res.json({ success: true, conversationId: existing[0].conversation_id, reused: true });
      }
    }

    const [result] = await pool.query(
      `INSERT INTO conversations (is_group, group_name, created_by) VALUES (?, ?, ?)`,
      [isGroup ? 1 : 0, isGroup ? groupName : null, req.user.id]
    );
    const conversationId = result.insertId;

    const participants = [req.user.id, ...userIds];
    const values = participants.map(uid => [conversationId, uid]);
    await pool.query(`INSERT IGNORE INTO conversation_participants (conversation_id, user_id) VALUES ?`, [values]);

    res.status(201).json({ success: true, conversationId });
  } catch (err) { next(err); }
}

// GET /api/chat/conversations/:id/messages
async function getMessages(req, res, next) {
  try {
    const { id } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const [access] = await pool.query(
      `SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?`,
      [id, req.user.id]
    );
    if (access.length === 0) return res.status(403).json({ success: false, message: 'Not a participant of this conversation.' });

    const [rows] = await pool.query(
      `SELECT m.id, m.sender_id, u.full_name AS sender_name, m.message_text,
              m.file_name, m.file_path, m.file_type, m.created_at
       FROM messages m JOIN users u ON m.sender_id = u.id
       WHERE m.conversation_id = ? ORDER BY m.created_at DESC LIMIT ? OFFSET ?`,
      [id, Number(limit), offset]
    );

    // Mark as seen
    await pool.query(
      `INSERT INTO message_status (message_id, user_id, is_seen, seen_at)
       SELECT m.id, ?, 1, NOW() FROM messages m WHERE m.conversation_id = ? AND m.sender_id != ?
       ON DUPLICATE KEY UPDATE is_seen = 1, seen_at = NOW()`,
      [req.user.id, id, req.user.id]
    );

    res.json({ success: true, messages: rows.reverse() });
  } catch (err) { next(err); }
}

// GET /api/chat/search?q=...  - search messages user can access
async function searchMessages(req, res, next) {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ success: false, message: 'Search query required.' });

    const [rows] = await pool.query(
      `SELECT m.id, m.conversation_id, m.message_text, m.created_at, u.full_name AS sender_name
       FROM messages m
       JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ?
       JOIN users u ON m.sender_id = u.id
       WHERE m.message_text LIKE ?
       ORDER BY m.created_at DESC LIMIT 30`,
      [req.user.id, `%${q}%`]
    );
    res.json({ success: true, results: rows });
  } catch (err) { next(err); }
}

// GET /api/chat/files/:messageId/view
async function viewChatFile(req, res, next) {
  try {
    const { messageId } = req.params;
    const [rows] = await pool.query(`SELECT file_path, file_name FROM messages WHERE id = ?`, [messageId]);
    if (rows.length === 0 || !rows[0].file_path) return res.status(404).json({ success: false, message: 'File not found.' });
    const filePath = path.join(__dirname, '..', 'uploads', 'chat', rows[0].file_path);
    res.sendFile(filePath);
  } catch (err) { next(err); }
}

// GET /api/chat/users - list of employees to start a chat with
async function listChatUsers(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, r.name AS role
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE u.is_active = 1 AND u.id != ? ORDER BY u.full_name ASC`,
      [req.user.id]
    );
    res.json({ success: true, users: rows });
  } catch (err) { next(err); }
}

module.exports = {
  listConversations, createConversation, getMessages,
  searchMessages, viewChatFile, listChatUsers
};
