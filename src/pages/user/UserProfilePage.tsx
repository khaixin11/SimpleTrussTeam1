import { App, Button, Card, Divider, Form, Input, Space, Typography } from "antd";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";

interface ProfileFormValues {
  name: string;
  email: string;
  department?: string;
  newPassword?: string;
}

export function UserProfilePage() {
  const { user, updateProfile } = useAuth();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(values: ProfileFormValues) {
    setSaving(true);
    try {
      await updateProfile({
        name: values.name,
        email: values.email,
        department: values.department,
      });
      message.success("Profile updated");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Edit Profile
        </Typography.Title>
        <Typography.Text type="secondary">
          Update your contact information and account preferences.
        </Typography.Text>
      </div>

      <Card style={{ maxWidth: 560 }}>
        <Form<ProfileFormValues>
          layout="vertical"
          initialValues={{
            name: user?.name ?? "",
            email: user?.email ?? "",
            department: user?.department ?? "",
          }}
          onFinish={handleSubmit}
        >
          <Form.Item
            name="name"
            label="Full Name"
            rules={[
              { required: true, message: "Full name is required." },
              { whitespace: true, message: "Full name cannot be blank." },
            ]}
          >
            <Input disabled={saving} />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Email is required." },
              { type: "email", message: "Please enter a valid email address." },
            ]}
          >
            <Input disabled={saving} />
          </Form.Item>

          <Form.Item name="department" label="Department">
            <Input placeholder="e.g., Engineering, Finance" disabled={saving} />
          </Form.Item>

          <Divider />

          <Form.Item
            name="newPassword"
            label="New Password (optional)"
            rules={[
              {
                min: 6,
                message: "Password must be at least 6 characters.",
              },
            ]}
          >
            <Input.Password
              placeholder="Leave blank to keep current password"
              disabled={saving}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={saving}>
              Save Changes
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </Space>
  );
}
