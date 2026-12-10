import { LockOutlined, MailOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Checkbox,
  Form,
  Input,
  Segmented,
  Typography,
  theme,
} from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthSplitLayout } from "../../components/AuthSplitLayout";
import { getHomePathForRole, useAuth } from "../../context/AuthContext";

interface LoginFormValues {
  email: string;
  password: string;
  remember?: boolean;
}

export function LoginPage() {
  const { login } = useAuth();
  const { token } = theme.useToken();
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

  return (
    <AuthSplitLayout>
      <Segmented
        block
        value="Sign In"
        options={["Sign In", "Sign Up"]}
        onChange={(value) => navigate(value === "Sign Up" ? "/signup" : "/login")}
        style={{ marginBottom: 28 }}
      />

      <div style={{ marginBottom: 24 }}>
        <Typography.Title
          level={2}
          style={{ color: token.colorText, margin: "0 0 8px" }}
        >
          Welcome back
        </Typography.Title>
        <Typography.Text style={{ color: token.colorTextSecondary }}>
          Sign in to access your support workspace.
        </Typography.Text>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 20 }}
        />
      )}

      <Form<LoginFormValues>
        layout="vertical"
        size="large"
        initialValues={{ remember: true }}
        onFinish={handleSubmit}
        requiredMark={false}
      >
        <Form.Item
          name="email"
          label="Email Address"
          rules={[
            { required: true, message: "Please enter your email." },
            { type: "email", message: "Please enter a valid email address." },
          ]}
        >
          <Input
            prefix={<MailOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="you@company.com"
            autoComplete="email"
            disabled={submitting}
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
            prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="Enter your password"
            autoComplete="current-password"
            disabled={submitting}
          />
        </Form.Item>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            margin: "-2px 0 22px",
          }}
        >
          <Form.Item name="remember" valuePropName="checked" noStyle>
            <Checkbox disabled={submitting}>Remember me</Checkbox>
          </Form.Item>
          <Link to="/forgot-password" style={{ color: token.colorPrimary }}>
            Forgot password?
          </Link>
        </div>

        <Button
          type="primary"
          htmlType="submit"
          size="large"
          loading={submitting}
          block
        >
          Sign In
        </Button>
      </Form>
    </AuthSplitLayout>
  );
}
