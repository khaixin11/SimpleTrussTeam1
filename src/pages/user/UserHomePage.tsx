import {
  AppstoreOutlined,
  BugOutlined,
  BulbOutlined,
  LaptopOutlined,
  QuestionCircleOutlined,
  WifiOutlined,
} from "@ant-design/icons";
import { Card, Col, Row, Space, Typography, theme } from "antd";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

interface CategoryCardItem {
  category: string;
  description: string;
  icon: ReactNode;
  accent: string;
}

const CATEGORY_CARDS: CategoryCardItem[] = [
  {
    category: "Network & Wi-Fi",
    description: "VPN drops, office Wi-Fi, DNS, or remote connectivity issues.",
    icon: <WifiOutlined />,
    accent: "#2563eb",
  },
  {
    category: "Hardware & Devices",
    description: "Laptops, monitors, docking stations, keyboards, and loaners.",
    icon: <LaptopOutlined />,
    accent: "#0891b2",
  },
  {
    category: "Software & Accounts",
    description: "App licenses, SSO access, permissions, and password resets.",
    icon: <AppstoreOutlined />,
    accent: "#7c3aed",
  },
  {
    category: "Bug Report",
    description: "Unexpected errors, crashes, or broken internal tool workflows.",
    icon: <BugOutlined />,
    accent: "#dc2626",
  },
  {
    category: "Feature Request",
    description: "Suggest improvements or new capabilities for internal systems.",
    icon: <BulbOutlined />,
    accent: "#d97706",
  },
  {
    category: "Others",
    description: "General IT questions or issues not listed in the categories above.",
    icon: <QuestionCircleOutlined />,
    accent: "#475569",
  },
];

export function UserHomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { token } = theme.useToken();

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <Card
        style={{
          background: "linear-gradient(135deg, #1677ff 0%, #0958d9 100%)",
          borderColor: "#1677ff",
        }}
        styles={{ body: { padding: "28px 32px" } }}
      >
        <Typography.Text style={{ color: "#ffffff", fontSize: 13, fontWeight: 600, textTransform: "uppercase" }}>
          Welcome, {user?.name}
        </Typography.Text>
        <Typography.Title level={2} style={{ margin: "6px 0 8px", color: "#ffffff" }}>
          How can we help you today?
        </Typography.Title>
        <Typography.Text style={{ color: "#ffffff", fontSize: 15 }}>
          Choose an issue category below to submit a support ticket. Our AI
          service desk will automatically classify and route your request.
        </Typography.Text>
      </Card>

      <Row gutter={[16, 16]}>
        {CATEGORY_CARDS.map((item) => (
          <Col key={item.category} xs={24} sm={12} md={8}>
            <Card
              hoverable
              style={{ height: "100%", borderColor: token.colorBorderSecondary }}
              styles={{ body: { padding: 24 } }}
              onClick={() =>
                navigate(
                  `/user/create?category=${encodeURIComponent(item.category)}`
                )
              }
            >
              <Space direction="vertical" size="small">
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: `${item.accent}14`,
                    color: item.accent,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 22,
                    marginBottom: 4,
                  }}
                >
                  {item.icon}
                </div>
                <Typography.Title level={5} style={{ margin: 0 }}>
                  {item.category}
                </Typography.Title>
                <Typography.Text type="secondary">
                  {item.description}
                </Typography.Text>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>
    </Space>
  );
}
