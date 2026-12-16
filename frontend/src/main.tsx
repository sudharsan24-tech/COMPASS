import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { PageTransitionProvider } from "./components/PageTransition";
import "./styles/global.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <PageTransitionProvider>
      <App />
    </PageTransitionProvider>
  </StrictMode>,
);
