const currentUser = AuthGuard.require(['admin', 'sales', 'operations', 'claim']);
Layout.render('chat');

let socket = null;
let activeConversationId = null;
let typingTimeout = null;
let allUsers = [];

function connectSocket() {
  socket = io(window.APP_CONFIG.SOCKET_URL, { auth: { token: Api.getToken() } });

  socket.on('connect', () => socket.emit('chat:join'));

  socket.on('chat:message', (msg) => {
    if (msg.conversationId === activeConversationId) {
      appendMessage(msg);
      scrollToBottom();
      socket.emit('chat:seen', { conversationId: activeConversationId });
    }
    loadConversations(); // refresh previews/unread counts
  });

  socket.on('chat:typing', ({ conversationId, isTyping, userId }) => {
    if (conversationId === activeConversationId && userId !== currentUser.id) {
      document.getElementById('typingIndicator').textContent = isTyping ? 'Typing...' : '';
    }
  });

  socket.on('chat:seen', ({ conversationId }) => {
    if (conversationId === activeConversationId) {
      // Could mark bubbles as "seen" here; kept simple for now.
    }
  });
}

async function loadConversations() {
  try {
    const { conversations } = await Api.get('/chat/conversations');
    const list = document.getElementById('conversationList');
    if (!conversations.length) {
      list.innerHTML = `<div class="text-muted small text-center p-3">No conversations yet. Tap + to start one.</div>`;
      return;
    }
    list.innerHTML = conversations.map(c => {
      const title = c.is_group ? c.group_name : (c.participants[0]?.full_name || 'Unknown');
      return `
        <div class="chat-list-item ${c.id === activeConversationId ? 'active' : ''}" onclick="openConversation(${c.id}, '${title.replace(/'/g,"\\'")}')">
          <div class="d-flex justify-content-between">
            <span class="fw-semibold small">${title}</span>
            ${c.unread_count > 0 ? `<span class="badge bg-primary rounded-pill">${c.unread_count}</span>` : ''}
          </div>
          <div class="text-muted small text-truncate">${c.last_message || 'No messages yet'}</div>
        </div>`;
    }).join('');
  } catch (err) { UI.error(err); }
}

async function openConversation(id, title) {
  activeConversationId = id;
  document.getElementById('threadHeader').innerHTML = `<span class="fw-semibold">${title}</span>`;
  document.getElementById('messagesBox').innerHTML = UI.spinner();
  loadConversations();

  try {
    const { messages } = await Api.get(`/chat/conversations/${id}/messages`);
    document.getElementById('messagesBox').innerHTML = '';
    messages.forEach(appendMessage);
    scrollToBottom();
    socket.emit('chat:seen', { conversationId: id });
  } catch (err) { UI.error(err); }
}

function appendMessage(m) {
  const box = document.getElementById('messagesBox');
  const mine = m.sender_id === currentUser.id || m.senderId === currentUser.id;
  const senderName = m.sender_name || m.senderName || '';
  const text = m.message_text || m.text;
  const fileName = m.file_name || m.fileName;
  const fileType = m.file_type || m.fileType;
  const messageId = m.id;

  const fileHtml = fileName ? renderFilePreview(messageId, fileName, fileType) : '';

  const el = document.createElement('div');
  el.innerHTML = `
    <div class="msg-bubble ${mine ? 'msg-mine' : 'msg-theirs'}">
      ${!mine ? `<div class="fw-semibold" style="font-size:.75rem;">${escapeHtml(senderName)}</div>` : ''}
      ${text ? `<div>${escapeHtml(text)}</div>` : ''}
      ${fileHtml}
      <div class="text-end" style="font-size:.65rem; opacity:.7;">${UI.formatDate(m.created_at || m.createdAt)}</div>
    </div>`;
  box.appendChild(el.firstElementChild);
}

