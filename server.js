const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 5e6
});

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Default Data & Persistence ----------
function getDefaultData() {
  return {
    serverInfo: {
      name: 'The Community',
      iconText: 'TC',
      description: 'Official single-server community hub'
    },
    roles: [
      { id: 'owner', name: 'Owner', color: '#f59e0b', position: 100, permissions: { manageRoles: true, manageMessages: true, manageChannels: true } },
      { id: 'admin', name: 'Admin', color: '#ef4444', position: 80, permissions: { manageRoles: true, manageMessages: true, manageChannels: true } },
      { id: 'mod', name: 'Moderator', color: '#3b82f6', position: 60, permissions: { manageRoles: false, manageMessages: true, manageChannels: false } },
      { id: 'vip', name: 'VIP', color: '#a855f7', position: 40, permissions: { manageRoles: false, manageMessages: false, manageChannels: false } },
      { id: 'member', name: 'Member', color: '#94a3b8', position: 10, permissions: { manageRoles: false, manageMessages: false, manageChannels: false } }
    ],
    channels: [
      { id: 'general', name: 'general', type: 'text', topic: 'Hang out and chat with everyone.' },
      { id: 'introductions', name: 'introductions', type: 'text', topic: 'Introduce yourself and show off your custom profile!' },
      { id: 'media-and-memes', name: 'media-and-memes', type: 'text', topic: 'Share memes, art, and clips.' },
      { id: 'vc-lounge', name: 'Lounge', type: 'voice', topic: 'Casual voice chat' },
      { id: 'vc-gaming', name: 'Gaming', type: 'voice', topic: 'Squad up and talk' },
      { id: 'vc-chill', name: 'Chill Zone', type: 'voice', topic: 'Relaxed voice hangout' }
    ],
    users: {},
    messages: {
      general: [],
      introductions: [],
      'media-and-memes': []
    },
    sessions: {}
  };
}

let db = getDefaultData();
if (fs.existsSync(DATA_FILE)) {
  try {
    const loaded = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    db = { ...getDefaultData(), ...loaded };
  } catch (err) {
    console.error('Failed to read data.json, starting fresh:', err.message);
  }
}

let saveTimeout = null;
function saveDB() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2), (err) => {
      if (err) console.error('Error saving data.json:', err);
    });
  }, 200);
}

// ---------- Helpers ----------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
}

function sanitizeUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatar: u.avatar,
    banner: u.banner,
    bannerColor: u.bannerColor,
    themePrimary: u.themePrimary,
    themeAccent: u.themeAccent,
    avatarEffect: u.avatarEffect,
    bio: u.bio,
    pronouns: u.pronouns,
    customStatus: u.customStatus,
    presence: u.presence,
    roles: u.roles,
    createdAt: u.createdAt
  };
}

function getAllSanitizedUsers() {
  const out = {};
  for (const [id, u] of Object.entries(db.users)) {
    out[id] = sanitizeUser(u);
  }
  return out;
}

function hasPermission(userId, perm) {
  const user = db.users[userId];
  if (!user) return false;
  if (user.roles.includes('owner')) return true;
  return user.roles.some((rid) => {
    const role = db.roles.find((r) => r.id === rid);
    return role && role.permissions && role.permissions[perm];
  });
}

// Track live sockets & voice states in memory
const onlineSockets = new Map(); // userId -> Set<socketId>
const voiceState = {}; // channelId -> { [socketId]: { socketId, userId, muted, deafened, speaking } }
const typingState = {}; // channelId -> { [userId]: displayName }

function getOnlineUserIds() {
  const ids = [];
  for (const [uid, sockets] of onlineSockets.entries()) {
    const u = db.users[uid];
    if (sockets.size > 0 && u && u.presence !== 'invisible') {
      ids.push(uid);
    }
  }
  return ids;
}

