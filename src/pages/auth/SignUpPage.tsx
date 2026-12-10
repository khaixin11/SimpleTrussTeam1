import {
  CheckCircleFilled,
  CloseCircleOutlined,
  LockOutlined,
  MailOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  Segmented,
  Typography,
  theme,
} from "antd";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthSplitLayout } from "../../components/AuthSplitLayout";
import { useAuth } from "../../context/AuthContext";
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState("");
  const passwordChecks = getPasswordChecks(passwordValue);

  async function handleSubmit(values: SignUpFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      await signup({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      message.success("Account created successfully");
      navigate("/user/home", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account.");
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout>
      <Segmented
        block
        value="Sign Up"
        options={["Sign In", "Sign Up"]}
        onChange={(value) => navigate(value === "Sign In" ? "/login" : "/signup")}
        style={{ marginBottom: 24 }}
      />

      <div style={{ marginBottom: 20 }}>
        <Typography.Title
          level={2}
          style={{ color: token.colorText, margin: "0 0 8px" }}
        >
          Create your account
        </Typography.Title>
        <Typography.Text style={{ color: token.colorTextSecondary }}>
          Set up your workspace access and start tracking support requests.
        </Typography.Text>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 18 }}
        />
      )}

      <Form<SignUpFormValues>
        layout="vertical"
        size="large"
        onFinish={handleSubmit}
        requiredMark={false}
      >
        <Form.Item
          name="name"
          label="Full Name"
          rules={[
            {
              validator: (_, value) => {
                const err = validateFullName(String(value ?? ""));
                return err ? Promise.reject(new Error(err)) : Promise.resolve();
              },
            },
          ]}
        >
          <Input
            prefix={<UserOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="Jordan Lee"
            autoComplete="name"
            disabled={submitting}
          />
        </Form.Item>

        <Form.Item
          name="email"
          label="Work Email"
          extra="Lowercase letters and numbers only before '@' (no '.' or special characters)."
          rules={[
            {
              validator: (_, value) => {
                const err = validateRegistrationEmail(String(value ?? ""));
                return err ? Promise.reject(new Error(err)) : Promise.resolve();
              },
            },
          ]}
        >
          <Input
            prefix={<MailOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="jordanlee@company.com"
            autoComplete="email"
            disabled={submitting}
          />
        </Form.Item>

        <Form.Item
          name="password"
          label="Password"
          rules={[
            {
              validator: (_, value) => {
                const err = validateStrongPassword(String(value ?? ""));
                return err ? Promise.reject(new Error(err)) : Promise.resolve();
              },
            },
          ]}
        >
          <Input.Password
            prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="Min 8 chars, upper, lower, number & symbol"
            autoComplete="new-password"
            disabled={submitting}
            onChange={(e) => setPasswordValue(e.target.value)}
          />
        </Form.Item>

        <div
          style={{
            marginTop: -12,
            marginBottom: 16,
            padding: "8px 12px",
            borderRadius: 8,
            background: token.colorFillAlter,
            border: `1px solid ${token.colorBorderSecondary}`,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "4px 12px",
            fontSize: 12,
          }}
        >
          {[
            { ok: passwordChecks.minLength, label: "8+ characters" },
            { ok: passwordChecks.hasUpper, label: "Uppercase (A-Z)" },
            { ok: passwordChecks.hasLower, label: "Lowercase (a-z)" },
            { ok: passwordChecks.hasNumber, label: "Number (0-9)" },
            { ok: passwordChecks.hasSpecial, label: "Special (!@#$...)" },
          ].map((item) => (
            <span
              key={item.label}
              style={{
                color: item.ok ? token.colorSuccess : token.colorTextSecondary,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {item.ok ? <CheckCircleFilled /> : <CloseCircleOutlined />}
              {item.label}
            </span>
          ))}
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
            prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="Re-enter your password"
            autoComplete="new-password"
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
    </AuthSplitLayout>
  );
}
