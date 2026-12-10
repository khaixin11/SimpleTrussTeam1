import { ArrowLeftOutlined, InboxOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Select,
  Space,
  Typography,
  Upload,
} from "antd";
import type { UploadFile } from "antd/es/upload/interface";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createTicket } from "../../api/ticketApi";
import { ISSUE_CATEGORIES } from "../../types/ticket";

interface CreateTicketValues {
  category: string;
  title: string;
  description: string;
}

export function UserCreateTicketPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { message } = App.useApp();

  const queryCategory = searchParams.get("category") ?? "";
  const initialCategory = ISSUE_CATEGORIES.includes(
    queryCategory as (typeof ISSUE_CATEGORIES)[number]
  )
    ? queryCategory
    : "Others";

  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(values: CreateTicketValues) {
    setSubmitting(true);
    setError(null);
    try {
      const selectedFile =
        fileList.length > 0 && fileList[0].originFileObj
          ? fileList[0].originFileObj
          : null;

      await createTicket({
        title: values.title.trim(),
        description: values.description.trim(),
        category: values.category,
        file: selectedFile,
      });
      message.success("Ticket submitted successfully");
      navigate("/user/tickets");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit ticket."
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
          onClick={() => navigate("/user/home")}
          style={{ paddingLeft: 0 }}
        >
          Back to Categories
        </Button>
        <Typography.Title level={3} style={{ margin: "4px 0 0" }}>
          Create Support Ticket
        </Typography.Title>
        <Typography.Text type="secondary">
          Provide details about your issue so our team and AI triage can assist
          quickly.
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

        <Form<CreateTicketValues>
          layout="vertical"
          initialValues={{ category: initialCategory }}
          onFinish={handleSubmit}
        >
          <Form.Item
            name="category"
            label="Category"
            rules={[{ required: true, message: "Please select a category." }]}
          >
            <Select
              disabled={submitting}
              options={ISSUE_CATEGORIES.map((category) => ({
                value: category,
                label: category,
              }))}
            />
          </Form.Item>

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
              rows={4}
              placeholder="Describe what happened, error messages, and steps to reproduce..."
              disabled={submitting}
            />
          </Form.Item>

          <Form.Item label="Attach File (optional)">
            <Upload.Dragger
              beforeUpload={() => false}
              maxCount={1}
              fileList={fileList}
              onChange={({ fileList: nextList }) => setFileList(nextList)}
              accept=".png,.jpg,.jpeg,.pdf,.log,.txt"
              disabled={submitting}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">
                Click or drag a file to this area to attach
              </p>
              <p className="ant-upload-hint">
                Supports screenshots, PDFs, or diagnostic log files (max 1 file).
              </p>
            </Upload.Dragger>
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Space>
              <Button type="primary" htmlType="submit" loading={submitting}>
                {submitting ? "Submitting..." : "Submit Ticket"}
              </Button>
              <Button
                onClick={() => navigate("/user/home")}
                disabled={submitting}
              >
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </Space>
  );
}
