import {
  CustomerServiceOutlined,
  LockOutlined,
  MailOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Divider,
  Form,
  Input,
  Select,
  Space,
  Typography,
} from "antd";
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { DEMO_USERS, useAuth } from "../context/AuthContext";

interface LoginFormValues {
  email: string;
  password: string;
}

export function LoginPage() {
  const { user, login, loginDemo } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const from =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || "/";

  const [selectedDemoId, setSelectedDemoId] = useState(DEMO_USERS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(values: LoginFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      await login(values.email, values.password);
      message.success("Signed in successfully");
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
      setSubmitting(false);
    }
  }

  async function handleDemoLogin() {
    setSubmitting(true);
    setError(null);
    try {
      const demoUser =
        DEMO_USERS.find((item) => item.id === selectedDemoId) ?? DEMO_USERS[0];
      await loginDemo(demoUser);
      message.success(`Signed in as ${demoUser.name}`);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "calc(100vh - 140px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Card
        style={{
          width: "100%",
          maxWidth: 420,
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
          borderColor: "#e2e8f0",
        }}
        styles={{ body: { padding: 28 } }}
      >
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#2563eb",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              marginBottom: 12,
            }}
          >
            <CustomerServiceOutlined />
          </div>
          <Typography.Title level={4} style={{ margin: "0 0 4px" }}>
            Sign in to AI Service Desk
          </Typography.Title>
          <Typography.Text type="secondary">
            Triage, assign, and resolve support tickets with AI assistance.
          </Typography.Text>
        </div>

        {error && (
          <Alert
            type="error"
            message={error}
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Form<LoginFormValues>
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
        >
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Please enter your email." },
              { type: "email", message: "Please enter a valid email address." },
            ]}
          >
            <Input
              prefix={<MailOutlined style={{ color: "#94a3b8" }} />}
              placeholder="alice@servicedesk.ai"
              size="large"
              disabled={submitting}
              autoComplete="email"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Password"
            rules={[
              { required: true, message: "Please enter your password." },
              { whitespace: true, message: "Password cannot be blank." },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: "#94a3b8" }} />}
              placeholder="Enter your password"
              size="large"
              disabled={submitting}
              autoComplete="current-password"
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={submitting}
            block
          >
            Sign in
          </Button>
        </Form>

        <Divider plain>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            OR
          </Typography.Text>
        </Divider>

        <Space direction="vertical" size="small" style={{ width: "100%" }}>
          <Typography.Text strong style={{ fontSize: 13 }}>
            Quick Demo Account
          </Typography.Text>
          <Space.Compact style={{ width: "100%" }}>
            <Select
              value={selectedDemoId}
              onChange={setSelectedDemoId}
              disabled={submitting}
              style={{ flex: 1 }}
              options={DEMO_USERS.map((demoUser) => ({
                value: demoUser.id,
                label: `${demoUser.name} (${demoUser.role})`,
              }))}
            />
            <Button
              icon={<ThunderboltOutlined />}
              onClick={() => void handleDemoLogin()}
              loading={submitting}
            >
              Quick Demo Login
            </Button>
          </Space.Compact>
        </Space>
      </Card>
    </div>
  );
}
