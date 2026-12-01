import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import App from "./App.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./hooks/useAuth.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/admin/login" element={<App />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/admin/dashboard" element={<App />} />
            <Route path="/admin/properties" element={<App />} />
            <Route path="/admin/proposals" element={<App />} />
            <Route path="/admin/settings" element={<App />} />
            <Route path="/admin/properties/new" element={<App />} />
            <Route path="/admin/properties/:id/edit" element={<App />} />
          </Route>
          <Route path="*" element={<App />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>
);
