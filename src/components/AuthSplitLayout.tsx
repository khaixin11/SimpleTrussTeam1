import {
  CustomerServiceOutlined,
  MoonOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SunOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { Avatar, Button, Card, Col, Row, Space, Typography, theme } from "antd";
import type { ReactNode } from "react";
import { useThemeMode } from "../context/ThemeContext";

const FEATURES = [
  {
    icon: <RobotOutlined />,
    title: "AI Auto-Triage & Categorization",
    detail: "Every request is classified as it arrives.",
  },
  {
    icon: <ThunderboltOutlined />,
    title: "Instant Priority Routing",
    detail: "Urgent issues reach the right team sooner.",
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: "Full Audit & Role Security",
    detail: "Activity stays traceable and access stays clear.",
  },
];

export function AuthSplitLayout({ children }: { children: ReactNode }) {
  const { isDarkMode, toggleTheme } = useThemeMode();
  const { token } = theme.useToken();

  return (
    <Row
      wrap={false}
      style={{
        width: "100%",
        minHeight: "100vh",
        height: "100vh",
        margin: 0,
        overflow: "hidden",
      }}
    >
      <Col xs={0} lg={12} xl={13}>
        <div
          style={{
            position: "relative",
            height: "100vh",
            minHeight: "100vh",
            overflow: "hidden",
            background:
              "linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #1677ff 100%)",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              pointerEvents: "none",
              width: 460,
              height: 460,
              top: -190,
              right: -160,
              borderRadius: "50%",
              background: "rgba(96, 165, 250, 0.2)",
              boxShadow: "0 0 110px 55px rgba(59, 130, 246, 0.18)",
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              pointerEvents: "none",
              width: 300,
              height: 300,
              left: -150,
              bottom: -100,
              borderRadius: "50%",
              background: "rgba(147, 197, 253, 0.13)",
              boxShadow: "0 0 95px 45px rgba(59, 130, 246, 0.14)",
            }}
          />

          <div
            style={{
              position: "relative",
              zIndex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              padding: "40px clamp(32px, 5vw, 76px) 28px",
              color: "#ffffff",
            }}
          >
            <Space size={12} align="center">
              <Avatar
                shape="square"
                size={44}
                icon={<CustomerServiceOutlined />}
                style={{
                  color: "#ffffff",
                  background: "rgba(255, 255, 255, 0.14)",
                  border: "1px solid rgba(255, 255, 255, 0.3)",
                  borderRadius: 12,
                }}
              />
              <div>
                <Typography.Text
                  strong
                  style={{ color: "#ffffff", fontSize: 16, display: "block" }}
                >
                  SimpleTruss
                </Typography.Text>
                <Typography.Text
                  style={{ color: "rgba(255, 255, 255, 0.76)", fontSize: 12 }}
                >
                  AI Service Desk
                </Typography.Text>
              </div>
            </Space>

            <div style={{ maxWidth: 570, margin: "42px 0" }}>
              <Typography.Text
                style={{
                  color: "#bfdbfe",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: 1.6,
                  textTransform: "uppercase",
                }}
              >
                Support that moves at your pace
              </Typography.Text>
              <Typography.Title
                level={1}
                style={{
                  color: "#ffffff",
                  fontSize: "clamp(34px, 4vw, 52px)",
                  lineHeight: 1.12,
                  letterSpacing: -1.2,
                  margin: "14px 0 18px",
                }}
              >
                Intelligent IT Support, Resolved in Seconds
              </Typography.Title>
              <Typography.Paragraph
                style={{
                  color: "rgba(255, 255, 255, 0.82)",
                  fontSize: 16,
                  lineHeight: 1.7,
                  maxWidth: 510,
                  marginBottom: 26,
                }}
              >
                AI-powered ticket triage, priority routing, and real-time audit
                tracking help your support team stay focused and responsive.
              </Typography.Paragraph>

              <Space direction="vertical" size={10} style={{ width: "100%" }}>
                {FEATURES.map((feature) => (
                  <Card
                    key={feature.title}
                    size="small"
                    bordered
                    styles={{ body: { padding: "12px 14px" } }}
                    style={{
                      background: "rgba(255, 255, 255, 0.08)",
                      borderColor: "rgba(255, 255, 255, 0.18)",
                      borderRadius: 12,
                      backdropFilter: "blur(8px)",
                    }}
                  >
                    <Space size={13} align="center">
                      <Avatar
                        size={36}
                        icon={feature.icon}
                        style={{
                          color: "#dbeafe",
                          background: "rgba(255, 255, 255, 0.13)",
                        }}
                      />
                      <div>
                        <Typography.Text
                          strong
                          style={{ color: "#ffffff", display: "block" }}
                        >
                          {feature.title}
                        </Typography.Text>
                        <Typography.Text
                          style={{ color: "rgba(255, 255, 255, 0.72)", fontSize: 12 }}
                        >
                          {feature.detail}
                        </Typography.Text>
                      </div>
                    </Space>
                  </Card>
                ))}
              </Space>
            </div>

            <Typography.Text
              style={{ color: "rgba(255, 255, 255, 0.68)", fontSize: 12 }}
            >
              SimpleTruss Service Desk <span aria-hidden="true">•</span> Enterprise
              Support Portal
            </Typography.Text>
          </div>
        </div>
      </Col>

      <Col xs={24} lg={12} xl={11} style={{ minWidth: 0 }}>
        <div
          style={{
            width: "100%",
            height: "100vh",
            minHeight: "100vh",
            boxSizing: "border-box",
            background: token.colorBgContainer,
            color: token.colorText,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "24px 32px",
            overflow: "hidden",
          }}
        >
          <Row align="middle" justify="space-between" style={{ flexShrink: 0 }}>
            <Col xs={18} lg={0}>
              <Space size={9} align="center">
                <Avatar
                  shape="square"
                  size={34}
                  icon={<CustomerServiceOutlined />}
                  style={{
                    color: token.colorPrimary,
                    background: token.colorPrimaryBg,
                    borderRadius: 9,
                  }}
                />
                <Typography.Text strong style={{ color: token.colorText }}>
                  SimpleTruss
                </Typography.Text>
              </Space>
            </Col>
            <Col xs={6} lg={24} style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button
                shape="circle"
                aria-label={isDarkMode ? "Switch to light theme" : "Switch to dark theme"}
                title={isDarkMode ? "Switch to light theme" : "Switch to dark theme"}
                icon={isDarkMode ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggleTheme}
              />
            </Col>
          </Row>

          <div
            style={{
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              padding: "24px 0",
            }}
          >
            <div style={{ width: "100%", maxWidth: 440, margin: "auto" }}>
              {children}
            </div>
          </div>

          <Typography.Text
            type="secondary"
            style={{
              flexShrink: 0,
              textAlign: "center",
              fontSize: 12,
              color: token.colorTextSecondary,
            }}
          >
            Need help accessing your workspace? Contact IT Administration
          </Typography.Text>
        </div>
      </Col>
    </Row>
  );
}
