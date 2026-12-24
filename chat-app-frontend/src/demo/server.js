import { PASSWORD, people, threads } from "../../../chat-app-backend/scripts/seed-data.js";

const MINUTE = 60_000;
const copy = (value) => value && JSON.parse(JSON.stringify(value));

/**
 * The API and the socket of the public demo, kept in the memory of the page that shows both windows.
 * Same routes, rules and events as chat-app-backend, so the app itself doesn't know the difference.
 */
export function createDemoServer(photos = {}) {
  const users = [];
  const conversations = [];
  const messages = [];
  const sockets = new Set();
  const watchers = new Set();

  // ---- data ----

  let count = 0;
  const add = (list, item) => {
    const saved = { _id: String(++count).padStart(8, "0"), ...item };
    list.push(saved);
    return saved;
  };
  const addUser = (details) =>
    add(users, { profilePic: "", status: "", blockedUsers: [], lastSeenAt: new Date(Date.now() - 25 * MINUTE).toISOString(), ...details });
  const userById = (id) => users.find((u) => u._id === id);

  const byHandle = {};
  for (const [handle, person] of Object.entries(people)) {
    byHandle[handle] = addUser({ ...person, email: `${handle}@demo.test`, password: PASSWORD });
  }
  for (const [handle, lines] of Object.entries(threads)) {
    const pair = { ana: byHandle.ana, [handle]: byHandle[handle] };
    const conversation = add(conversations, { participants: Object.values(pair).map((u) => u._id) });
    for (const [from, text, minutesAgo, { photo, unread } = {}] of lines) {
      const createdAt = new Date(Date.now() - minutesAgo * MINUTE).toISOString();
      add(messages, {
        conversationId: conversation._id,
        senderId: pair[from]._id,
        receiverId: pair[from === "ana" ? handle : "ana"]._id,
        text,
        image: photos[photo],
        createdAt,
        readAt: unread ? null : createdAt,
      });
    }
  }

  // ---- what each side may see ----

  const isOnline = (id) => [...sockets].some((s) => s.userId === id);
  const self = ({ _id, email, fullName, profilePic, status, blockedUsers }) => ({ _id, email, fullName, profilePic, status, blockedUsers });
  const other = ({ _id, fullName, profilePic, status, lastSeenAt }) => ({ _id, fullName, profilePic, status, lastSeenAt, isOnline: isOnline(_id) });

  const threadOf = (conversation) => messages.filter((m) => m.conversationId === conversation._id);
  const peerOf = (conversation, viewer) => userById(conversation.participants.find((id) => id !== viewer._id));
  const unreadBy = (conversation, user) => threadOf(conversation).filter((m) => m.receiverId === user._id && !m.readAt).length;

  function view(conversation, viewer) {
    const peer = peerOf(conversation, viewer);
    const last = threadOf(conversation).at(-1);
    return {
      _id: conversation._id,
      participant: other(peer),
      lastMessage: last
        ? { _id: last._id, senderId: last.senderId, text: last.text ?? "", hasImage: Boolean(last.image), createdAt: last.createdAt, seen: !unreadBy(conversation, peer) }
        : null,
      unreadCount: unreadBy(conversation, viewer),
      lastMessageAt: last?.createdAt ?? conversation.createdAt,
      blockedByMe: viewer.blockedUsers.includes(peer._id),
      blockedMe: peer.blockedUsers.includes(viewer._id),
    };
  }

  // ---- realtime ----

  function emit(userId, event, payload) {
    for (const socket of sockets) if (socket.userId === userId) socket.receive(event, copy(payload));
    for (const watcher of watchers) watcher();
  }
  const broadcast = (event, payload) => users.forEach((u) => emit(u._id, event, payload));

  function typing(userId, { conversationId, isTyping }) {
    const conversation = conversations.find((c) => c._id === conversationId && c.participants.includes(userId));
    const me = userById(userId);
    const peer = conversation && peerOf(conversation, me);
    if (!peer || peer.blockedUsers.includes(userId) || me.blockedUsers.includes(peer._id)) return;
    emit(peer._id, "typing", { conversationId, userId, isTyping: Boolean(isTyping) });
  }

  /** Looks like a Socket.IO client to src/lib/socket.js. */
  function connect({ userId }) {
    const listeners = {};
    const socket = {
      userId,
      connected: true,
      on: (event, listener) => (listeners[event] = listener),
      receive: (event, payload) => listeners[event]?.(payload),
      emit: (_typing, payload) => typing(userId, payload),
      disconnect() {
        socket.connected = false;
        if (!sockets.delete(socket) || isOnline(userId)) return;
        const user = userById(userId);
        user.lastSeenAt = new Date().toISOString();
        broadcast("presence:update", { userId, online: false, lastSeenAt: user.lastSeenAt });
      },
    };
    // The app adds its listeners right after this returns.
    queueMicrotask(() => {
      if (!socket.connected) return;
      const cameOnline = !isOnline(userId);
      sockets.add(socket);
      socket.receive("connect");
      socket.receive("presence:snapshot", { online: users.map((u) => u._id).filter(isOnline) });
      if (cameOnline) broadcast("presence:update", { userId, online: true });
    });
    return socket;
  }

  // ---- routes ----

  const refuse = (status, message, code) => {
    throw Object.assign(new Error(message), { status, code });
  };
  const invalid = (path, message) => {
    throw Object.assign(new Error(message), { status: 422, code: "VALIDATION_ERROR", issues: [{ path, message }] });
  };
  const checkName = (name) => (name.trim().length >= 2 && name.trim().length <= 50 ? name.trim() : invalid("fullName", "Use 2 to 50 characters for your name."));
  const checkPassword = (path, password) => (password.length >= 8 ? password : invalid(path, "Use at least 8 characters for your password."));
  function checkEmail(value, me) {
    const email = value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) invalid("email", "Enter a valid email address.");
    if (users.some((u) => u.email === email && u !== me)) refuse(409, "An account with this email already exists.", "EMAIL_TAKEN");
    return email;
  }
  const conversationOf = (id, me) =>
    conversations.find((c) => c._id === id && c.participants.includes(me._id)) ?? refuse(404, "Conversation not found.", "NOT_FOUND");
  function shareProfile(me) {
    for (const c of conversations) if (c.participants.includes(me._id)) emit(peerOf(c, me)._id, "user:updated", { user: other(me) });
    return self(me);
  }
  function setBlocked(me, id, blocked) {
    me.blockedUsers = me.blockedUsers.filter((u) => u !== id).concat(blocked ? id : []);
    emit(id, "block:updated", { userId: me._id, blockedMe: blocked });
    emit(me._id, "block:updated", { userId: id, blockedByMe: blocked });
  }

  const routes = {
    "GET /auth/me": ({ me }) => self(me),
    "POST /auth/register": ({ session, body }) => {
      const user = addUser({ fullName: checkName(body.fullName), email: checkEmail(body.email), password: checkPassword("password", body.password) });
      session.userId = user._id;
      return self(user);
    },
    "POST /auth/login": ({ session, body }) => {
      const user = users.find((u) => u.email === body.email.trim().toLowerCase() && u.password === body.password);
      if (!user) refuse(401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
      session.userId = user._id;
      return self(user);
    },
    "POST /auth/logout": ({ session }) => void (session.userId = null),

    "GET /users": ({ me, query }) => {
      const search = (query.search ?? "").toLowerCase();
      return users
        .filter((u) => u !== me && !u.blockedUsers.includes(me._id))
        .filter((u) => u.fullName.toLowerCase().includes(search) || u.email === search)
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map(other);
    },
    "PATCH /users/me": ({ me, body }) => {
      if (body.fullName !== undefined) me.fullName = checkName(body.fullName);
      if (body.email !== undefined) me.email = checkEmail(body.email, me);
      if (body.status !== undefined) me.status = body.status.trim().slice(0, 140);
      return shareProfile(me);
    },
    "PUT /users/me/avatar": ({ me, body }) => {
      me.profilePic = URL.createObjectURL(body.avatar);
      return shareProfile(me);
    },
    "PUT /users/me/password": ({ me, body }) => {
      if (body.currentPassword !== me.password) refuse(422, "Your current password is incorrect.", "INVALID_PASSWORD");
      me.password = checkPassword("newPassword", body.newPassword);
    },
    "GET /users/me/blocked": ({ me }) => me.blockedUsers.map((id) => other(userById(id))),
    "POST /users/:id/block": ({ me, id }) => setBlocked(me, id, true),
    "DELETE /users/:id/block": ({ me, id }) => setBlocked(me, id, false),

    "GET /conversations": ({ me }) =>
      conversations.filter((c) => c.participants.includes(me._id) && threadOf(c).length).map((c) => view(c, me)),
    "POST /conversations": ({ me, body }) => {
      const pair = [me._id, body.userId];
      const existing = conversations.find((c) => pair.every((id) => c.participants.includes(id)));
      return view(existing ?? add(conversations, { participants: pair, createdAt: new Date().toISOString() }), me);
    },
    "GET /conversations/:id": ({ me, id }) => view(conversationOf(id, me), me),
    "GET /conversations/:id/messages": ({ me, id, query }) => {
      const older = threadOf(conversationOf(id, me)).filter((m) => !query.before || m._id < query.before);
      return { messages: older.slice(-query.limit), hasMore: older.length > query.limit };
    },
    "GET /conversations/:id/media": ({ me, id }) => threadOf(conversationOf(id, me)).filter((m) => m.image).reverse(),
    "POST /conversations/:id/messages": ({ me, id, body }) => {
      const conversation = conversationOf(id, me);
      const peer = peerOf(conversation, me);
      if (me.blockedUsers.includes(peer._id)) refuse(403, `You blocked ${peer.fullName}. Unblock them to send messages.`, "BLOCKED_BY_YOU");
      if (peer.blockedUsers.includes(me._id)) refuse(403, "You can't send messages to this person.", "BLOCKED");
      const saved = add(messages, {
        conversationId: id,
        senderId: me._id,
        receiverId: peer._id,
        text: body.text || undefined,
        image: body.image && URL.createObjectURL(body.image),
        createdAt: new Date().toISOString(),
        readAt: null,
      });
      const message = { ...saved, clientId: body.clientId };
      const answer = { message, conversation: view(conversation, me) };
      emit(peer._id, "message:new", { message, conversation: view(conversation, peer) });
      emit(me._id, "message:new", answer);
      return answer;
    },
    "POST /conversations/:id/read": ({ me, id }) => {
      const conversation = conversationOf(id, me);
      const readAt = new Date().toISOString();
      const unread = threadOf(conversation).filter((m) => m.receiverId === me._id && !m.readAt);
      for (const m of unread) m.readAt = readAt;
      if (unread.length) for (const userId of conversation.participants) emit(userId, "conversation:read", { conversationId: id, readerId: me._id, readAt });
    },
  };

  /** Answers like the API would: { status, data }. */
  function request(session, method, path, { query = {}, body = {} } = {}) {
    let id;
    const route = routes[`${method} ${path.replace(/\d{8}/, (match) => ((id = match), ":id"))}`];
    const me = userById(session.userId);
    try {
      if (!me && !/^\/auth\/(login|register|logout)$/.test(path)) refuse(401, "Please sign in to continue.", "UNAUTHENTICATED");
      if (!route) refuse(404, "Not found.", "NOT_FOUND");
      return { status: 200, data: copy(route({ session, me, id, query, body })) };
    } catch (error) {
      if (!error.status) throw error;
      const { status, message, code, issues } = error;
      return { status, data: { message, code, issues } };
    }
  }

  return {
    request,
    connect,
    typing,
    /** A signed-in window for one of the demo people. */
    signIn: (handle) => ({ userId: byHandle[handle]._id }),
    unread: ({ userId }) => messages.filter((m) => m.receiverId === userId && !m.readAt).length,
    /** Calls back after every event, for the page around the windows. */
    watch(watcher) {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
  };
}
