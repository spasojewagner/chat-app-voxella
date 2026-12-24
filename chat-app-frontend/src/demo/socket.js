// Takes the place of socket.io-client in the demo build (see vite.config.js).
export function io() {
  const { demo, sessions } = window.parent;
  const socket = demo.connect(sessions[window.frameElement.dataset.person]);
  addEventListener("pagehide", socket.disconnect);
  return socket;
}
