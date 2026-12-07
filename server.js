const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 10e6 // Allows up to ~8MB media & custom decoration uploads
});

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Default Data & Persistence ----------
function makeInviteCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function createServerObject({ name, ownerId, iconColor }) {
  const id = 'srv_' + crypto.randomBytes(5).toString('hex');
  const chGeneral = 'ch_' + crypto.randomBytes(4).toString('hex');
  const chMedia = 'ch_' + crypto.randomBytes(4).toString('hex');
  const vcLounge = 'vc_' + crypto.randomBytes(4).toString('hex');
  const vcChill = 'vc_' + crypto.randomBytes(4).toString('hex');

  return {
    id,
    name: String(name || 'New Server').trim().slice(0, 32),
    iconText: String(name || 'NS').trim().slice(0, 2).toUpperCase(),
    iconColor: /^#[0-9a-fA-F]{6}$/.test(iconColor) ? iconColor : '#6366f1',
    ownerId,
    inviteCode: makeInviteCode(),
    members: ownerId ? [ownerId] : [],
    bannedIds: [],
    mutedIds: [],
    roles: [
      { id: 'owner', name: 'Owner', color: '#fbbf24', position: 100, permissions: { manageRoles: true, manageMessages: true, manageChannels: true, moderateUsers: true } },
      { id: 'admin', name: 'Admin', color: '#f87171', position: 80, permissions: { manageRoles: true, manageMessages: true, manageChannels: true, moderateUsers: true } },
      { id: 'mod', name: 'Moderator', color: '#60a5fa', position: 60, permissions: { manageRoles: false, manageMessages: true, manageChannels: false, moderateUsers: true } },
      { id: 'member', name: 'Member', color: '#94a3b8', position: 10, permissions: { manageRoles: false, manageMessages: false, manageChannels: false, moderateUsers: false } }
    ],
    memberRoles: ownerId ? { [ownerId]: ['owner', 'member'] } : {},
    channels: [
      { id: chGeneral, name: 'general', type: 'text', topic: 'Cozy general hangout chat' },
      { id: chMedia, name: 'media-lounge', type: 'text', topic: 'Share photos & videos (NSFW auto-blurred)' },
      { id: vcLounge, name: 'Lounge', type: 'voice', topic: 'Hang out in voice' },
      { id: vcChill, name: 'Late Night Chill', type: 'voice', topic: 'Relaxed voice room' }
    ],
    messages: {
      [chGeneral]: [],
      [chMedia]: []
    }
  };
}

function getDefaultData() {
  return {
    users: {},
    servers: {},
    sessions: {},
    platformBans: []
  };
}

let db = getDefaultData();
if (fs.existsSync(DATA_FILE)) {
  try {
    const loaded = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    db = { ...getDefaultData(), ...loaded };
  } catch (err) {
    console.error('Failed to read data.json:', err.message);
  }
}

let saveTimeout = null;
function saveDB() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2), (err) => {
      if (err) console.error('Save error:', err);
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
    decorationId: u.decorationId || 'none',
    customDecoration: u.customDecoration || '',
    bio: u.bio,
    pronouns: u.pronouns,
    customStatus: u.customStatus,
    presence: u.presence,
    isPlatformOwner: Boolean(u.isPlatformOwner),
    platformMuted: Boolean(u.platformMuted),
    serverMuted: Boolean(u.serverMuted),
    serverDeafened: Boolean(u.serverDeafened),
    friends: u.friends || [],
    friendRequestsSent: u.friendRequestsSent || [],
    friendRequestsReceived: u.friendRequestsReceived || [],
    blockedUsers: u.blockedUsers || [],
    followers: u.followers || [],
    following: u.following || [],
    followerCount: (u.baseFollowers || 0) + (u.followers ? u.followers.length : 0),
    profileViews: u.profileViews || 0,
    createdAt: u.createdAt
  };
}

function getAllPublicUsers() {
  const out = {};
  for (const [id, u] of Object.entries(db.users)) {
    out[id] = sanitizeUser(u);
  }
  return out;
}

function formatServerForClient(srv) {
  return {
    ...srv,
    memberCount: srv.members.length
  };
}

