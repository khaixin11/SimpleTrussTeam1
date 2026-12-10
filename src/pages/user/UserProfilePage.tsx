import {
  CheckCircleFilled,
  CloseCircleOutlined,
  LockOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  App,
  Avatar,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
  theme,
} from "antd";
import { useState } from "react";
import { USE_MOCK } from "../../api/ticketApi";
import { useAuth } from "../../context/AuthContext";
import {
  getPasswordChecks,
  validateFullName,
  validateStrongPassword,
} from "../../utils/validation";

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

const DEPARTMENTS = [
  "Engineering",
  "IT Operations",
  "Product",
  "Customer Support",
  "Administration",
];

export function UserProfilePage() {
  const { user, updateProfile } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [form] = Form.useForm<ProfileFormValues>();
  const watchedNewPassword = Form.useWatch("newPassword", form) ?? "";
  const newPasswordChecks = getPasswordChecks(watchedNewPassword);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [saving, setSaving] = useState(false);

  const initials = (user?.name ?? "U")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  function handleAvatarUpload(file: File): boolean {
    if (!file.type.startsWith("image/")) {
      message.error("Please select an image file (PNG, JPG, etc.).");
      return false;
    }
    if (file.size > 500 * 1024) {
      message.error("Please choose a photo under 500 KB.");
      return false;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
    return false;
  }

  async function handleSubmit(values: ProfileFormValues) {
    setSaving(true);
    try {
      await updateProfile({
        name: values.name.trim(),
        avatarUrl: avatarUrl ?? "",
        jobTitle: values.jobTitle,
        department: values.department,
        phone: values.phone,
        bio: values.bio,
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      message.success("Profile updated successfully!");
      setShowPasswordFields(false);
      form.setFieldsValue({
        currentPassword: undefined,
        newPassword: undefined,
        confirmNewPassword: undefined,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  }

  function cancelPasswordChange() {
    form.setFieldsValue({
      currentPassword: undefined,
      newPassword: undefined,
      confirmNewPassword: undefined,
    });
    setShowPasswordFields(false);
  }

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Edit Profile
        </Typography.Title>
        <Typography.Text type="secondary">
          Update your contact information and account preferences.
        </Typography.Text>
      </div>

      <Row gutter={[24, 24]} align="top">
        <Col xs={24} md={8}>
          <Card style={{ textAlign: "center" }}>
            <Space
              direction="vertical"
              size="middle"
              style={{ width: "100%" }}
            >
              <Avatar
                size={104}
                src={avatarUrl}
                style={{
                  backgroundColor: token.colorPrimaryBg,
                  color: token.colorPrimary,
                  fontSize: 32,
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
                  <Button icon={<UploadOutlined />}>Upload Photo</Button>
                </Upload>
                {avatarUrl && (
                  <Button onClick={() => setAvatarUrl(undefined)}>
                    Remove
                  </Button>
                )}
              </Space>
              <div>
                <Typography.Title level={4} style={{ margin: "4px 0" }}>
                  {user?.name}
                </Typography.Title>
                <Typography.Text type="secondary">
                  {user?.jobTitle || "Job title not set"}
                </Typography.Text>
                <br />
                <Typography.Text type="secondary">
                  {user?.department || "Department not set"}
                </Typography.Text>
                <div style={{ marginTop: 12 }}>
                  <Tag color={user?.role === "admin" ? "purple" : "blue"}>
                    {user?.role === "admin" ? "Admin" : "User"}
                  </Tag>
                </div>
              </div>
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={16}>
          <Card title="Account & Profile Settings">
            <Form<ProfileFormValues>
              form={form}
              layout="vertical"
              autoComplete="off"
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
              <Form.Item
                name="name"
                label="Full Name"
                rules={[
                  {
                    validator(_, value) {
                      const err = validateFullName(String(value ?? ""));
                      return err
                        ? Promise.reject(new Error(err))
                        : Promise.resolve();
                    },
                  },
                ]}
              >
                <Input disabled={saving} />
              </Form.Item>

              <Form.Item name="email" label="Email Address">
                <Input disabled autoComplete="off" />
              </Form.Item>

              <Form.Item name="jobTitle" label="Job Title">
                <Input placeholder="e.g. Software Developer" disabled={saving} />
              </Form.Item>

              <Form.Item name="department" label="Department">
                <Select
                  allowClear
                  placeholder="Select department"
                  disabled={saving}
                  options={DEPARTMENTS.map((department) => ({
                    value: department,
                    label: department,
                  }))}
                />
              </Form.Item>

              <Form.Item name="phone" label="Phone Number">
                <Input
                  autoComplete="tel"
                  placeholder="+60 12-345 6789"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item name="bio" label="Bio / Notes">
                <Input.TextArea rows={3} disabled={saving} />
              </Form.Item>

              <Form.Item>
                {showPasswordFields ? (
                  <Space direction="vertical" style={{ width: "100%" }}>
                    {!USE_MOCK && (
                      <Form.Item
                        name="currentPassword"
                        label="Current Password"
                        rules={[
                          {
                            required: true,
                            message:
                              "Enter your current password to set a new one.",
                          },
                        ]}
                      >
                        <Input.Password
                          autoComplete="current-password"
                          disabled={saving}
                        />
                      </Form.Item>
                    )}
                    <Form.Item
                      name="newPassword"
                      label="New Password"
                      rules={[
                        {
                          validator(_, value) {
                            const err = validateStrongPassword(
                              String(value ?? "")
                            );
                            return err
                              ? Promise.reject(new Error(err))
                              : Promise.resolve();
                          },
                        },
                      ]}
                    >
                      <Input.Password
                        autoComplete="new-password"
                        placeholder="8+ chars, upper, lower, number, special"
                        disabled={saving}
                      />
                    </Form.Item>
                    <div
                      style={{
                        marginTop: -12,
                        marginBottom: 12,
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: token.colorFillAlter,
                        border: `1px solid ${token.colorBorderSecondary}`,
                      }}
                    >
                      <Space direction="vertical" size={2}>
                        {[
                          {
                            met: newPasswordChecks.minLength,
                            label: "At least 8 characters",
                          },
                          {
                            met: newPasswordChecks.hasUpper,
                            label: "One uppercase letter (A-Z)",
                          },
                          {
                            met: newPasswordChecks.hasLower,
                            label: "One lowercase letter (a-z)",
                          },
                          {
                            met: newPasswordChecks.hasNumber,
                            label: "One number (0-9)",
                          },
                          {
                            met: newPasswordChecks.hasSpecial,
                            label: "One special character (!@#$%^&*)",
                          },
                        ].map((item) => (
                          <Space
                            key={item.label}
                            size={6}
                            style={{ fontSize: 12 }}
                          >
                            {item.met ? (
                              <CheckCircleFilled
                                style={{ color: token.colorSuccess }}
                              />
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
                      name="confirmNewPassword"
                      label="Confirm New Password"
                      dependencies={["newPassword"]}
                      rules={[
                        {
                          required: true,
                          message: "Confirm your new password.",
                        },
                        ({ getFieldValue }) => ({
                          validator(_, value) {
                            if (
                              !value ||
                              getFieldValue("newPassword") === value
                            ) {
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
                        autoComplete="new-password"
                        disabled={saving}
                      />
                    </Form.Item>
                    <Button onClick={cancelPasswordChange} disabled={saving}>
                      Cancel Password Change
                    </Button>
                  </Space>
                ) : (
                  <Button
                    icon={<LockOutlined />}
                    onClick={() => setShowPasswordFields(true)}
                    disabled={saving}
                  >
                    Change Password
                  </Button>
                )}
              </Form.Item>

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