function renderFilePreview(messageId, fileName, fileType) {
  const url = Api.fileUrl(`/chat/files/${messageId}/view`);
  if (fileType && fileType.startsWith('image/')) {
    return `<img src="${url}" class="img-fluid rounded mt-1" style="max-height:180px;">`;
  }
  return `<a href="${url}" target="_blank" class="d-block small mt-1"><i class="bi bi-file-earmark"></i> ${fileName}</a>`;
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function scrollToBottom() {
  const box = document.getElementById('messagesBox');
  box.scrollTop = box.scrollHeight;
}

document.getElementById('messageInput').addEventListener('input', () => {
  if (!activeConversationId) return;
  socket.emit('chat:typing', { conversationId: activeConversationId, isTyping: true });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('chat:typing', { conversationId: activeConversationId, isTyping: false });
  }, 1200);
});

document.getElementById('fileInput').addEventListener('change', (e) => {
  const f = e.target.files[0];
  document.getElementById('fileNamePreview').textContent = f ? `Attached: ${f.name}` : '';
});

document.getElementById('messageForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeConversationId) return UI.toast('Select a conversation first.', 'error');

  const textInput = document.getElementById('messageInput');
  const fileInput = document.getElementById('fileInput');
  const text = textInput.value.trim();
  const file = fileInput.files[0];

  if (!text && !file) return;

  let fileMeta = {};
  try {
    if (file) {
      const fd = new FormData();
      fd.append('chatFile', file);
      const uploaded = await Api.post('/chat/upload', fd, { isForm: true });
      fileMeta = { fileName: uploaded.fileName, filePath: uploaded.filePath, fileType: uploaded.fileType };
    }

    socket.emit('chat:message', { conversationId: activeConversationId, text: text || null, ...fileMeta }, (ack) => {
      if (!ack.success) UI.toast(ack.message || 'Failed to send message.', 'error');
    });

    textInput.value = '';
    fileInput.value = '';
    document.getElementById('fileNamePreview').textContent = '';
  } catch (err) { UI.error(err); }
});

document.getElementById('chatSearchInput').addEventListener('input', UI.debounce(async (e) => {
  const q = e.target.value.trim();
  if (!q) return loadConversations();
  try {
    const { results } = await Api.get(`/chat/search?q=${encodeURIComponent(q)}`);
    const list = document.getElementById('conversationList');
    list.innerHTML = results.length
      ? results.map(r => `<div class="chat-list-item" onclick="openConversation(${r.conversation_id}, 'Conversation')"><div class="fw-semibold small">${r.sender_name}</div><div class="text-muted small text-truncate">${r.message_text}</div></div>`).join('')
      : `<div class="text-muted small text-center p-3">No messages match "${q}".</div>`;
  } catch (err) { UI.error(err); }
}));

document.getElementById('isGroupCheck').addEventListener('change', (e) => {
  document.getElementById('groupNameWrap').classList.toggle('d-none', !e.target.checked);
});

async function loadUsersForNewChat() {
  try {
    const { users } = await Api.get('/chat/users');
    allUsers = users;
    document.getElementById('userCheckboxList').innerHTML = users.map(u => `
      <div class="form-check">
        <input class="form-check-input" type="checkbox" value="${u.id}" id="u${u.id}">
        <label class="form-check-label small" for="u${u.id}">${u.full_name} <span class="text-muted">(${u.role})</span></label>
      </div>`).join('');
  } catch (err) { UI.error(err); }
}

async function startConversation() {
  const checked = Array.from(document.querySelectorAll('#userCheckboxList input:checked')).map(c => Number(c.value));
  if (!checked.length) return UI.toast('Select at least one employee.', 'error');
  const isGroup = document.getElementById('isGroupCheck').checked;
  const groupName = document.getElementById('groupNameInput').value.trim();

  try {
    const data = await Api.post('/chat/conversations', { userIds: checked, isGroup, groupName: groupName || 'Group Chat' });
    bootstrap.Modal.getInstance(document.getElementById('newChatModal')).hide();
    await loadConversations();
    const title = isGroup ? (groupName || 'Group Chat') : (allUsers.find(u => u.id === checked[0])?.full_name || 'Chat');
    openConversation(data.conversationId, title);
  } catch (err) { UI.error(err); }
}

document.getElementById('newChatModal').addEventListener('show.bs.modal', loadUsersForNewChat);

connectSocket();
loadConversations();
