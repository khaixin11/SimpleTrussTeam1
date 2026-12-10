import {
  AuditOutlined,
  BellOutlined,
  CustomerServiceOutlined,
  DownOutlined,
  LogoutOutlined,
  MoonOutlined,
  SunOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  App,
  Avatar,
  Badge,
  Button,
  Dropdown,
  Layout,
  Space,
  Tag,
  Typography,
  theme,
} from "antd";
import type { MenuProps } from "antd";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getTickets } from "../api/ticketApi";
import { getHomePathForRole, useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeContext";
import type { Ticket } from "../types/ticket";
import { AiChatWidget } from "./AiChatWidget";

const { Header, Content } = Layout;
const SEEN_ASSIGNED_KEY = "ai_service_desk_seen_assigned_tickets";

function readSeenAssignments(): Set<string> {
  try {
    const raw = sessionStorage.getItem(SEEN_ASSIGNED_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveSeenAssignments(seen: Set<string>): void {
  try {
    sessionStorage.setItem(SEEN_ASSIGNED_KEY, JSON.stringify([...seen]));
  } catch {
    // ignore storage errors
  }
}

export function PortalLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeMode();
  const { notification } = App.useApp();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  const [assignedTickets, setAssignedTickets] = useState<Ticket[]>([]);

  const checkAssignedTickets = useCallback(async () => {
    if (!user || user.role !== "user") {
      setAssignedTickets([]);
      return;
    }
    try {
      const tickets = await getTickets();
      const myAssignedActive = tickets.filter(
        (t) =>
          t.assignee?.id === user.id &&
          (t.status === "Open" || t.status === "In Progress")
      );
      setAssignedTickets(myAssignedActive);

      const seen = readSeenAssignments();
      let changed = false;
      for (const ticket of myAssignedActive) {
        const key = `${user.id}:${ticket.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          changed = true;
          const notifKey = `assigned-${ticket.id}`;
          notification.info({
            key: notifKey,
            message: `Ticket #${ticket.id} Assigned to You`,
            description: (
              <Space direction="vertical" size={6} style={{ width: "100%" }}>
                <Typography.Text strong>{ticket.title}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Submitted by {ticket.createdBy.name} • Status: {ticket.status}
                </Typography.Text>
              </Space>
            ),
            btn: (
              <Button
                type="primary"
                size="small"
                onClick={() => {
                  notification.destroy(notifKey);
                  navigate(
                    `/user/tickets?tab=assigned&open=${encodeURIComponent(
                      ticket.id
                    )}`
                  );
                }}
              >
                Open &amp; Reply
              </Button>
            ),
            duration: 12,
            placement: "topRight",
          });
        }
      }
      if (changed) {
        saveSeenAssignments(seen);
      }
    } catch {
      // Ignore transient polling failures
    }
  }, [user, notification, navigate]);

  useEffect(() => {
    if (!user || user.role !== "user") return;
    void checkAssignedTickets();
    const timer = window.setInterval(() => {
      void checkAssignedTickets();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [user, checkAssignedTickets]);

  if (!user) {
    return <>{children}</>;
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const homePath = getHomePathForRole(user.role);

  const assignedMenuItems: MenuProps["items"] =
    assignedTickets.length > 0
      ? [
          {
            key: "header",
            type: "group",
            label: `Assigned Tasks (${assignedTickets.length})`,
            children: assignedTickets.map((t) => ({
              key: `assigned-${t.id}`,
              label: (
                <Space direction="vertical" size={0}>
                  <Typography.Text strong style={{ fontSize: 13 }}>
                    #{t.id} {t.title}
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {t.status} • From {t.createdBy.name}
                  </Typography.Text>
                </Space>
              ),
              onClick: () =>
                navigate(
                  `/user/tickets?tab=assigned&open=${encodeURIComponent(t.id)}`
                ),
            })),
          },
          { type: "divider" },
          {
            key: "view-all-assigned",
            label: "View all assigned tickets",
            onClick: () => navigate("/user/tickets?tab=assigned"),
          },
        ]
      : [
          {
            key: "none",
            disabled: true,
            label: "No active tickets assigned to you",
          },
        ];

  const userMenuItems: MenuProps["items"] =
    user.role === "user"
      ? [
          {
            key: "my-tickets",
            icon: <UnorderedListOutlined />,
            label: "My Tickets & Tasks",
            onClick: () => navigate("/user/tickets"),
          },
          {
            key: "audit-log",
            icon: <AuditOutlined />,
            label: "Audit Log",
            onClick: () => navigate("/user/audit-log"),
          },
          {
            key: "profile",
            icon: <UserOutlined />,
            label: "Edit Profile",
            onClick: () => navigate("/profile"),
          },
          {
            type: "divider",
          },
          {
            key: "logout",
            icon: <LogoutOutlined />,
            label: "Logout",
            danger: true,
            onClick: handleLogout,
          },
        ]
      : [
          {
            key: "audit-log",
            icon: <AuditOutlined />,
            label: "Audit Log",
            onClick: () => navigate("/admin/audit-log"),
          },
          {
            key: "profile",
            icon: <UserOutlined />,
            label: "Edit Profile",
            onClick: () => navigate("/profile"),
          },
          {
            type: "divider",
          },
          {
            key: "logout",
            icon: <LogoutOutlined />,
            label: "Logout",
            danger: true,
            onClick: handleLogout,
          },
        ];

  return (
    <Layout style={{ minHeight: "100vh", background: token.colorBgLayout }}>
      <Header
        style={{
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          padding: "0 20px",
          position: "sticky",
          top: 0,
          zIndex: 10,
          height: 60,
          lineHeight: "60px",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            height: "100%",
          }}
        >
          <Link
            to={homePath}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              color: token.colorText,
              fontWeight: 700,
              fontSize: 16,
              textDecoration: "none",
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                background: token.colorPrimary,
                color: token.colorTextLightSolid,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              <CustomerServiceOutlined />
            </span>
            <span>AI Service Desk</span>
            <Tag color={user.role === "admin" ? "purple" : "blue"}>
              {user.role === "admin" ? "Admin" : "User"}
            </Tag>
          </Link>

          <Space size="middle">
            {user.role === "user" && (
              <Dropdown
                menu={{ items: assignedMenuItems }}
                trigger={["click"]}
                placement="bottomRight"
              >
                <Badge count={assignedTickets.length} size="small" offset={[-2, 4]}>
                  <Button
                    shape="circle"
                    aria-label="Assigned ticket notifications"
                    icon={<BellOutlined />}
                  />
                </Badge>
              </Dropdown>
            )}
            <Button
              shape="circle"
              aria-label={
                isDarkMode ? "Switch to light theme" : "Switch to dark theme"
              }
              icon={isDarkMode ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
            />
            <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
              <Button type="text" style={{ height: 40, padding: "0 8px" }}>
                <Space size="small">
                  <Avatar
                    size="small"
                    src={user.avatarUrl}
                    style={{
                      backgroundColor: token.colorPrimaryBg,
                      color: token.colorPrimary,
                      fontWeight: 600,
                    }}
                  >
                    {initials}
                  </Avatar>
                  <Typography.Text strong style={{ fontSize: 13 }}>
                    {user.name}
                  </Typography.Text>
                  <DownOutlined
                    style={{ fontSize: 11, color: token.colorTextSecondary }}
                  />
                </Space>
              </Button>
            </Dropdown>
          </Space>
        </div>
      </Header>

      <Content
        style={{
          width: "100%",
          maxWidth: 1280,
          margin: "0 auto",
          padding: "28px 24px 24px",
        }}
      >
        {children}
      </Content>
      <AiChatWidget />
    </Layout>
  );
}