function getServersForUser(userId) {
  const u = db.users[userId];
  const out = {};
  for (const [sid, srv] of Object.entries(db.servers)) {
    if (srv.members.includes(userId) || (u && u.isPlatformOwner)) {
      out[sid] = formatServerForClient(srv);
    }
  }
  return out;
}

function hasServerPerm(serverId, userId, perm) {
  const u = db.users[userId];
  if (u && u.isPlatformOwner) return true;
  const srv = db.servers[serverId];
  if (!srv) return false;
  if (srv.ownerId === userId) return true;
  const rids = srv.memberRoles[userId] || [];
  return rids.some((rid) => {
    const r = srv.roles.find((x) => x.id === rid);
    return r && r.permissions && r.permissions[perm];
  });
}

// Live memory maps
const onlineSockets = new Map(); // userId -> Set<socketId>
const voiceState = {}; // channelId -> { [socketId]: { socketId, userId, serverId, muted, deafened, serverMuted, serverDeafened, speaking } }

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

function emitToUser(userId, event, payload) {
  const set = onlineSockets.get(userId);
  if (!set) return;
  for (const sid of set) {
    io.to(sid).emit(event, payload);
  }
}

function emitServerUpdate(serverId) {
  const srv = db.servers[serverId];
  if (!srv) return;
  const formatted = formatServerForClient(srv);
  for (const uid of Object.keys(db.users)) {
    const u = db.users[uid];
    if (srv.members.includes(uid) || u.isPlatformOwner) {
      emitToUser(uid, 'server:updated', formatted);
    }
  }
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
    if (leftChannel) io.emit('voice:peer-left', { channelId: leftChannel, socketId });
  }
}

