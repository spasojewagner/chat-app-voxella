import { AxiosError } from "axios";
import { createRoot } from "react-dom/client";
import App from "../App.jsx";
import { api } from "../lib/api.js";
import "../index.css";
import Stage from "./Stage.jsx";

// The page shows two windows, and each of them loads this same file with the real app in it.
const person = window.frameElement?.dataset.person;

if (person) {
  const { demo, sessions } = window.parent;
  api.defaults.adapter = async (config) => {
    const { method, url, params, data } = config;
    const body = data instanceof FormData ? Object.fromEntries(data) : JSON.parse(data ?? "{}");
    const answer = demo.request(sessions[person], method.toUpperCase(), url, { query: params, body });
    const response = { ...answer, config, headers: {} };
    if (answer.status < 400) return response;
    throw new AxiosError(answer.data.message, AxiosError.ERR_BAD_REQUEST, config, {}, response);
  };
}

createRoot(document.getElementById("root")).render(person ? <App /> : <Stage />);
