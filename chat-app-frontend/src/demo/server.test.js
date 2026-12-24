import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoServer } from "./server.js";

let server, ana, luka, chat, lukaHears;

const open = async (session) => {
  const heard = vi.fn();
  const socket = server.connect(session);
  for (const event of ["message:new", "conversation:read", "typing", "presence:update", "block:updated"]) {
    socket.on(event, (payload) => heard(event, payload));
  }
  await Promise.resolve();
  return { socket, heard };
};
const send = (session, text) => server.request(session, "POST", `/conversations/${chat}/messages`, { body: { text, clientId: "tmp-1" } });

beforeEach(async () => {
  server = createDemoServer();
  ana = server.signIn("ana");
  luka = server.signIn("luka");
  chat = server.request(luka, "GET", "/conversations").data[0]._id;
  lukaHears = (await open(luka)).heard;
});

describe("demo server", () => {
  it("delivers a message to the other window and reports it read", async () => {
    const { heard: anaHears } = await open(ana);
    server.typing(ana.userId, { conversationId: chat, isTyping: true });
    expect(lukaHears).toHaveBeenCalledWith("typing", expect.objectContaining({ conversationId: chat, isTyping: true }));

    const { status, data } = send(ana, "Looks clean! Ship it");
    expect(status).toBe(200);
    expect(data.conversation.lastMessage).toMatchObject({ text: "Looks clean! Ship it", seen: false });
    const [, arrived] = lukaHears.mock.calls.findLast(([event]) => event === "message:new");
    expect(arrived).toMatchObject({ message: { text: "Looks clean! Ship it", clientId: "tmp-1" }, conversation: { unreadCount: 1 } });

    server.request(luka, "POST", `/conversations/${chat}/read`);
    expect(anaHears).toHaveBeenCalledWith("conversation:read", expect.objectContaining({ readerId: luka.userId }));
    expect(server.request(ana, "GET", `/conversations/${chat}`).data.lastMessage.seen).toBe(true);
  });

  it("stops messages both ways after a block", () => {
    server.request(ana, "POST", `/users/${luka.userId}/block`);
    expect(lukaHears).toHaveBeenCalledWith("block:updated", { userId: ana.userId, blockedMe: true });
    expect(send(ana, "Hi")).toMatchObject({ status: 403, data: { code: "BLOCKED_BY_YOU" } });
    expect(send(luka, "Hi")).toMatchObject({ status: 403, data: { code: "BLOCKED" } });

    server.request(ana, "DELETE", `/users/${luka.userId}/block`);
    expect(send(luka, "Hi").status).toBe(200);
  });

  it("knows who is online, and keeps strangers and guests out", async () => {
    const { socket } = await open(ana);
    expect(server.request(luka, "GET", `/conversations/${chat}`).data.participant.isOnline).toBe(true);
    socket.disconnect();
    expect(lukaHears).toHaveBeenLastCalledWith("presence:update", expect.objectContaining({ userId: ana.userId, online: false }));

    expect(server.request(server.signIn("mia"), "GET", `/conversations/${chat}`).status).toBe(404);
    expect(server.request({ userId: null }, "GET", "/conversations").status).toBe(401);
    const guest = {};
    const wrong = server.request(guest, "POST", "/auth/register", { body: { fullName: "Eva", email: "nope", password: "long enough" } });
    expect(wrong).toMatchObject({ status: 422, data: { issues: [{ path: "email" }] } });
  });
});
