import { useEffect, useState, useSyncExternalStore } from "react";
import login from "../../../docs/screenshots/login.jpg";
import settings from "../../../docs/screenshots/settings.png";
import { LogoMark } from "../components/ui/Logo.jsx";
import { cn } from "../lib/cn.js";
import { createDemoServer } from "./server.js";

const demo = createDemoServer({ "login.jpg": login, "settings.png": settings });
const sessions = { ana: demo.signIn("ana"), luka: demo.signIn("luka") };
Object.assign(window, { demo, sessions }); // the windows reach them through window.parent

const chat = demo.request(sessions.luka, "GET", "/conversations").data[0]._id;
const sideBySide = window.matchMedia("(min-width: 64rem)").matches;

/** Ana's laptop and Luka's phone, both running the real app. Small screens show one at a time. */
export default function Stage() {
  const [shown, setShown] = useState("ana");

  // Luka writes first, so the page explains itself.
  useEffect(() => {
    const luka = sessions.luka;
    const typing = setTimeout(() => {
      demo.typing(luka.userId, { conversationId: chat, isTyping: true });
      // Both windows put the cursor in their message box, and the last one keeps it. Give it to Ana.
      if (sideBySide) document.querySelector("[data-person=ana]").contentDocument.querySelector("textarea")?.focus();
    }, 1500);
    const sending = setTimeout(
      () => demo.request(luka, "POST", `/conversations/${chat}/messages`, { body: { text: "Write something back, I'll see you typing 👀" } }),
      3500,
    );
    return () => [typing, sending].forEach(clearTimeout);
  }, []);

  return (
    <div className="flex h-dvh flex-col bg-[#4c1d95] text-white">
      <title>VoxElla demo: one page, two people</title>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 lg:px-10 lg:pt-6 lg:pb-5">
        <LogoMark />
        <div className="max-lg:order-last max-lg:w-full">
          <h1 className="font-semibold lg:text-lg">You&apos;re both people here</h1>
          <p className="text-sm text-white/80">
            {sideBySide
              ? "Write as Ana and it lands on Luka's phone. Then answer as Luka."
              : "Write as Ana, then switch to Luka and answer."}{" "}
            The demo runs in your browser, without the server, and starts over when you reload.
          </p>
        </div>
        <div role="group" aria-label="Whose screen" className="flex rounded-xl bg-white/15 p-1 lg:hidden">
          <Switch person="ana" name="Ana" shown={shown} onShow={setShown} />
          <Switch person="luka" name="Luka" shown={shown} onShow={setShown} />
        </div>
        <a href="https://github.com/spasojewagner/chat-app-voxella" className="ml-auto text-sm font-medium underline underline-offset-4 hover:no-underline">
          Code<span className="max-lg:hidden"> on GitHub</span>
        </a>
      </header>
      <main className="relative grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_24.5rem] lg:gap-8 lg:px-10 lg:pb-10">
        <Screen person="ana" title="Ana's laptop" shown={shown} path={`/c/${chat}`} className="lg:rounded-2xl" />
        <Screen
          person="luka"
          title="Luka's phone"
          shown={shown}
          // One at a time, his unread badge should wait for him.
          path={sideBySide ? `/c/${chat}` : "/"}
          className="lg:rounded-[2.75rem] lg:border-[10px] lg:border-[#15101f]"
        />
      </main>
    </div>
  );
}

function Screen({ person, title, shown, path, className }) {
  return (
    <iframe
      data-person={person}
      title={title}
      src={path}
      className={cn("size-full bg-bg lg:shadow-2xl lg:shadow-black/50", person !== shown && "max-lg:invisible max-lg:absolute max-lg:inset-0", className)}
    />
  );
}

function Switch({ person, name, shown, onShow }) {
  const unread = useSyncExternalStore(demo.watch, () => demo.unread(sessions[person]));
  return (
    <button
      type="button"
      aria-pressed={person === shown}
      onClick={() => onShow(person)}
      className="flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold aria-pressed:bg-white aria-pressed:text-[#4c1d95]"
    >
      {name}
      {person !== shown && unread > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-xs text-[#4c1d95]">
          {unread}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </button>
  );
}
