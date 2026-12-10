import { ArrowLeftOutlined } from "@ant-design/icons";
import { Alert, App, Button, Card, Form, Input, Select, Space, Typography } from "antd";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createTicket, getUsers } from "../api/ticketApi";
import type { User } from "../types/ticket";

interface CreateTicketFormValues {
  title: string;
  description: string;
  assigneeId?: string;
}

export function CreateTicketPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadUsers() {
      try {
        const data = await getUsers();
        if (!cancelled) {
          setUsers(data);
        }
      } catch {
        // Assignee is optional; keep form usable if user list fails
      } finally {
        if (!cancelled) {
          setUsersLoading(false);
        }
      }
    }
    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(values: CreateTicketFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      await createTicket({
        title: values.title.trim(),
        description: values.description.trim(),
        assigneeId: values.assigneeId || undefined,
      });
      message.success("Ticket created");
      navigate("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create ticket."
      );
      setSubmitting(false);
    }
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <div>
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate("/")}
          style={{ paddingLeft: 0 }}
        >
          Back to Tickets
        </Button>
        <Typography.Title level={3} style={{ margin: "4px 0 0" }}>
          Create Ticket
        </Typography.Title>
        <Typography.Text type="secondary">
          Submit a new issue for automatic AI triage and assignment.
        </Typography.Text>
      </div>

      <Card style={{ maxWidth: 680 }}>
        {error && (
          <Alert
            type="error"
            showIcon
            message={error}
            style={{ marginBottom: 16 }}
          />
        )}

        <Form<CreateTicketFormValues>
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            name="title"
            label="Title"
            rules={[
              { required: true, message: "Title is required." },
              { whitespace: true, message: "Title cannot be blank." },
            ]}
          >
            <Input
              placeholder="e.g., Cannot connect to corporate VPN"
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="Description"
            rules={[
              { required: true, message: "Description is required." },
              { whitespace: true, message: "Description cannot be blank." },
            ]}
          >
            <Input.TextArea
              rows={5}
              placeholder="Describe the issue, steps to reproduce, and impact..."
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item name="assigneeId" label="Assignee (optional)">
            <Select
              allowClear
              placeholder={
                usersLoading ? "Loading team members..." : "Unassigned"
              }
              loading={usersLoading}
              disabled={submitting}
              options={users.map((user) => ({
                value: user.id,
                label: user.name,
              }))}
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Space>
              <Button type="primary" htmlType="submit" loading={submitting}>
                {submitting ? "Creating Ticket..." : "Create Ticket"}
              </Button>
              <Button onClick={() => navigate("/")} disabled={submitting}>
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </Space>
  );
}
