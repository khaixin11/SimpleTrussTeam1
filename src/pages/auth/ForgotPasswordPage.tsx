import { ArrowLeftOutlined, MailOutlined } from "@ant-design/icons";
import { Button, Form, Input, Result, Typography, theme } from "antd";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AuthSplitLayout } from "../../components/AuthSplitLayout";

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
    <AuthSplitLayout>
      {submittedEmail ? (
        <Result
          status="success"
          title="Reset instructions sent"
          subTitle={`If an account exists for ${submittedEmail}, password reset instructions have been sent.`}
          extra={
            <Link to="/login">
              <Button type="primary" size="large">
                Back to Sign In
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <Link to="/login">
            <Button type="link" icon={<ArrowLeftOutlined />} style={{ padding: 0 }}>
              Back to Sign In
            </Button>
          </Link>
          <div style={{ margin: "22px 0 26px" }}>
            <Typography.Title
              level={2}
              style={{ color: token.colorText, margin: "0 0 8px" }}
            >
              Reset your password
            </Typography.Title>
            <Typography.Text style={{ color: token.colorTextSecondary }}>
              Enter your work email and we&apos;ll send password reset instructions.
            </Typography.Text>
          </div>

          <Form<ForgotPasswordValues>
            layout="vertical"
            size="large"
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
              />
            </Form.Item>

            <Button type="primary" htmlType="submit" size="large" block>
              Send Reset Instructions
            </Button>
          </Form>
        </>
      )}
    </AuthSplitLayout>
  );
}
