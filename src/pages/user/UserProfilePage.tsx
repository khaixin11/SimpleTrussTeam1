import {
  CameraOutlined,
  DeleteOutlined,
  LockOutlined,
  MailOutlined,
  PhoneOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  App,
  Avatar,
  Button,
  Card,
  Col,
  Collapse,
  Form,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
} from "antd";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";

interface ProfileFormValues {
  name: string;
  email: string;
  jobTitle?: string;
  department?: string;
  phone?: string;
  bio?: string;
  currentPassword?: string;
  newPassword?: string;
  confirmNewPassword?: string;
}

const DEPARTMENT_OPTIONS = [
  "Engineering",
  "IT Operations",
  "Product",
  "Product Design",
  "Infrastructure",
  "HR",
  "Finance",
  "General",
].map((dept) => ({ value: dept, label: dept }));

export function UserProfilePage() {
  const { user, updateProfile } = useAuth();
  const { message } = App.useApp();
  const [form] = Form.useForm<ProfileFormValues>();
  const [saving, setSaving] = useState(false);

  const initials = (user?.name ?? "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function handleAvatarUpload(file: File): boolean {
    const isImage = file.type.startsWith("image/");
    if (!isImage) {
      message.error("Please select an image file (PNG, JPG, etc.).");
      return false;
    }
    if (file.size > 500 * 1024) {
      message.error("Please choose a photo under 500 KB.");
      return false;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      try {
        await updateProfile({ avatarUrl: dataUrl });
        message.success("Profile photo updated");
      } catch (err) {
        message.error(err instanceof Error ? err.message : "Failed to update the photo.");
      }
    };
    reader.readAsDataURL(file);
    return false;
  }

  async function handleRemovePhoto() {
    try {
      await updateProfile({ avatarUrl: "" });
      message.success("Profile photo removed");
    } catch (err) {
      message.error(err instanceof Error ? err.message : "Failed to remove the photo.");
    }
  }

  async function handleSubmit(values: ProfileFormValues) {
    setSaving(true);
    try {
      await updateProfile({
        name: values.name,
        email: values.email,
        jobTitle: values.jobTitle,
        department: values.department,
        phone: values.phone,
        bio: values.bio,
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      form.setFieldsValue({
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      message.success("Profile updated successfully!");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Edit Profile
        </Typography.Title>
        <Typography.Text type="secondary">
          Manage your profile photo, contact details, and account security.
        </Typography.Text>
      </div>

      <Row gutter={[24, 24]} align="top">
        <Col xs={24} md={8}>
          <Card style={{ borderRadius: 12, textAlign: "center" }}>
            <Space direction="vertical" size="middle" style={{ width: "100%" }}>
              <Avatar
                size={96}
                src={user?.avatarUrl}
                style={{
                  backgroundColor: "#eef2ff",
                  color: "#4338ca",
                  fontSize: 32,
                  fontWeight: 700,
                }}
              >
                {initials}
              </Avatar>

              <Space wrap style={{ justifyContent: "center" }}>
                <Upload
                  showUploadList={false}
                  accept="image/*"
                  beforeUpload={handleAvatarUpload}
                >
                  <Button icon={<CameraOutlined />}>
                    Change Profile Photo
                  </Button>
                </Upload>
                {user?.avatarUrl && (
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => void handleRemovePhoto()}
                  >
                    Remove Photo
                  </Button>
                )}
              </Space>

              <div>
                <Typography.Title level={5} style={{ margin: "4px 0 2px" }}>
                  {user?.name}
                </Typography.Title>
                {user?.jobTitle && (
                  <Typography.Text
                    type="secondary"
                    style={{ display: "block", fontSize: 13 }}
                  >
                    {user.jobTitle}
                  </Typography.Text>
                )}
                {user?.department && (
                  <Typography.Text
                    type="secondary"
                    style={{ display: "block", fontSize: 13 }}
                  >
                    {user.department}
                  </Typography.Text>
                )}
                <Tag
                  color={user?.role === "admin" ? "purple" : "blue"}
                  style={{ marginTop: 8 }}
                >
                  {user?.role === "admin" ? "Admin" : "User"}
                </Tag>
              </div>
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={16}>
          <Card title="Profile Details" style={{ borderRadius: 12 }}>
            <Form<ProfileFormValues>
              form={form}
              layout="vertical"
              initialValues={{
                name: user?.name ?? "",
                email: user?.email ?? "",
                jobTitle: user?.jobTitle ?? "",
                department: user?.department ?? undefined,
                phone: user?.phone ?? "",
                bio: user?.bio ?? "",
              }}
              onFinish={handleSubmit}
            >
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="name"
                    label="Full Name"
                    rules={[
                      { required: true, message: "Full name is required." },
                      { whitespace: true, message: "Full name cannot be blank." },
                    ]}
                  >
                    <Input
                      prefix={<UserOutlined style={{ color: "#94a3b8" }} />}
                      disabled={saving}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="email" label="Email Address">
                    <Input
                      prefix={<MailOutlined style={{ color: "#94a3b8" }} />}
                      disabled
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item name="jobTitle" label="Job Title">
                    <Input
                      placeholder="e.g., Software Engineer"
                      disabled={saving}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="department" label="Department">
                    <Select
                      allowClear
                      placeholder="Select department"
                      options={DEPARTMENT_OPTIONS}
                      disabled={saving}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="phone" label="Phone Number">
                <Input
                  prefix={<PhoneOutlined style={{ color: "#94a3b8" }} />}
                  placeholder="+60 12-345 6789"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item name="bio" label="Short Bio / Notes">
                <Input.TextArea
                  rows={3}
                  placeholder="Tell your team a bit about your role or support preferences..."
                  disabled={saving}
                />
              </Form.Item>

              <Collapse
                ghost
                style={{ marginBottom: 16 }}
                items={[
                  {
                    key: "password",
                    label: (
                      <Space size={6}>
                        <LockOutlined />
                        <span>Change Password (Optional)</span>
                      </Space>
                    ),
                    children: (
                      <Row gutter={16}>
                        <Col xs={24}>
                          <Form.Item
                            name="currentPassword"
                            label="Current Password"
                            dependencies={["newPassword"]}
                            rules={[
                              ({ getFieldValue }) => ({
                                validator(_, value) {
                                  if (getFieldValue("newPassword") && !value) {
                                    return Promise.reject(
                                      new Error("Enter your current password to set a new one.")
                                    );
                                  }
                                  return Promise.resolve();
                                },
                              }),
                            ]}
                          >
                            <Input.Password
                              placeholder="Your current password"
                              disabled={saving}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="newPassword"
                            label="New Password"
                            rules={[
                              {
                                min: 6,
                                message:
                                  "Password must be at least 6 characters.",
                              },
                            ]}
                          >
                            <Input.Password
                              placeholder="At least 6 characters"
                              disabled={saving}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="confirmNewPassword"
                            label="Confirm New Password"
                            dependencies={["newPassword"]}
                            rules={[
                              ({ getFieldValue }) => ({
                                validator(_, value) {
                                  const nextPwd = getFieldValue("newPassword");
                                  if (!nextPwd && !value) {
                                    return Promise.resolve();
                                  }
                                  if (nextPwd === value) {
                                    return Promise.resolve();
                                  }
                                  return Promise.reject(
                                    new Error("Passwords do not match.")
                                  );
                                },
                              }),
                            ]}
                          >
                            <Input.Password
                              placeholder="Re-enter new password"
                              disabled={saving}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    ),
                  },
                ]}
              />

              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" loading={saving}>
                  Save Changes
                </Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>
      </Row>
    </Space>
  );
}