// ---------- HTTP Auth & Invite Preview ----------
app.post('/api/register', (req, res) => {
  const rawUsername = String(req.body.username || '').trim().toLowerCase();
  const username = rawUsername.replace(/[^a-z0-9_.-]/g, '');
  const letterCount = (username.match(/[a-z]/g) || []).length;
  const displayName = String(req.body.displayName || username).trim().slice(0, 32);
  const password = String(req.body.password || '');

  if (username.length < 2 || username.length > 24 || letterCount < 2) {
    return res.status(400).json({ error: 'Username must be 2–24 chars and contain at least 2 letters.' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }
  if (Object.values(db.users).some((u) => u.username === username)) {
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
    bannerColor: '#6366f1',
    themePrimary: '#1e2030',
    themeAccent: '#6366f1',
    decorationId: isFirstUser ? 'dec_57' : 'none',
    customDecoration: '',
    bio: isFirstUser ? 'Platform Owner & Creator' : '',
    pronouns: '',
    customStatus: '',
    presence: 'online',
    isPlatformOwner: isFirstUser,
    platformMuted: false,
    serverMuted: false,
    serverDeafened: false,
    friends: [],
    friendRequestsSent: [],
    friendRequestsReceived: [],
    blockedUsers: [],
    followers: [],
    following: [],
    baseFollowers: isFirstUser ? 432000 : 0, // Owner starts with 432,000 followers!
    profileViews: 0,
    createdAt: Date.now()
  };

  db.users[id] = user;

  // Create default Hub server when first user registers
  if (isFirstUser && Object.keys(db.servers).length === 0) {
    const starter = createServerObject({ name: 'Cozy Hub', ownerId: id, iconColor: '#6366f1' });
    db.servers[starter.id] = starter;
  } else {
    // Auto-join the very first starter server if it exists (optional cozy onboarding)
    const firstSrv = Object.values(db.servers)[0];
    if (firstSrv && !firstSrv.bannedIds.includes(id) && !firstSrv.members.includes(id)) {
      firstSrv.members.push(id);
      firstSrv.memberRoles[id] = ['member'];
      emitServerUpdate(firstSrv.id);
    }
  }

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
  if (db.platformBans.includes(user.id)) {
    return res.status(403).json({ error: 'This account has been banned by the Platform Owner.' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = user.id;
  saveDB();
  res.json({ token, user: sanitizeUser(user) });
});

app.get('/api/invite/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const srv = Object.values(db.servers).find((s) => s.inviteCode === code);
  if (!srv) return res.status(404).json({ error: 'Invite link not found or expired.' });
  res.json({ id: srv.id, name: srv.name, iconText: srv.iconText, iconColor: srv.iconColor, memberCount: srv.members.length });
});

// ---------- Socket.io ----------
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const userId = token && db.sessions[token];
  if (!userId || !db.users[userId] || db.platformBans.includes(userId)) {
    return next(new Error('Unauthorized'));
  }
  socket.userId = userId;
  next();
});

io.on('connection', (socket) => {
  const userId = socket.userId;
  if (!onlineSockets.has(userId)) onlineSockets.set(userId, new Set());
  onlineSockets.get(userId).add(socket.id);

  socket.emit('init', {
    me: sanitizeUser(db.users[userId]),
    users: getAllPublicUsers(),
    servers: getServersForUser(userId),
    onlineUserIds: getOnlineUserIds(),
    voiceState,
    platformBans: db.users[userId].isPlatformOwner ? db.platformBans : []
  });

  io.emit('users:online', getOnlineUserIds());

  // --- Servers & Invites ---
  socket.on('server:create', ({ name, iconColor }, cb) => {
    const clean = String(name || '').trim().slice(0, 32);
    if (clean.length < 2) return cb && cb({ error: 'Server name must be at least 2 characters.' });

    const srv = createServerObject({ name: clean, ownerId: userId, iconColor });
    db.servers[srv.id] = srv;
    saveDB();
    emitServerUpdate(srv.id);
    cb && cb({ server: formatServerForClient(srv) });
  });

  socket.on('server:join-invite', ({ code }, cb) => {
    const raw = String(code || '').trim();
    const extracted = (raw.includes('invite=') ? raw.split('invite=').pop() : raw.split('/').pop()).trim().toUpperCase();
    const srv = Object.values(db.servers).find((s) => s.inviteCode === extracted);
    if (!srv) return cb && cb({ error: 'Invalid invite code or link.' });
    if (srv.bannedIds.includes(userId) && !db.users[userId].isPlatformOwner) {
      return cb && cb({ error: 'You are banned from this server.' });
    }
    if (!srv.members.includes(userId)) {
      srv.members.push(userId);
      srv.memberRoles[userId] = ['member'];
      saveDB();
    }
    emitServerUpdate(srv.id);
    cb && cb({ server: formatServerForClient(srv) });
  });

  socket.on('server:regen-invite', ({ serverId }) => {
    if (!hasServerPerm(serverId, userId, 'manageChannels')) return;
    const srv = db.servers[serverId];
    if (!srv) return;
    srv.inviteCode = makeInviteCode();
    saveDB();
    emitServerUpdate(serverId);
  });

  socket.on('channel:create', ({ serverId, name, type, topic }) => {
    if (!hasServerPerm(serverId, userId, 'manageChannels')) return;
    const srv = db.servers[serverId];
    if (!srv) return;
    const cleanType = type === 'voice' ? 'voice' : 'text';
    const cleanName = String(name || '').trim().slice(0, 30);
    if (!cleanName) return;
    const finalName = cleanType === 'text' ? cleanName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '') : cleanName;
    if (!finalName) return;

    const ch = {
      id: (cleanType === 'voice' ? 'vc_' : 'ch_') + crypto.randomBytes(4).toString('hex'),
      name: finalName,
      type: cleanType,
      topic: String(topic || '').trim().slice(0, 120)
    };
    srv.channels.push(ch);
    if (cleanType === 'text') srv.messages[ch.id] = [];
    saveDB();
    emitServerUpdate(serverId);
  });

  // --- Messaging & Media (with NSFW flag) ---
  socket.on('message:send', ({ serverId, channelId, content, media, replyTo }) => {
    const srv = db.servers[serverId];
    const sender = db.users[userId];
    if (!srv || !sender) return;
    if (!srv.members.includes(userId) && !sender.isPlatformOwner) return;
    if (sender.platformMuted || (srv.mutedIds.includes(userId) && !sender.isPlatformOwner)) return;

    const ch = srv.channels.find((c) => c.id === channelId && c.type === 'text');
    const text = String(content || '').trim().slice(0, 2000);
    const hasMedia = media && typeof media.dataUrl === 'string' && media.dataUrl.startsWith('data:');
    if (!ch || (!text && !hasMedia)) return;

    let cleanMedia = null;
    if (hasMedia && media.dataUrl.length <= 7500000) {
      cleanMedia = {
        type: media.type === 'video' ? 'video' : 'image',
        dataUrl: media.dataUrl,
        isNsfw: Boolean(media.isNsfw)
      };
    }

    const msg = {
      id: 'm_' + crypto.randomBytes(8).toString('hex'),
      serverId,
      channelId,
      authorId: userId,
      content: text,
      media: cleanMedia,
      replyTo: replyTo || null,
      reactions: {},
      createdAt: Date.now()
    };

    if (!srv.messages[channelId]) srv.messages[channelId] = [];
    srv.messages[channelId].push(msg);
    if (srv.messages[channelId].length > 100) {
      srv.messages[channelId] = srv.messages[channelId].slice(-100);
    }
    saveDB();

    for (const uid of Object.keys(db.users)) {
      if (srv.members.includes(uid) || db.users[uid].isPlatformOwner) {
        emitToUser(uid, 'message:new', msg);
      }
    }
  });

  socket.on('message:delete', ({ serverId, channelId, messageId }) => {
    const srv = db.servers[serverId];
    if (!srv || !srv.messages[channelId]) return;
    const idx = srv.messages[channelId].findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const msg = srv.messages[channelId][idx];
    if (msg.authorId !== userId && !hasServerPerm(serverId, userId, 'manageMessages')) return;

    srv.messages[channelId].splice(idx, 1);
    saveDB();
    for (const uid of Object.keys(db.users)) {
      if (srv.members.includes(uid) || db.users[uid].isPlatformOwner) {
        emitToUser(uid, 'message:deleted', { serverId, channelId, messageId });
      }
    }
  });

  socket.on('message:react', ({ serverId, channelId, messageId, emoji }) => {
    const srv = db.servers[serverId];
    if (!srv || !srv.messages[channelId] || !emoji) return;
    const msg = srv.messages[channelId].find((m) => m.id === messageId);
    if (!msg) return;

    const clean = String(emoji).slice(0, 8);
    if (!msg.reactions[clean]) msg.reactions[clean] = [];
    const i = msg.reactions[clean].indexOf(userId);
    if (i === -1) msg.reactions[clean].push(userId);
    else msg.reactions[clean].splice(i, 1);
    if (msg.reactions[clean].length === 0) delete msg.reactions[clean];

    saveDB();
    for (const uid of Object.keys(db.users)) {
      if (srv.members.includes(uid) || db.users[uid].isPlatformOwner) {
        emitToUser(uid, 'message:updated', msg);
      }
    }
  });

  // --- Roles ---
  socket.on('role:create', ({ serverId, name, color, permissions }) => {
    if (!hasServerPerm(serverId, userId, 'manageRoles')) return;
    const srv = db.servers[serverId];
    const cleanName = String(name || '').trim().slice(0, 24);
    if (!srv || !cleanName) return;

    srv.roles.push({
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      name: cleanName,
      color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#38bdf8',
      position: 50,
      permissions: {
        manageRoles: Boolean(permissions && permissions.manageRoles),
        manageMessages: Boolean(permissions && permissions.manageMessages),
        manageChannels: Boolean(permissions && permissions.manageChannels),
        moderateUsers: Boolean(permissions && permissions.moderateUsers)
      }
    });
    srv.roles.sort((a, b) => b.position - a.position);
    saveDB();
    emitServerUpdate(serverId);
  });

  socket.on('role:delete', ({ serverId, roleId }) => {
    if (!hasServerPerm(serverId, userId, 'manageRoles')) return;
    const srv = db.servers[serverId];
    if (!srv || ['owner', 'member'].includes(roleId)) return;
    srv.roles = srv.roles.filter((r) => r.id !== roleId);
    for (const uid of Object.keys(srv.memberRoles)) {
      srv.memberRoles[uid] = srv.memberRoles[uid].filter((rid) => rid !== roleId);
      if (!srv.memberRoles[uid].includes('member')) srv.memberRoles[uid].push('member');
    }
    saveDB();
    emitServerUpdate(serverId);
  });

  socket.on('user:set-roles', ({ serverId, targetUserId, roles }) => {
    if (!hasServerPerm(serverId, userId, 'manageRoles')) return;
    const srv = db.servers[serverId];
    if (!srv || !Array.isArray(roles)) return;
    const valid = new Set(srv.roles.map((r) => r.id));
    let next = roles.filter((r) => valid.has(r));
    if (srv.ownerId === targetUserId && !next.includes('owner')) next.push('owner');
    if (srv.ownerId !== targetUserId && !db.users[userId].isPlatformOwner) {
      next = next.filter((r) => r !== 'owner');
    }
    if (!next.includes('member')) next.push('member');
    srv.memberRoles[targetUserId] = [...new Set(next)];
    saveDB();
    emitServerUpdate(serverId);
  });

  // --- Profile Customizations, Views & Follows ---
  socket.on('profile:update', (updates) => {
    const u = db.users[userId];
    if (!u || !updates) return;
    const s = (v, m) => String(v ?? '').trim().slice(0, m);

    if (updates.displayName !== undefined) {
      const dn = s(updates.displayName, 32);
      if (dn) u.displayName = dn;
    }
    if (updates.bio !== undefined) u.bio = s(updates.bio, 240);
    if (updates.pronouns !== undefined) u.pronouns = s(updates.pronouns, 32);
    if (updates.customStatus !== undefined) u.customStatus = s(updates.customStatus, 60);
    if (updates.avatar !== undefined) u.avatar = s(updates.avatar, 450000);
    if (updates.banner !== undefined) u.banner = s(updates.banner, 650000);
    if (updates.bannerColor !== undefined) u.bannerColor = s(updates.bannerColor, 20);
    if (updates.themePrimary !== undefined) u.themePrimary = s(updates.themePrimary, 20);
    if (updates.themeAccent !== undefined) u.themeAccent = s(updates.themeAccent, 20);
    if (updates.decorationId !== undefined) u.decorationId = s(updates.decorationId, 20);
    if (updates.customDecoration !== undefined) u.customDecoration = s(updates.customDecoration, 450000);
    if (['online', 'idle', 'dnd', 'invisible'].includes(updates.presence)) u.presence = updates.presence;

    saveDB();
    io.emit('user:updated', sanitizeUser(u));
    io.emit('users:online', getOnlineUserIds());
  });

  socket.on('profile:view', ({ targetUserId }) => {
    const target = db.users[targetUserId];
    if (!target || targetUserId === userId) return;
    target.profileViews = (target.profileViews || 0) + 1;
    saveDB();
    io.emit('user:updated', sanitizeUser(target));
  });

  socket.on('profile:follow', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me || !target || targetUserId === userId) return;

    if (!target.followers) target.followers = [];
    if (!me.following) me.following = [];

    const idx = target.followers.indexOf(userId);
    if (idx === -1) {
      target.followers.push(userId);
      if (!me.following.includes(targetUserId)) me.following.push(targetUserId);
    } else {
      target.followers.splice(idx, 1);
      me.following = me.following.filter((id) => id !== targetUserId);
    }
    saveDB();
    io.emit('user:updated', sanitizeUser(target));
    io.emit('user:updated', sanitizeUser(me));
  });

  // --- Friends & Blocking System ---
  socket.on('friend:send', ({ targetUserId, username }, cb) => {
    const me = db.users[userId];
    const target = targetUserId
      ? db.users[targetUserId]
      : Object.values(db.users).find((u) => u.username === String(username || '').trim().toLowerCase());

    if (!me || !target) return cb && cb({ error: 'User not found.' });
    if (target.id === userId) return cb && cb({ error: 'You cannot add yourself.' });
    if (me.blockedUsers.includes(target.id) || target.blockedUsers.includes(userId)) {
      return cb && cb({ error: 'Cannot send friend request to a blocked user.' });
    }
    if (me.friends.includes(target.id)) return cb && cb({ error: 'Already friends!' });
    if (me.friendRequestsSent.includes(target.id)) return cb && cb({ error: 'Friend request already sent.' });

    // If they already sent us one, auto-accept!
    if (me.friendRequestsReceived.includes(target.id)) {
      me.friendRequestsReceived = me.friendRequestsReceived.filter((id) => id !== target.id);
      target.friendRequestsSent = target.friendRequestsSent.filter((id) => id !== userId);
      me.friends.push(target.id);
      target.friends.push(userId);
    } else {
      me.friendRequestsSent.push(target.id);
      target.friendRequestsReceived.push(userId);
    }

    saveDB();
    io.emit('user:updated', sanitizeUser(me));
    io.emit('user:updated', sanitizeUser(target));
    cb && cb({ ok: true });
  });

  socket.on('friend:accept', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me || !target) return;
    me.friendRequestsReceived = me.friendRequestsReceived.filter((id) => id !== targetUserId);
    target.friendRequestsSent = target.friendRequestsSent.filter((id) => id !== userId);
    if (!me.friends.includes(targetUserId)) me.friends.push(targetUserId);
    if (!target.friends.includes(userId)) target.friends.push(userId);
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
    io.emit('user:updated', sanitizeUser(target));
  });

  socket.on('friend:decline', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me) return;
    me.friendRequestsReceived = me.friendRequestsReceived.filter((id) => id !== targetUserId);
    if (target) target.friendRequestsSent = target.friendRequestsSent.filter((id) => id !== userId);
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
    if (target) io.emit('user:updated', sanitizeUser(target));
  });

  socket.on('friend:cancel', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me) return;
    me.friendRequestsSent = me.friendRequestsSent.filter((id) => id !== targetUserId);
    if (target) target.friendRequestsReceived = target.friendRequestsReceived.filter((id) => id !== userId);
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
    if (target) io.emit('user:updated', sanitizeUser(target));
  });

  socket.on('friend:remove', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me) return;
    me.friends = me.friends.filter((id) => id !== targetUserId);
    if (target) target.friends = target.friends.filter((id) => id !== userId);
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
    if (target) io.emit('user:updated', sanitizeUser(target));
  });

  socket.on('user:block', ({ targetUserId }) => {
    const me = db.users[userId];
    const target = db.users[targetUserId];
    if (!me || targetUserId === userId) return;
    if (!me.blockedUsers.includes(targetUserId)) me.blockedUsers.push(targetUserId);
    me.friends = me.friends.filter((id) => id !== targetUserId);
    me.friendRequestsSent = me.friendRequestsSent.filter((id) => id !== targetUserId);
    me.friendRequestsReceived = me.friendRequestsReceived.filter((id) => id !== targetUserId);
    if (target) {
      target.friends = target.friends.filter((id) => id !== userId);
      target.friendRequestsSent = target.friendRequestsSent.filter((id) => id !== userId);
      target.friendRequestsReceived = target.friendRequestsReceived.filter((id) => id !== userId);
      io.emit('user:updated', sanitizeUser(target));
    }
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
  });

  socket.on('user:unblock', ({ targetUserId }) => {
    const me = db.users[userId];
    if (!me) return;
    me.blockedUsers = me.blockedUsers.filter((id) => id !== targetUserId);
    saveDB();
    io.emit('user:updated', sanitizeUser(me));
  });

  // --- Moderation & Platform Owner God-Mode Panel ---
  socket.on('mod:action', ({ action, serverId, targetUserId }) => {
    const actor = db.users[userId];
    const target = db.users[targetUserId];
    if (!actor || !target) return;
    if (target.isPlatformOwner && !actor.isPlatformOwner) return;

    const isOwner = actor.isPlatformOwner;
    const canServerMod = serverId && hasServerPerm(serverId, userId, 'moderateUsers');

    if (action === 'server-kick' && (isOwner || canServerMod)) {
      const srv = db.servers[serverId];
      if (!srv || targetUserId === srv.ownerId) return;
      srv.members = srv.members.filter((id) => id !== targetUserId);
      delete srv.memberRoles[targetUserId];
      emitToUser(targetUserId, 'server:removed', { serverId, reason: 'Kicked from server' });
      emitServerUpdate(serverId);
    } else if (action === 'server-ban' && (isOwner || canServerMod)) {
      const srv = db.servers[serverId];
      if (!srv || targetUserId === srv.ownerId) return;
      srv.members = srv.members.filter((id) => id !== targetUserId);
      delete srv.memberRoles[targetUserId];
      if (!srv.bannedIds.includes(targetUserId)) srv.bannedIds.push(targetUserId);
      emitToUser(targetUserId, 'server:removed', { serverId, reason: 'Banned from server' });
      emitServerUpdate(serverId);
    } else if (action === 'server-text-mute' && (isOwner || canServerMod)) {
      const srv = db.servers[serverId];
      if (!srv) return;
      const i = srv.mutedIds.indexOf(targetUserId);
      if (i === -1) srv.mutedIds.push(targetUserId);
      else srv.mutedIds.splice(i, 1);
      emitServerUpdate(serverId);
    } else if (action === 'voice-server-mute' && (isOwner || canServerMod)) {
      target.serverMuted = !target.serverMuted;
      for (const peers of Object.values(voiceState)) {
        for (const p of Object.values(peers)) {
          if (p.userId === targetUserId) p.serverMuted = target.serverMuted;
        }
      }
      io.emit('user:updated', sanitizeUser(target));
      io.emit('voice:state', voiceState);
    } else if (action === 'voice-server-deafen' && (isOwner || canServerMod)) {
      target.serverDeafened = !target.serverDeafened;
      for (const peers of Object.values(voiceState)) {
        for (const p of Object.values(peers)) {
          if (p.userId === targetUserId) p.serverDeafened = target.serverDeafened;
        }
      }
      io.emit('user:updated', sanitizeUser(target));
      io.emit('voice:state', voiceState);
    } else if (action === 'platform-mute' && isOwner) {
      target.platformMuted = !target.platformMuted;
      io.emit('user:updated', sanitizeUser(target));
    } else if (action === 'platform-kick' && isOwner) {
      const socks = onlineSockets.get(targetUserId);
      if (socks) {
        for (const sid of socks) {
          io.to(sid).emit('force:disconnect', { reason: 'Kicked by Platform Owner.' });
          const sObj = io.sockets.sockets.get(sid);
          if (sObj) sObj.disconnect(true);
        }
      }
    } else if (action === 'platform-ban' && isOwner && !target.isPlatformOwner) {
      if (!db.platformBans.includes(targetUserId)) db.platformBans.push(targetUserId);
      for (const [tok, uid] of Object.entries(db.sessions)) {
        if (uid === targetUserId) delete db.sessions[tok];
      }
      const socks = onlineSockets.get(targetUserId);
      if (socks) {
        for (const sid of socks) {
          io.to(sid).emit('force:disconnect', { reason: 'Banned by Platform Owner.' });
          const sObj = io.sockets.sockets.get(sid);
          if (sObj) sObj.disconnect(true);
        }
      }
      emitToUser(userId, 'owner:bans-updated', db.platformBans);
    } else if (action === 'platform-unban' && isOwner) {
      db.platformBans = db.platformBans.filter((id) => id !== targetUserId);
      emitToUser(userId, 'owner:bans-updated', db.platformBans);
    } else if (action === 'delete-server' && isOwner) {
      if (db.servers[serverId]) {
        delete db.servers[serverId];
        io.emit('server:removed', { serverId, reason: 'Deleted by Platform Owner' });
      }
    }
    saveDB();
  });

  // --- Voice Channels (WebRTC Signaling) ---
  socket.on('voice:join', ({ serverId, channelId }) => {
    const srv = db.servers[serverId];
    const u = db.users[userId];
    if (!srv || !u) return;
    const ch = srv.channels.find((c) => c.id === channelId && c.type === 'voice');
    if (!ch) return;

    removeSocketFromVoice(socket.id);
    if (!voiceState[channelId]) voiceState[channelId] = {};
    const existingPeers = Object.keys(voiceState[channelId]);

    voiceState[channelId][socket.id] = {
      socketId: socket.id,
      userId,
      serverId,
      muted: false,
      deafened: false,
      serverMuted: Boolean(u.serverMuted),
      serverDeafened: Boolean(u.serverDeafened),
      speaking: false
    };

    socket.emit('voice:existing-peers', { channelId, peers: existingPeers });
    io.emit('voice:state', voiceState);
  });

  socket.on('voice:leave', () => removeSocketFromVoice(socket.id));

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
    io.emit('users:online', getOnlineUserIds());
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
