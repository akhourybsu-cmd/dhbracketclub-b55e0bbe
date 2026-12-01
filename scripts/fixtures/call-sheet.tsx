import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CallSheetPage from "../../src/pages/CallSheetPage";
import "../../src/index.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/space-grotesk/700.css";
const search = new URLSearchParams(location.search);
if (search.get("theme") === "dark") document.documentElement.classList.add("dark");
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={["/call-sheet?" + search]}>
      <Routes>
        <Route path="/call-sheet" element={<CallSheetPage />} />
        <Route path="/dh-games" element={<h1>DH Games</h1>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
