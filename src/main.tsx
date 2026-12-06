import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Reader } from "./Reader";
import pages from "./data/pages.json";
import words from "./data/words.json";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Reader pages={pages} words={words} />
  </StrictMode>,
);
