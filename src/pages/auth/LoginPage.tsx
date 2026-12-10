import {
  CustomerServiceOutlined,
  LockOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Divider,
  Form,
  Input,
  Space,
  Typography,
} from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { USE_MOCK } from "../../api/ticketApi";
import { getHomePathForRole, useAuth } from "../../context/AuthContext";
import type { Role } from "../../types/ticket";

interface LoginFormValues {
  email: string;
  password: string;
  remember?: boolean;
}

export function LoginPage() {
  const { login, loginDemo } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(values: LoginFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      const signedInUser = await login(values.email, values.password);
      message.success(`Welcome back, ${signedInUser.name}`);
      navigate(getHomePathForRole(signedInUser.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(role: Role) {
    setSubmitting(true);
    setError(null);
    try {
      const demoUser = await loginDemo(role);
      message.success(`Signed in as ${demoUser.name} (${role})`);
      navigate(getHomePathForRole(demoUser.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f5f5f5",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <Card
        style={{
          width: "100%",
          maxWidth: 440,
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
        }}
        styles={{ body: { padding: 32 } }}
      >
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: "#2563eb",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              marginBottom: 12,
            }}
          >
            <CustomerServiceOutlined />
          </div>
          <Typography.Title level={4} style={{ margin: "0 0 4px" }}>
            Sign in to AI Service Desk
          </Typography.Title>
          <Typography.Text type="secondary">
            Submit requests or manage support operations.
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
          initialValues={{ remember: true }}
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
              placeholder="you@company.com"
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

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 16,
            }}
          >
            <Form.Item name="remember" valuePropName="checked" noStyle>
              <Checkbox disabled={submitting}>Remember me</Checkbox>
            </Form.Item>
            <Link to="/forgot-password">Forgot Password?</Link>
          </div>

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

        {USE_MOCK && (
          <>
            <Divider plain>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                QUICK DEMO ACCESS
              </Typography.Text>
            </Divider>

            <Space direction="vertical" size="small" style={{ width: "100%" }}>
              <Button
                icon={<UserOutlined />}
                onClick={() => void handleDemoLogin("user")}
                loading={submitting}
                block
              >
                Demo Login as User
              </Button>
              <Button
                icon={<SafetyCertificateOutlined />}
                onClick={() => void handleDemoLogin("admin")}
                loading={submitting}
                block
              >
                Demo Login as Admin
              </Button>
            </Space>
          </>
        )}

        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Typography.Text type="secondary">
            Don&apos;t have an account?{" "}
          </Typography.Text>
          <Link to="/signup">Sign Up</Link>
        </div>
      </Card>
    </div>
  );
}
