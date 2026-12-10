import { LockOutlined, MailOutlined, UserOutlined } from "@ant-design/icons";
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
            { required: true, message: "Please enter your full name." },
            { whitespace: true, message: "Name cannot be blank." },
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
          rules={[
            { required: true, message: "Please enter your work email." },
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
            { required: true, message: "Please enter a password." },
            { min: 6, message: "Password must be at least 6 characters." },
          ]}
        >
          <Input.Password
            prefix={<LockOutlined style={{ color: token.colorTextSecondary }} />}
            placeholder="At least 6 characters"
            autoComplete="new-password"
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
