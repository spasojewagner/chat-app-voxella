/**
 * Demo data: seven people and a week of conversations, from the point of view of
 * ana@demo.test. Every account uses the password "password123".
 *
 *   npm run seed
 *
 * Only touches @demo.test accounts and their conversations, so it is safe on a database
 * that already has real users.
 */
import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { loadEnv } from "../src/config/env.js";
import { createStorage } from "../src/lib/storage.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { User } from "../src/models/User.js";
import { PASSWORD, people, threads } from "./seed-data.js";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const SCREENSHOTS = new URL("../../docs/screenshots/", import.meta.url);

const env = loadEnv();
const storage = createStorage(env);
await mongoose.connect(env.MONGO_URI);

// Start from a clean slate for the demo accounts only.
const old = await User.find({ email: /@demo\.test$/ }).select("_id");
const oldIds = old.map((u) => u._id);
const oldConversations = await Conversation.find({ participants: { $in: oldIds } }).select("_id");
await Message.deleteMany({ conversationId: { $in: oldConversations.map((c) => c._id) } });
await Conversation.deleteMany({ _id: { $in: oldConversations.map((c) => c._id) } });
await User.deleteMany({ _id: { $in: oldIds } });

const hash = await bcrypt.hash(PASSWORD, 10);
const users = {};
for (const [handle, data] of Object.entries(people)) {
  users[handle] = await User.create({
    ...data,
    email: `${handle}@demo.test`,
    password: hash,
    lastSeenAt: new Date(Date.now() - (handle === "jonas" ? 2 * DAY : 25 * MINUTE)),
  });
}

const now = Date.now();
for (const [handle, lines] of Object.entries(threads)) {
  const me = users.ana;
  const other = users[handle];
  const conversation = await Conversation.create({
    key: Conversation.keyFor(me._id, other._id),
    participants: [me._id, other._id],
  });

  const docs = [];
  for (const [from, text, minutesAgo, options = {}] of lines) {
    const sender = users[from];
    const receiver = sender === me ? other : me;
    const createdAt = new Date(now - minutesAgo * MINUTE);
    const image = options.photo ? (await storage.saveImage(screenshot(options.photo), "messages")).url : undefined;
    // Ana's last message to Elena hasn't been seen yet; everything else older than the unread ones has.
    const read = !options.unread && !(handle === "elena" && from === "ana");
    docs.push({
      _id: objectIdAt(createdAt),
      conversationId: conversation._id,
      senderId: sender._id,
      receiverId: receiver._id,
      text,
      image,
      readAt: read ? new Date(createdAt.getTime() + 2 * MINUTE) : null,
      createdAt,
      updatedAt: createdAt,
    });
  }
  await Message.collection.insertMany(docs);

  const last = docs.at(-1);
  const unreadFor = (user) => docs.filter((d) => d.receiverId.equals(user._id) && !d.readAt).length;
  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $set: {
        lastMessage: {
          _id: last._id,
          senderId: last.senderId,
          text: last.text ?? "",
          hasImage: Boolean(last.image),
          createdAt: last.createdAt,
        },
        lastMessageAt: last.createdAt,
        unread: { [String(me._id)]: unreadFor(me), [String(other._id)]: unreadFor(other) },
      },
    },
  );
}

console.log(`Seeded ${Object.keys(users).length} users and ${Object.keys(threads).length} conversations.`);
console.log(`Sign in as ana@demo.test (or any other @demo.test user) with "${PASSWORD}".`);
await mongoose.disconnect();

/** ObjectIds sort by their first 4 bytes, so history pages in the same order as createdAt. */
function objectIdAt(date) {
  const seconds = Math.floor(date.getTime() / 1000).toString(16).padStart(8, "0");
  return new mongoose.Types.ObjectId(seconds + crypto.randomBytes(8).toString("hex"));
}

function screenshot(name) {
  return { buffer: fs.readFileSync(new URL(name, SCREENSHOTS)), mimetype: name.endsWith("png") ? "image/png" : "image/jpeg", originalname: name };
}
