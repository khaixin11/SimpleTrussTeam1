import { ArrowLeftOutlined, MailOutlined } from "@ant-design/icons";
import { Button, Card, Form, Input, Result, Typography, theme } from "antd";
import { useState } from "react";
import { Link } from "react-router-dom";

interface ForgotPasswordValues {
  email: string;
}

export function ForgotPasswordPage() {
  const { token } = theme.useToken();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  function handleSubmit(values: ForgotPasswordValues) {
    setSubmittedEmail(values.email.trim());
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
        {submittedEmail ? (
          <Result
            status="success"
            title="Reset instructions sent"
            subTitle={`If an account exists for ${submittedEmail}, a password reset link has been sent.`}
            extra={
              <Link to="/login">
                <Button type="primary">Back to Sign In</Button>
              </Link>
            }
          />
        ) : (
          <>
            <div style={{ marginBottom: 20 }}>
              <Link to="/login">
                <Button
                  type="link"
                  icon={<ArrowLeftOutlined />}
                  style={{ paddingLeft: 0 }}
                >
                  Back to Sign In
                </Button>
              </Link>
              <Typography.Title level={4} style={{ margin: "8px 0 4px" }}>
                Reset your password
              </Typography.Title>
              <Typography.Text type="secondary">
                Enter your email address and we&apos;ll send you reset instructions.
              </Typography.Text>
            </div>

            <Form<ForgotPasswordValues>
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
                  prefix={<MailOutlined style={{ color: token.colorTextSecondary }} />}
                  placeholder="you@company.com"
                  size="large"
                />
              </Form.Item>

              <Button type="primary" htmlType="submit" size="large" block>
                Send Reset Link
              </Button>
            </Form>
          </>
        )}
      </Card>
    </div>
  );
}