function removeSocketFromVoice(socketId) {
  let changed = false;
  let leftChannel = null;
  for (const [chId, peers] of Object.entries(voiceState)) {
    if (peers[socketId]) {
      delete peers[socketId];
      leftChannel = chId;
      changed = true;
    }
  }
  if (changed) {
    io.emit('voice:state', voiceState);
    if (leftChannel) {
      io.emit('voice:peer-left', { channelId: leftChannel, socketId });
    }
  }
}

// ---------- Auth HTTP Routes ----------
app.post('/api/register', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const displayName = String(req.body.displayName || req.body.username || '').trim().slice(0, 32);
  const password = String(req.body.password || '');

  if (username.length < 2 || username.length > 24) {
    return res.status(400).json({ error: 'Username must be 2–24 characters (letters, numbers, _ . -).' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const existing = Object.values(db.users).find((u) => u.username === username);
  if (existing) {
    return res.status(409).json({ error: 'Username is already taken.' });
  }

  const isFirstUser = Object.keys(db.users).length === 0;
  const { salt, hash } = hashPassword(password);
  const id = 'u_' + crypto.randomBytes(8).toString('hex');

  const user = {
    id,
    username,
    displayName: displayName || username,
    passwordHash: hash,
    salt,
    avatar: '',
    banner: '',
    bannerColor: '#5865f2',
    themePrimary: '#23272a',
    themeAccent: '#5865f2',
    avatarEffect: 'none',
    bio: '',
    pronouns: '',
    customStatus: '',
    presence: 'online',
    roles: isFirstUser ? ['owner', 'member'] : ['member'],
    createdAt: Date.now()
  };

  db.users[id] = user;
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = id;
  saveDB();

  const sanitized = sanitizeUser(user);
  io.emit('user:updated', sanitized);

  res.json({ token, user: sanitized });
});

app.post('/api/login', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = Object.values(db.users).find((u) => u.username === username);
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = user.id;
  saveDB();

  res.json({ token, user: sanitizeUser(user) });
});

// ---------- Socket.io Real-time Logic ----------
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const userId = token && db.sessions[token];
  if (!userId || !db.users[userId]) {
    return next(new Error('Unauthorized'));
  }
  socket.userId = userId;
  next();
});

