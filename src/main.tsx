import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { pluginRuntime } from "./plugins";
import { characterPlugin } from "./plugins/characters";
import "./styles/index.css";

pluginRuntime.register(characterPlugin);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
