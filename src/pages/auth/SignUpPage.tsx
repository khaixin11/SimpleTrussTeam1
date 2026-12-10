import {
  CheckCircleFilled,
  CloseCircleOutlined,
  CustomerServiceOutlined,
  LockOutlined,
  MailOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Space,
  Typography,
  theme,
} from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getHomePathForRole, useAuth } from "../../context/AuthContext";
import {
  getPasswordChecks,
  validateFullName,
  validateRegistrationEmail,
  validateStrongPassword,
} from "../../utils/validation";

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
  const [form] = Form.useForm<SignUpFormValues>();
  const watchedPassword = Form.useWatch("password", form) ?? "";
  const passwordChecks = getPasswordChecks(watchedPassword);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(values: SignUpFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      const createdUser = await signup({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      message.success("Account created successfully");
      navigate(getHomePathForRole(createdUser.role), { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create account."
      );
      setSubmitting(false);
    }
  }

  const passwordRequirementItems = [
    { met: passwordChecks.minLength, label: "At least 8 characters" },
    { met: passwordChecks.hasUpper, label: "One uppercase letter (A-Z)" },
    { met: passwordChecks.hasLower, label: "One lowercase letter (a-z)" },
    { met: passwordChecks.hasNumber, label: "One number (0-9)" },
    {
      met: passwordChecks.hasSpecial,
      label: "One special character (!@#$%^&*)",
    },
  ];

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
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
          validateTrigger={["onBlur", "onChange"]}
        >
          <Form.Item
            name="name"
            label="Full Name"
            rules={[
              {
                validator(_, value) {
                  const err = validateFullName(String(value ?? ""));
                  return err ? Promise.reject(new Error(err)) : Promise.resolve();
                },
              },
            ]}
          >
            <Input
              prefix={
                <UserOutlined style={{ color: token.colorTextSecondary }} />
              }
              placeholder="Jordan Lee (letters only, no numbers)"
              size="large"
              disabled={submitting}
              autoComplete="name"
            />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email"
            extra={
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Lowercase only; no special characters (such as &apos;.&apos;) before &apos;@&apos;.
              </Typography.Text>
            }
            rules={[
              {
                validator(_, value) {
                  const err = validateRegistrationEmail(String(value ?? ""));
                  return err ? Promise.reject(new Error(err)) : Promise.resolve();
                },
              },
            ]}
          >
            <Input
              prefix={
                <MailOutlined style={{ color: token.colorTextSecondary }} />
              }
              placeholder="jordanlee@company.com"
              size="large"
              disabled={submitting}
              autoComplete="email"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Password"
            rules={[
              {
                validator(_, value) {
                  const err = validateStrongPassword(String(value ?? ""));
                  return err ? Promise.reject(new Error(err)) : Promise.resolve();
                },
              },
            ]}
          >
            <Input.Password
              prefix={
                <LockOutlined style={{ color: token.colorTextSecondary }} />
              }
              placeholder="Strong password (8+ chars)"
              size="large"
              disabled={submitting}
              autoComplete="new-password"
            />
          </Form.Item>

          <div
            style={{
              marginTop: -12,
              marginBottom: 16,
              padding: "10px 12px",
              borderRadius: 8,
              background: token.colorFillAlter,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Space direction="vertical" size={2} style={{ width: "100%" }}>
              {passwordRequirementItems.map((item) => (
                <Space key={item.label} size={6} style={{ fontSize: 12 }}>
                  {item.met ? (
                    <CheckCircleFilled style={{ color: token.colorSuccess }} />
                  ) : (
                    <CloseCircleOutlined
                      style={{ color: token.colorTextTertiary }}
                    />
                  )}
                  <Typography.Text
                    style={{
                      fontSize: 12,
                      color: item.met
                        ? token.colorSuccess
                        : token.colorTextSecondary,
                    }}
                  >
                    {item.label}
                  </Typography.Text>
                </Space>
              ))}
            </Space>
          </div>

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
              prefix={
                <LockOutlined style={{ color: token.colorTextSecondary }} />
              }
              placeholder="Re-enter your password"
              size="large"
              disabled={submitting}
              autoComplete="new-password"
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
