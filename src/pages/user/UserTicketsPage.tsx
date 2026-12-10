import {
  EyeOutlined,
  PaperClipOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Descriptions,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getErrorStatus } from "../../api/apiError";
import {
  getTicketById,
  getTickets,
  updateTicket,
} from "../../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../../components/Badges";
import { TicketRepliesSection } from "../../components/TicketRepliesSection";
import { TicketStatusTracker } from "../../components/TicketStatusTracker";
import { useAuth } from "../../context/AuthContext";
import { ErrorPage } from "../ErrorPage";
import type { Ticket, TicketStatus } from "../../types/ticket";

type FilterTab = "All" | TicketStatus;
type ScopeTab = "submitted" | "assigned";

const STATUS_OPTIONS: TicketStatus[] = [
  "Open",
  "In Progress",
  "Completed",
  "Closed",
];

export function UserTicketsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const initialScope: ScopeTab =
    searchParams.get("tab") === "assigned" ? "assigned" : "submitted";

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number>(500);
  const [scopeTab, setScopeTab] = useState<ScopeTab>(initialScope);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [modalUpdateError, setModalUpdateError] = useState<string | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterTab>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const loadMyTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allTickets = await getTickets();
      const relevant = allTickets.filter(
        (t) =>
          t.createdBy.id === user?.id ||
          (user?.email &&
            t.createdBy.email.toLowerCase() === user.email.toLowerCase()) ||
          t.assignee?.id === user?.id
      );
      setTickets(relevant);
    } catch (err) {
      setErrorStatus(getErrorStatus(err, 500));
      setError(
        err instanceof Error ? err.message : "Failed to load your tickets."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMyTickets();
  }, [loadMyTickets]);

  // Sync URL query params (?tab=assigned&open=<ticketId>) from assigned notification popup
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "assigned" || tabParam === "submitted") {
      setScopeTab(tabParam);
    }
    const openId = searchParams.get("open");
    if (openId && tickets.length > 0) {
      const found = tickets.find((t) => t.id === openId);
      if (found) {
        setSelectedTicket(found);
        setModalUpdateError(null);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("open");
        setSearchParams(nextParams, { replace: true });
      }
    }
  }, [searchParams, tickets, setSearchParams]);

  // Refresh selected ticket from backend whenever the modal opens so status is always live
  const openTicketModal = useCallback(async (ticket: Ticket) => {
    setSelectedTicket(ticket);
    setModalUpdateError(null);
    try {
      const fresh = await getTicketById(ticket.id);
      setSelectedTicket(fresh);
      setTickets((prev) =>
        prev.map((item) => (item.id === fresh.id ? fresh : item))
      );
    } catch {
      // Keep the already loaded ticket snapshot if refresh fails
    }
  }, []);

  async function handleStatusChange(ticketId: string, nextStatus: TicketStatus) {
    setSavingStatus(true);
    setModalUpdateError(null);
    try {
      const updated = await updateTicket(ticketId, { status: nextStatus });
      setTickets((prev) =>
        prev.map((item) => (item.id === ticketId ? updated : item))
      );
      setSelectedTicket((prev) => (prev?.id === ticketId ? updated : prev));
      message.success(`Status updated to ${updated.status}`);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to update status.";
      setModalUpdateError(errMsg);
      message.error(errMsg);
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleCloseTicket(ticketId: string) {
    setClosingId(ticketId);
    setModalUpdateError(null);
    try {
      const updated = await updateTicket(ticketId, { status: "Closed" });
      setTickets((prev) =>
        prev.map((item) => (item.id === ticketId ? updated : item))
      );
      if (selectedTicket?.id === ticketId) {
        setSelectedTicket(updated);
      }
      message.success("Ticket closed");
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to close ticket.";
      setModalUpdateError(errMsg);
      message.error(errMsg);
    } finally {
      setClosingId(null);
    }
  }

  const submittedTickets = useMemo(
    () =>
      tickets.filter(
        (t) =>
          t.createdBy.id === user?.id ||
          (user?.email &&
            t.createdBy.email.toLowerCase() === user.email.toLowerCase())
      ),
    [tickets, user]
  );

  const assignedToMeTickets = useMemo(
    () => tickets.filter((t) => t.assignee?.id === user?.id),
    [tickets, user]
  );

  const activeAssignedCount = useMemo(
    () =>
      assignedToMeTickets.filter(
        (t) => t.status === "Open" || t.status === "In Progress"
      ).length,
    [assignedToMeTickets]
  );

  const scopedTickets =
    scopeTab === "assigned" ? assignedToMeTickets : submittedTickets;

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return scopedTickets.filter((t) => {
      const matchesStatus =
        statusFilter === "All" || t.status === statusFilter;
      const matchesQuery =
        !query ||
        t.id.toLowerCase().includes(query) ||
        t.title.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query) ||
        t.createdBy.name.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [scopedTickets, statusFilter, searchQuery]);

  const isSelectedAssignee =
    Boolean(selectedTicket) && selectedTicket?.assignee?.id === user?.id;
  const canCloseSelected =
    Boolean(selectedTicket) &&
    (selectedTicket?.status === "Open" ||
      selectedTicket?.status === "In Progress");

  const columns: ColumnsType<Ticket> = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      width: 105,
      render: (id: string) => (
        <Tag style={{ whiteSpace: "nowrap", marginInlineEnd: 0 }}>{id}</Tag>
      ),
    },
    {
      title: "Title",
      dataIndex: "title",
      key: "title",
      onCell: () => ({
        style: {
          minWidth: 220,
          wordBreak: "normal",
          overflowWrap: "break-word",
        },
      }),
      render: (title: string, record) => (
        <Space direction="vertical" size={0}>
          <span
            className="ticket-title-link"
            onClick={(e) => {
              e.stopPropagation();
              void openTicketModal(record);
            }}
          >
            {title}
          </span>
          {scopeTab === "assigned" && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Submitted by {record.createdBy.name}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      width: 155,
      render: (category: string) => <Tag>{category}</Tag>,
    },
    {
      title: "AI Result",
      dataIndex: "aiResult",
      key: "aiResult",
      width: 215,
      render: (aiResult: string) => <AiResultBadge aiResult={aiResult} />,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 125,
      render: (status: TicketStatus) => <StatusBadge status={status} />,
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
      width: 155,
      render: (assignee: Ticket["assignee"]) =>
        assignee ? (
          <Space size={6}>
            <span style={{ whiteSpace: "nowrap" }}>{assignee.name}</span>
            {assignee.id === user?.id && (
              <Tag color="cyan" style={{ margin: 0 }}>
                You
              </Tag>
            )}
          </Space>
        ) : (
          <Typography.Text type="secondary" italic>
            Unassigned
          </Typography.Text>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 190,
      render: (_, record) => {
        const canClose =
          record.status === "Open" || record.status === "In Progress";

        return (
          <Space size="small" onClick={(e) => e.stopPropagation()}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => void openTicketModal(record)}
            >
              {record.assignee?.id === user?.id ? "Manage" : "View"}
            </Button>
            {canClose && (
              <Popconfirm
                title="Close this ticket?"
                description={
                  record.assignee?.id === user?.id
                    ? "Mark this assigned ticket as Closed."
                    : "Use this if you submitted the ticket by mistake."
                }
                onConfirm={() => void handleCloseTicket(record.id)}
                okText="Close Ticket"
                cancelText="Cancel"
              >
                <Button
                  size="small"
                  danger
                  icon={<StopOutlined />}
                  loading={closingId === record.id}
                >
                  Close
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            {scopeTab === "assigned"
              ? "Tasks Assigned to Me"
              : "My Submitted Tickets"}
          </Typography.Title>
          <Typography.Text type="secondary">
            {scopeTab === "assigned"
              ? "Reply to tickets assigned to you, update their progress, or close them."
              : "Track the live status, replies, and AI triage results of your support requests."}
          </Typography.Text>
        </div>

        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void loadMyTickets()}
            loading={loading}
          >
            Refresh
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/user/create")}
          >
            New Ticket
          </Button>
        </Space>
      </div>

      <Segmented
        value={scopeTab}
        onChange={(val) => {
          const next = val as ScopeTab;
          setScopeTab(next);
          setSearchParams(next === "assigned" ? { tab: "assigned" } : {}, {
            replace: true,
          });
        }}
        options={[
          {
            value: "submitted",
            label: `Submitted by Me (${submittedTickets.length})`,
          },
          {
            value: "assigned",
            label: (
              <Space size={6}>
                <span>Assigned to Me</span>
                <Badge
                  count={activeAssignedCount}
                  size="small"
                  color={token.colorPrimary}
                />
              </Space>
            ),
          },
        ]}
      />

      {error && tickets.length === 0 ? (
        <ErrorPage
          status={errorStatus}
          message={error}
          onRetry={() => void loadMyTickets()}
          embedded
        />
      ) : (
        <>
          {error && (
            <Alert
              type="error"
              showIcon
              message={error}
              action={
                <Button
                  size="small"
                  icon={<ReloadOutlined />}
                  onClick={() => void loadMyTickets()}
                >
                  Retry
                </Button>
              }
            />
          )}

          <Card
        style={{
          borderRadius: 12,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
        styles={{ body: { padding: 0 } }}
      >
        <div
          style={{
            padding: "14px 16px",
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <Segmented
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as FilterTab)}
            options={["All", "Open", "In Progress", "Completed", "Closed"]}
          />
          <Input.Search
            placeholder="Search by ID, title, or category"
            allowClear
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: 280 }}
          />
        </div>

        <Table<Ticket>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={filteredTickets}
          loading={loading}
          pagination={{ pageSize: 8, hideOnSinglePage: true }}
          rowClassName="ticket-table-row"
          onRow={(record) => ({
            onClick: () => void openTicketModal(record),
          })}
          locale={{
            emptyText: (
              <Empty
                description={
                  scopeTab === "assigned"
                    ? "No tickets assigned to you yet"
                    : "No tickets found"
                }
                style={{ padding: "24px 0" }}
              >
                {scopeTab === "submitted" && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => navigate("/user/home")}
                  >
                    Report an Issue
                  </Button>
                )}
              </Empty>
            ),
          }}
        />
      </Card>
        </>
      )}

      <Modal
        open={Boolean(selectedTicket)}
        title={
          selectedTicket ? (
            <Space size={8} wrap>
              <span>{selectedTicket.title}</span>
              {isSelectedAssignee && <Tag color="cyan">Assigned to You</Tag>}
            </Space>
          ) : null
        }
        onCancel={() => {
          setSelectedTicket(null);
          setModalUpdateError(null);
        }}
        footer={[
          canCloseSelected && selectedTicket ? (
            <Popconfirm
              key="close-ticket"
              title="Close this ticket?"
              description="Once closed, status transitions cannot be reversed."
              onConfirm={() => void handleCloseTicket(selectedTicket.id)}
              okText="Close Ticket"
              cancelText="Cancel"
            >
              <Button
                danger
                icon={<StopOutlined />}
                loading={closingId === selectedTicket.id}
              >
                Close Ticket
              </Button>
            </Popconfirm>
          ) : null,
          <Button
            key="dismiss"
            onClick={() => {
              setSelectedTicket(null);
              setModalUpdateError(null);
            }}
          >
            Done
          </Button>,
        ]}
        width={760}
      >
        {selectedTicket && (
          <Space direction="vertical" size="middle" style={{ width: "100%" }}>
            <TicketStatusTracker
              status={selectedTicket.status}
              assigneeName={selectedTicket.assignee?.name}
            />

            {modalUpdateError && (
              <Alert
                type="error"
                showIcon
                closable
                message={modalUpdateError}
                onClose={() => setModalUpdateError(null)}
              />
            )}

            {isSelectedAssignee && (
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: 10,
                  background: token.colorBgContainer,
                  border: `1px solid ${token.colorBorderSecondary}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <Typography.Text strong style={{ display: "block" }}>
                    Assignee Status Control
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Update this ticket&apos;s progress (Open → In Progress → Completed or Closed).
                  </Typography.Text>
                </div>
                <Select
                  value={selectedTicket.status}
                  onChange={(value) =>
                    void handleStatusChange(selectedTicket.id, value)
                  }
                  disabled={
                    savingStatus ||
                    selectedTicket.status === "Completed" ||
                    selectedTicket.status === "Closed"
                  }
                  loading={savingStatus}
                  style={{ width: 170 }}
                  options={STATUS_OPTIONS.map((statusOption) => ({
                    value: statusOption,
                    label: statusOption,
                  }))}
                />
              </div>
            )}

            <Descriptions
              bordered
              column={1}
              size="small"
              labelStyle={{ width: 130, fontWeight: 600 }}
            >
              <Descriptions.Item label="Ticket ID">
                <Typography.Text code>{selectedTicket.id}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="Category">
                <Tag>{selectedTicket.category}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Submitted By">
                {selectedTicket.createdBy.name}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <StatusBadge status={selectedTicket.status} />
              </Descriptions.Item>
              <Descriptions.Item label="AI Result">
                <AiResultBadge aiResult={selectedTicket.aiResult} />
              </Descriptions.Item>
              <Descriptions.Item label="Assignee">
                {selectedTicket.assignee ? (
                  selectedTicket.assignee.name
                ) : (
                  <Typography.Text type="secondary" italic>
                    Unassigned
                  </Typography.Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Created">
                {new Date(selectedTicket.createdAt).toLocaleString()}
              </Descriptions.Item>
              <Descriptions.Item label="Description">
                <Typography.Paragraph
                  style={{ margin: 0, whiteSpace: "pre-wrap" }}
                >
                  {selectedTicket.description}
                </Typography.Paragraph>
              </Descriptions.Item>
              <Descriptions.Item label="Attachments">
                {selectedTicket.attachments &&
                selectedTicket.attachments.length > 0 ? (
                  <Space direction="vertical" size={4}>
                    {selectedTicket.attachments.map((file) => (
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

            <TicketRepliesSection ticket={selectedTicket} />
          </Space>
        )}
      </Modal>
    </Space>
  );
}