io.on('connection', (socket) => {
  const userId = socket.userId;

  if (!onlineSockets.has(userId)) onlineSockets.set(userId, new Set());
  onlineSockets.get(userId).add(socket.id);

  // Send full initial state for the single server
  socket.emit('init', {
    me: sanitizeUser(db.users[userId]),
    serverInfo: db.serverInfo,
    channels: db.channels,
    roles: db.roles,
    users: getAllSanitizedUsers(),
    messages: db.messages,
    onlineUserIds: getOnlineUserIds(),
    voiceState
  });

  io.emit('users:online', getOnlineUserIds());

  // --- Messaging ---
  socket.on('message:send', ({ channelId, content, replyTo }) => {
    const channel = db.channels.find((c) => c.id === channelId && c.type === 'text');
    const text = String(content || '').trim().slice(0, 2000);
    if (!channel || !text) return;

    const msg = {
      id: 'm_' + crypto.randomBytes(8).toString('hex'),
      channelId,
      authorId: userId,
      content: text,
      replyTo: replyTo || null,
      reactions: {},
      createdAt: Date.now()
    };

    if (!db.messages[channelId]) db.messages[channelId] = [];
    db.messages[channelId].push(msg);
    if (db.messages[channelId].length > 300) {
      db.messages[channelId] = db.messages[channelId].slice(-300);
    }
    saveDB();

    io.emit('message:new', msg);
  });

  socket.on('message:delete', ({ channelId, messageId }) => {
    const list = db.messages[channelId];
    if (!list) return;
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const msg = list[idx];
    if (msg.authorId !== userId && !hasPermission(userId, 'manageMessages')) return;

    list.splice(idx, 1);
    saveDB();
    io.emit('message:deleted', { channelId, messageId });
  });

  socket.on('message:react', ({ channelId, messageId, emoji }) => {
    const list = db.messages[channelId];
    if (!list || !emoji) return;
    const msg = list.find((m) => m.id === messageId);
    if (!msg) return;

    const cleanEmoji = String(emoji).slice(0, 8);
    if (!msg.reactions[cleanEmoji]) msg.reactions[cleanEmoji] = [];
    const arr = msg.reactions[cleanEmoji];
    const i = arr.indexOf(userId);
    if (i === -1) arr.push(userId);
    else arr.splice(i, 1);

    if (arr.length === 0) delete msg.reactions[cleanEmoji];
    saveDB();
    io.emit('message:updated', msg);
  });

  // --- Typing Indicator ---
  socket.on('typing:start', ({ channelId }) => {
    const user = db.users[userId];
    if (!user) return;
    if (!typingState[channelId]) typingState[channelId] = {};
    typingState[channelId][userId] = user.displayName;
    socket.broadcast.emit('typing:update', { channelId, users: Object.values(typingState[channelId]) });
  });

  socket.on('typing:stop', ({ channelId }) => {
    if (typingState[channelId]) {
      delete typingState[channelId][userId];
      socket.broadcast.emit('typing:update', { channelId, users: Object.values(typingState[channelId]) });
    }
  });

  // --- Free Profile Customizations ---
  socket.on('profile:update', (updates) => {
    const user = db.users[userId];
    if (!user || !updates) return;

    const safeStr = (v, max) => String(v ?? '').trim().slice(0, max);
    const validEffects = ['none', 'neon', 'gold', 'sunset', 'ice'];
    const validPresences = ['online', 'idle', 'dnd', 'invisible'];

    if (updates.displayName !== undefined) {
      const dn = safeStr(updates.displayName, 32);
      if (dn) user.displayName = dn;
    }
    if (updates.bio !== undefined) user.bio = safeStr(updates.bio, 240);
    if (updates.pronouns !== undefined) user.pronouns = safeStr(updates.pronouns, 32);
    if (updates.customStatus !== undefined) user.customStatus = safeStr(updates.customStatus, 60);
    if (updates.avatar !== undefined) user.avatar = safeStr(updates.avatar, 350000);
    if (updates.banner !== undefined) user.banner = safeStr(updates.banner, 500000);
    if (updates.bannerColor !== undefined) user.bannerColor = safeStr(updates.bannerColor, 20);
    if (updates.themePrimary !== undefined) user.themePrimary = safeStr(updates.themePrimary, 20);
    if (updates.themeAccent !== undefined) user.themeAccent = safeStr(updates.themeAccent, 20);
    if (validEffects.includes(updates.avatarEffect)) user.avatarEffect = updates.avatarEffect;
    if (validPresences.includes(updates.presence)) user.presence = updates.presence;

    saveDB();
    io.emit('user:updated', sanitizeUser(user));
    io.emit('users:online', getOnlineUserIds());
  });

  // --- Roles & Permissions ---
  socket.on('role:create', ({ name, color, permissions }) => {
    if (!hasPermission(userId, 'manageRoles')) return;
    const cleanName = String(name || '').trim().slice(0, 24);
    if (!cleanName) return;

    const newRole = {
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      name: cleanName,
      color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#38bdf8',
      position: 50,
      permissions: {
        manageRoles: Boolean(permissions && permissions.manageRoles),
        manageMessages: Boolean(permissions && permissions.manageMessages),
        manageChannels: Boolean(permissions && permissions.manageChannels)
      }
    };

    db.roles.push(newRole);
    db.roles.sort((a, b) => b.position - a.position);
    saveDB();
    io.emit('roles:updated', db.roles);
  });

  socket.on('role:delete', ({ roleId }) => {
    if (!hasPermission(userId, 'manageRoles')) return;
    if (['owner', 'member'].includes(roleId)) return;

    db.roles = db.roles.filter((r) => r.id !== roleId);
    for (const u of Object.values(db.users)) {
      u.roles = u.roles.filter((rid) => rid !== roleId);
      if (!u.roles.includes('member')) u.roles.push('member');
    }
    saveDB();
    io.emit('roles:updated', db.roles);
    io.emit('users:updated', getAllSanitizedUsers());
  });

  socket.on('user:set-roles', ({ targetUserId, roles }) => {
    if (!hasPermission(userId, 'manageRoles')) return;
    const target = db.users[targetUserId];
    if (!target || !Array.isArray(roles)) return;

    const callerIsOwner = db.users[userId].roles.includes('owner');
    const validIds = new Set(db.roles.map((r) => r.id));
    let nextRoles = roles.filter((rid) => validIds.has(rid));

    // Protect owner role so non-owners cannot grant or strip it
    if (!callerIsOwner) {
      const hadOwner = target.roles.includes('owner');
      nextRoles = nextRoles.filter((r) => r !== 'owner');
      if (hadOwner) nextRoles.push('owner');
    }
    if (!nextRoles.includes('member')) nextRoles.push('member');

    target.roles = [...new Set(nextRoles)];
    saveDB();
    io.emit('user:updated', sanitizeUser(target));
  });

  // --- Channels (inside this single server only) ---
  socket.on('channel:create', ({ name, type, topic }) => {
    if (!hasPermission(userId, 'manageChannels')) return;
    const cleanType = type === 'voice' ? 'voice' : 'text';
    const cleanName = String(name || '').trim().slice(0, 30);
    if (!cleanName) return;

    const finalName = cleanType === 'text'
      ? cleanName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '')
      : cleanName;
    if (!finalName) return;

    const ch = {
      id: (cleanType === 'voice' ? 'vc_' : 'ch_') + crypto.randomBytes(4).toString('hex'),
      name: finalName,
      type: cleanType,
      topic: String(topic || '').trim().slice(0, 120)
    };
    db.channels.push(ch);
    if (cleanType === 'text') db.messages[ch.id] = [];
    saveDB();
    io.emit('channels:updated', db.channels);
  });

  // --- Voice Channels & WebRTC Signaling ---
  socket.on('voice:join', ({ channelId }) => {
    const ch = db.channels.find((c) => c.id === channelId && c.type === 'voice');
    if (!ch) return;

    removeSocketFromVoice(socket.id);

    if (!voiceState[channelId]) voiceState[channelId] = {};
    const existingPeers = Object.keys(voiceState[channelId]);

    voiceState[channelId][socket.id] = {
      socketId: socket.id,
      userId,
      muted: false,
      deafened: false,
      speaking: false
    };

    socket.emit('voice:existing-peers', { channelId, peers: existingPeers });
    io.emit('voice:state', voiceState);
  });

  socket.on('voice:leave', () => {
    removeSocketFromVoice(socket.id);
  });

  socket.on('voice:signal', ({ to, signal }) => {
    io.to(to).emit('voice:signal', { from: socket.id, signal });
  });

  socket.on('voice:status', ({ muted, deafened, speaking }) => {
    let changed = false;
    for (const peers of Object.values(voiceState)) {
      if (peers[socket.id]) {
        if (muted !== undefined) peers[socket.id].muted = Boolean(muted);
        if (deafened !== undefined) peers[socket.id].deafened = Boolean(deafened);
        if (speaking !== undefined) peers[socket.id].speaking = Boolean(speaking);
        changed = true;
      }
    }
    if (changed) io.emit('voice:state', voiceState);
  });

  socket.on('disconnect', () => {
    const set = onlineSockets.get(userId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) onlineSockets.delete(userId);
    }
    removeSocketFromVoice(socket.id);
    for (const chId of Object.keys(typingState)) {
      if (typingState[chId][userId]) {
        delete typingState[chId][userId];
        io.emit('typing:update', { channelId: chId, users: Object.values(typingState[chId]) });
      }
    }
    io.emit('users:online', getOnlineUserIds());
  });
});

server.listen(PORT, () => {
  console.log(`Community Hub running at http://localhost:${PORT}`);
});
