import {
  CustomerServiceOutlined,
  LockOutlined,
  MailOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Alert, App, Button, Card, Form, Input, Typography, theme } from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

interface SignUpFormValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export function SignUpPage() {
  const { signup } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(values: SignUpFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      await signup({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      message.success("Account created successfully");
      navigate("/user/home", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create account."
      );
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: token.colorBgLayout,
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
              background: token.colorPrimary,
              color: token.colorTextLightSolid,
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
            Create your account
          </Typography.Title>
          <Typography.Text type="secondary">
            Register as a user to submit and track support tickets.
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

        <Form<SignUpFormValues>
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
        >
          <Form.Item
            name="name"
            label="Full Name"
            rules={[
              { required: true, message: "Please enter your full name." },
              { whitespace: true, message: "Name cannot be blank." },
            ]}
          >
            <Input
              prefix={<UserOutlined style={{ color: token.colorTextSecondary }} />}
              placeholder="Jordan Lee"
              size="large"
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Please enter your email." },
              { type: "email", message: "Please enter a valid email address." },
            ]}
          >
            <Input
              prefix={<MailOutlined style={{ color: token.colorTextSecondary }} />}
              placeholder="jordan@company.com"
              size="large"
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Password"
            rules={[
              { required: true, message: "Please enter a password." },
              { min: 6, message: "Password must be at least 6 characters." },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
              placeholder="At least 6 characters"
              size="large"
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label="Confirm Password"
            dependencies={["password"]}
            rules={[
              { required: true, message: "Please confirm your password." },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("password") === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error("Passwords do not match."));
                },
              }),
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
              placeholder="Re-enter your password"
              size="large"
              disabled={submitting}
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={submitting}
            block
          >
            Create Account
          </Button>
        </Form>

        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Typography.Text type="secondary">
            Already have an account?{" "}
          </Typography.Text>
          <Link to="/login">Sign in</Link>
        </div>
      </Card>
    </div>
  );
}
