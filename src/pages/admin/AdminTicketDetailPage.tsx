import {
  ArrowLeftOutlined,
  PaperClipOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getErrorStatus } from "../../api/apiError";
import { getTicketById, getUsers, updateTicket } from "../../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../../components/Badges";
import { TicketRepliesSection } from "../../components/TicketRepliesSection";
import { TicketStatusTracker } from "../../components/TicketStatusTracker";
import { ErrorPage } from "../ErrorPage";
import type { Ticket, TicketStatus, User } from "../../types/ticket";

const STATUS_OPTIONS: TicketStatus[] = [
  "Open",
  "In Progress",
  "Completed",
  "Closed",
];

export function AdminTicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number>(500);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) {
      setLoadError("Missing ticket ID.");
      setLoadErrorStatus(400);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const [ticketData, usersData] = await Promise.all([
        getTicketById(id),
        getUsers(),
      ]);
      setTicket(ticketData);
      setUsers(usersData);
    } catch (err) {
      setLoadErrorStatus(getErrorStatus(err, 500));
      setLoadError(
        err instanceof Error ? err.message : "Failed to load ticket details."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleStatusChange(nextStatus: TicketStatus) {
    if (!ticket || nextStatus === ticket.status) return;
    setSaving(true);
    setUpdateError(null);
    try {
      const updated = await updateTicket(ticket.id, { status: nextStatus });
      setTicket(updated);
      message.success(`Status updated to ${updated.status}`);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to update status.";
      setUpdateError(errMsg);
      message.error(errMsg);
    } finally {
      setSaving(false);
    }
  }

  async function handleAssigneeChange(nextAssigneeId: string) {
    if (!ticket) return;
    const currentId = ticket.assignee?.id ?? "";
    if (nextAssigneeId === currentId) return;
    if (nextAssigneeId && nextAssigneeId === ticket.createdBy.id) {
      const errMsg = "Cannot assign a ticket to the user who submitted it.";
      setUpdateError(errMsg);
      message.error(errMsg);
      return;
    }

    setSaving(true);
    setUpdateError(null);
    try {
      const updated = await updateTicket(ticket.id, {
        assigneeId: nextAssigneeId,
      });
      setTicket(updated);
      message.success(
        updated.assignee
          ? `Assigned to ${updated.assignee.name}`
          : "Ticket unassigned"
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to update assignee.";
      setUpdateError(errMsg);
      message.error(errMsg);
    } finally {
      setSaving(false);
    }
  }

  const isLegacySelfAssigned =
    Boolean(ticket?.assignee) &&
    ticket?.assignee?.id === ticket?.createdBy.id;

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate("/admin/tickets")}
        style={{ paddingLeft: 0 }}
      >
        Back to Dashboard
      </Button>

      {loading ? (
        <Card>
          <div style={{ padding: "48px 0", textAlign: "center" }}>
            <Spin tip="Loading ticket details..." size="large" />
          </div>
        </Card>
      ) : loadError ? (
        <ErrorPage
          status={loadErrorStatus}
          message={loadError}
          onRetry={() => void loadData()}
          embedded
        />
      ) : ticket ? (
        <>
          {updateError && (
            <Alert
              type="error"
              showIcon
              closable
              message="Update Rejected"
              description={updateError}
              onClose={() => setUpdateError(null)}
            />
          )}

          {isLegacySelfAssigned && (
            <Alert
              type="warning"
              showIcon
              message="Ticket is currently assigned to its own submitter"
              description="Self-assignment is disabled. Please reassign this ticket to another team member or set it to Unassigned."
            />
          )}

          <Row gutter={[20, 20]}>
            <Col xs={24} lg={16}>
              <Space
                direction="vertical"
                size="middle"
                style={{ width: "100%" }}
              >
                <TicketStatusTracker
                  status={ticket.status}
                  assigneeName={ticket.assignee?.name}
                />

                <Card>
                  <Descriptions
                    title={ticket.title}
                    bordered
                    column={1}
                    labelStyle={{ width: 150, fontWeight: 600 }}
                  >
                    <Descriptions.Item label="Ticket ID">
                      <Typography.Text code>{ticket.id}</Typography.Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Category">
                      <Tag>{ticket.category}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Submitted By">
                      {ticket.createdBy.email
                        ? `${ticket.createdBy.name} (${ticket.createdBy.email})`
                        : ticket.createdBy.name}
                    </Descriptions.Item>
                    <Descriptions.Item label="Created At">
                      {new Date(ticket.createdAt).toLocaleString()}
                    </Descriptions.Item>
                    <Descriptions.Item label="Status">
                      <StatusBadge status={ticket.status} />
                    </Descriptions.Item>
                    <Descriptions.Item label="AI Result">
                      <AiResultBadge aiResult={ticket.aiResult} />
                    </Descriptions.Item>
                    <Descriptions.Item label="Description">
                      <Typography.Paragraph
                        style={{ margin: 0, whiteSpace: "pre-wrap" }}
                      >
                        {ticket.description}
                      </Typography.Paragraph>
                    </Descriptions.Item>
                    <Descriptions.Item label="Attachments">
                      {ticket.attachments && ticket.attachments.length > 0 ? (
                        <Space direction="vertical" size={4}>
                          {ticket.attachments.map((file) => (
                            <a
                              key={file.name}
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Space size={6}>
                                <PaperClipOutlined />
                                <span>{file.name}</span>
                              </Space>
                            </a>
                          ))}
                        </Space>
                      ) : (
                        <Typography.Text type="secondary">None</Typography.Text>
                      )}
                    </Descriptions.Item>
                  </Descriptions>
                </Card>

                <TicketRepliesSection ticket={ticket} />
              </Space>
            </Col>

            <Col xs={24} lg={8}>
              <Card title="Ticket Controls">
                <Space
                  direction="vertical"
                  size="middle"
                  style={{ width: "100%" }}
                >
                  <div>
                    <Typography.Text
                      strong
                      style={{ display: "block", marginBottom: 6 }}
                    >
                      Status
                    </Typography.Text>
                    <Select
                      value={ticket.status}
                      onChange={(value) => void handleStatusChange(value)}
                      disabled={saving}
                      style={{ width: "100%" }}
                      options={STATUS_OPTIONS.map((statusOption) => ({
                        value: statusOption,
                        label: statusOption,
                      }))}
                    />
                  </div>

                  <div>
                    <Typography.Text
                      strong
                      style={{ display: "block", marginBottom: 6 }}
                    >
                      Assignee
                    </Typography.Text>
                    <Select
                      value={ticket.assignee?.id ?? ""}
                      onChange={(value) => void handleAssigneeChange(value)}
                      disabled={saving}
                      style={{ width: "100%" }}
                      options={[
                        { value: "", label: "Unassigned" },
                        ...users.map((user) => {
                          const isSubmitter = user.id === ticket.createdBy.id;
                          return {
                            value: user.id,
                            label: isSubmitter
                              ? `${user.name} (Submitter — cannot self-assign)`
                              : `${user.name} (${user.role})`,
                            disabled: isSubmitter,
                          };
                        }),
                      ]}
                    />
                    <Typography.Text
                      type="secondary"
                      style={{
                        display: "block",
                        marginTop: 6,
                        fontSize: 12,
                      }}
                    >
                      Ticket submitter cannot be assigned to their own ticket.
                    </Typography.Text>
                  </div>

                  {saving && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Saving changes...
                    </Typography.Text>
                  )}
                </Space>
              </Card>
            </Col>
          </Row>
        </>
      ) : null}
    </Space>
  );
}
