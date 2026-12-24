/** The demo's people and conversations, used by seed.js and by the public demo of the web app. */

export const PASSWORD = "password123";

export const people = {
  ana: { fullName: "Ana Petrović", status: "Product designer, Belgrade" },
  luka: { fullName: "Luka Jovanović", status: "Shipping the mobile release 🚀" },
  mia: { fullName: "Mia Novak", status: "Out hiking until Monday" },
  daniel: { fullName: "Daniel Weber", status: "Frontend @ Northwind" },
  sofia: { fullName: "Sofia Rossi", status: "Coffee first ☕" },
  jonas: { fullName: "Jonas Berg", status: "" },
  elena: { fullName: "Elena Popescu", status: "Recruiting, always happy to chat" },
};

const DAY = 24 * 60; // minutes

// [from, text, minutes ago, { photo?: a file in docs/screenshots, unread? }]
export const threads = {
  luka: [
    ["luka", "Morning! Did you see the crash report from last night?", 190],
    ["ana", "Just now. Looks like the image cache again", 186],
    ["luka", "Yep. I pushed a fix, waiting for CI", 185],
    ["ana", "Nice, ping me when it's green and I'll test on my phone", 183],
    ["luka", "Green ✅", 40],
    ["luka", "Here's the new onboarding screen we talked about", 6, { photo: "login.jpg", unread: true }],
    ["luka", "Thoughts before I send it to the team?", 5, { unread: true }],
  ],
  daniel: [
    ["daniel", "Can we move the design review to 3pm?", 300],
    ["ana", "Works for me", 296],
    ["daniel", "Great. I'll share the Figma link in the invite", 295],
    ["ana", "Perfect, see you then 👋", 120],
  ],
  mia: [
    ["mia", "Are you joining us on Saturday?", DAY + 200],
    ["ana", "Which trail are you doing?", DAY + 190],
    ["mia", "Avala, the long loop. Leaving at 8", DAY + 185],
    ["ana", "I'm in! I'll bring snacks", DAY + 160],
    ["mia", "You're the best 😄", DAY + 158],
  ],
  sofia: [
    ["ana", "Thanks for the intro to your team yesterday!", 2 * DAY + 100],
    ["sofia", "Of course! They loved the prototype", 2 * DAY + 60],
    ["sofia", "Coffee next week to talk about the next sprint?", 2 * DAY + 59, { unread: true }],
  ],
  elena: [
    ["elena", "Hi Ana, I came across your portfolio. Do you have a minute this week?", 3 * DAY],
    ["ana", "Hi Elena! Sure, Thursday afternoon works best for me", 3 * DAY - 30],
    ["ana", "Here's my latest case study as well", 3 * DAY - 29, { photo: "settings.png" }],
  ],
  jonas: [
    ["jonas", "Sent you the invoice for the illustrations", 6 * DAY],
    ["ana", "Got it, paying today. Thanks Jonas!", 6 * DAY - 45],
  ],
};
