import { StrictMode } from "react";

import { createRoot } from "react-dom/client";

import { BrowserRouter } from "react-router";

import App from "./App";

import { AuthProvider } from "@/contexts/AuthContext";

import {
  BusinessUserProvider,
} from "@/contexts/BusinessUserContext";

import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BusinessUserProvider>
          <App />
        </BusinessUserProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);