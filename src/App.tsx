import { App as AntdApp, ConfigProvider, theme } from "antd";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { PortalLayout } from "./components/PortalLayout";
import {
  GuestRoute,
  ProtectedRoute,
  RoleRootRedirect,
} from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider, useThemeMode } from "./context/ThemeContext";
import { AdminTicketDetailPage } from "./pages/admin/AdminTicketDetailPage";
import { AdminTicketsPage } from "./pages/admin/AdminTicketsPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { SignUpPage } from "./pages/auth/SignUpPage";
import { ErrorPage, ErrorRoutePage } from "./pages/ErrorPage";
import { UserCreateTicketPage } from "./pages/user/UserCreateTicketPage";
import { UserHomePage } from "./pages/user/UserHomePage";
import { UserProfilePage } from "./pages/user/UserProfilePage";
import { UserTicketsPage } from "./pages/user/UserTicketsPage";

function AppContent() {
  const { isDarkMode } = useThemeMode();
  return (
    <ConfigProvider
      theme={{
        algorithm: isDarkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
        cssVar: { key: "simple-truss-service-desk" },
        token: {
          colorPrimary: "#1677ff",
          borderRadius: 8,
          fontFamily:
            'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        },
      }}
    >
      <AntdApp>
        <AppErrorBoundary>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<RoleRootRedirect />} />

                <Route
                  path="/login"
                  element={
                    <GuestRoute>
                      <LoginPage />
                    </GuestRoute>
                  }
                />
                <Route
                  path="/signup"
                  element={
                    <GuestRoute>
                      <SignUpPage />
                    </GuestRoute>
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <GuestRoute>
                      <ForgotPasswordPage />
                    </GuestRoute>
                  }
                />

                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <PortalLayout>
                        <UserProfilePage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/user/home"
                  element={
                    <ProtectedRoute allowedRole="user">
                      <PortalLayout>
                        <UserHomePage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/user/create"
                  element={
                    <ProtectedRoute allowedRole="user">
                      <PortalLayout>
                        <UserCreateTicketPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/user/tickets"
                  element={
                    <ProtectedRoute allowedRole="user">
                      <PortalLayout>
                        <UserTicketsPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/user/audit-log"
                  element={
                    <ProtectedRoute allowedRole="user">
                      <PortalLayout>
                        <AuditLogPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin/tickets"
                  element={
                    <ProtectedRoute allowedRole="admin">
                      <PortalLayout>
                        <AdminTicketsPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/audit-log"
                  element={
                    <ProtectedRoute allowedRole="admin">
                      <PortalLayout>
                        <AuditLogPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/tickets/:id"
                  element={
                    <ProtectedRoute allowedRole="admin">
                      <PortalLayout>
                        <AdminTicketDetailPage />
                      </PortalLayout>
                    </ProtectedRoute>
                  }
                />

                <Route path="/error/:code" element={<ErrorRoutePage />} />
                <Route path="*" element={<ErrorPage status={404} />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </AppErrorBoundary>
      </AntdApp>
    </ConfigProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
