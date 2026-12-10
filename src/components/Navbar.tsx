import {
  CustomerServiceOutlined,
  LogoutOutlined,
  PlusOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { Avatar, Button, Layout, Space, Typography } from "antd";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const { Header } = Layout;

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const initials = user?.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <Header
      style={{
        background: "#ffffff",
        borderBottom: "1px solid #e2e8f0",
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
          maxWidth: 1080,
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          height: "100%",
        }}
      >
        <Link
          to="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            color: "#0f172a",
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
              background: "#2563eb",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
            }}
          >
            <CustomerServiceOutlined />
          </span>
          <span>AI Service Desk</span>
        </Link>

        {user && (
          <Space size="middle" wrap>
            <Space size="small">
              <Button
                type={location.pathname === "/" ? "primary" : "text"}
                ghost={location.pathname === "/"}
                icon={<UnorderedListOutlined />}
                onClick={() => navigate("/")}
              >
                Tickets
              </Button>
              <Button
                type={location.pathname === "/create" ? "primary" : "text"}
                ghost={location.pathname === "/create"}
                icon={<PlusOutlined />}
                onClick={() => navigate("/create")}
              >
                Create Ticket
              </Button>
            </Space>

            <Space
              size="small"
              style={{
                borderLeft: "1px solid #e2e8f0",
                paddingLeft: 14,
              }}
            >
              <Avatar
                size="small"
                style={{ backgroundColor: "#eef2ff", color: "#4338ca", fontWeight: 600 }}
              >
                {initials}
              </Avatar>
              <Typography.Text strong style={{ fontSize: 13 }}>
                {user.name}
              </Typography.Text>
              <Button
                type="text"
                size="small"
                icon={<LogoutOutlined />}
                onClick={handleLogout}
              >
                Logout
              </Button>
            </Space>
          </Space>
        )}
      </div>
    </Header>
  );
}
