import {
  AuditOutlined,
  CustomerServiceOutlined,
  DownOutlined,
  LogoutOutlined,
  MoonOutlined,
  SunOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Avatar,
  Button,
  Dropdown,
  Layout,
  Space,
  Tag,
  Typography,
  theme,
} from "antd";
import type { MenuProps } from "antd";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getHomePathForRole, useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeContext";

const { Header, Content } = Layout;

export function PortalLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeMode();
  const { token } = theme.useToken();
  const navigate = useNavigate();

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

  const userMenuItems: MenuProps["items"] =
    user.role === "user"
      ? [
          {
            key: "my-tickets",
            icon: <UnorderedListOutlined />,
            label: "My Tickets",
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
            <Button
              shape="circle"
              aria-label={isDarkMode ? "Switch to light theme" : "Switch to dark theme"}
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
    </Layout>
  );
}
