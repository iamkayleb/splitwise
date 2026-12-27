import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./index.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html is missing the #root element");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Keeps the app's files so it opens with no connection. Only in production
// builds: under `pnpm dev` a cached copy would hide the code being edited.
// BASE_URL keeps the worker, and its scope, under the GitHub Pages sub-path.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Without a worker the app still works online; nothing to tell the person.
    });
  });
}
