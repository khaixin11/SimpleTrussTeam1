import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  ReloadOutlined,
  SettingOutlined,
  StopOutlined,
  SyncOutlined,
  TagsOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Popconfirm,
  Row,
  Segmented,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteTicket, getTickets, updateTicket } from "../../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../../components/Badges";
import type { Ticket, TicketStatus } from "../../types/ticket";

type FilterTab = "All" | TicketStatus;

export function AdminTicketsPage() {
  const navigate = useNavigate();
  const { message } = App.useApp();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterTab>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [closingId, setClosingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTickets();
      setTickets(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load tickets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function handleDeleteTicket(ticketId: string) {
    setDeletingId(ticketId);
    try {
      await deleteTicket(ticketId);
      setTickets((prev) => prev.filter((item) => item.id !== ticketId));
      message.success("Ticket deleted");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to delete ticket."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCloseTicket(ticketId: string) {
    setClosingId(ticketId);
    try {
      const updated = await updateTicket(ticketId, { status: "Closed" });
      setTickets((prev) =>
        prev.map((item) => (item.id === ticketId ? updated : item))
      );
      message.success("Ticket closed");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to close ticket."
      );
    } finally {
      setClosingId(null);
    }
  }

  const counts = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((t) => t.status === "Open").length,
      inProgress: tickets.filter((t) => t.status === "In Progress").length,
      completed: tickets.filter((t) => t.status === "Completed").length,
      closed: tickets.filter((t) => t.status === "Closed").length,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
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
  }, [tickets, statusFilter, searchQuery]);

  const columns: ColumnsType<Ticket> = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      width: 115,
      render: (id: string) => (
        <Tag style={{ whiteSpace: "nowrap", margin: 0 }}>{id}</Tag>
      ),
    },
    {
      title: "Title",
      dataIndex: "title",
      key: "title",
      onCell: () => ({
        style: {
          minWidth: 260,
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
              navigate(`/admin/tickets/${record.id}`);
            }}
          >
            {title}
          </span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Submitted by {record.createdBy.name}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      width: 165,
      render: (category: string) => <Tag>{category}</Tag>,
    },
    {
      title: "AI Result",
      dataIndex: "aiResult",
      key: "aiResult",
      width: 230,
      render: (aiResult: string) => <AiResultBadge aiResult={aiResult} />,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 130,
      render: (status: TicketStatus) => <StatusBadge status={status} />,
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
      width: 150,
      render: (assignee: Ticket["assignee"]) =>
        assignee ? (
          assignee.name
        ) : (
          <Typography.Text type="secondary" italic>
            Unassigned
          </Typography.Text>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 300,
      render: (_, record) => {
        const canClose =
          record.status === "Open" || record.status === "In Progress";

        return (
          <Space size="small" onClick={(e) => e.stopPropagation()}>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<SettingOutlined />}
              onClick={() => navigate(`/admin/tickets/${record.id}`)}
            >
              Manage
            </Button>
            {canClose && (
              <Popconfirm
                title="Close this ticket?"
                description="Mark as Closed for spam or unrelated requests."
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
            <Popconfirm
              title="Delete this ticket?"
              description="This permanently removes the ticket and its attached file."
              onConfirm={() => void handleDeleteTicket(record.id)}
              okText="Delete"
              okButtonProps={{ danger: true }}
              cancelText="Cancel"
            >
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                loading={deletingId === record.id}
              >
                Delete
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Admin Ticket Dashboard
        </Typography.Title>
        <Typography.Text type="secondary">
          Monitor incoming service desk tickets, AI classifications, and team
          assignments.
        </Typography.Text>
      </div>

      <Row gutter={[12, 12]}>
        <Col xs={12} sm={8} md={4}>
          <Card style={{ borderRadius: 12 }}>
            <Statistic
              title="Total"
              value={counts.total}
              prefix={<TagsOutlined style={{ color: "#475569" }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card style={{ borderRadius: 12 }}>
            <Statistic
              title="Open"
              value={counts.open}
              prefix={<ClockCircleOutlined style={{ color: "#2563eb" }} />}
              valueStyle={{ color: "#2563eb" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card style={{ borderRadius: 12 }}>
            <Statistic
              title="In Progress"
              value={counts.inProgress}
              prefix={<SyncOutlined style={{ color: "#d97706" }} />}
              valueStyle={{ color: "#d97706" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={5}>
          <Card style={{ borderRadius: 12 }}>
            <Statistic
              title="Completed"
              value={counts.completed}
              prefix={<CheckCircleOutlined style={{ color: "#059669" }} />}
              valueStyle={{ color: "#059669" }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={5}>
          <Card style={{ borderRadius: 12 }}>
            <Statistic
              title="Closed"
              value={counts.closed}
              prefix={<StopOutlined style={{ color: "#64748b" }} />}
              valueStyle={{ color: "#64748b" }}
            />
          </Card>
        </Col>
      </Row>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => void loadTickets()}
            >
              Retry
            </Button>
          }
        />
      )}

      <Card
        style={{ borderRadius: 12, border: "1px solid #f0f0f0" }}
        styles={{ body: { padding: 0 } }}
      >
        <div
          style={{
            padding: "14px 16px",
            borderBottom: "1px solid #f0f0f0",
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
            options={[
              { label: `All (${counts.total})`, value: "All" },
              { label: `Open (${counts.open})`, value: "Open" },
              {
                label: `In Progress (${counts.inProgress})`,
                value: "In Progress",
              },
              {
                label: `Completed (${counts.completed})`,
                value: "Completed",
              },
              { label: `Closed (${counts.closed})`, value: "Closed" },
            ]}
          />
          <Input.Search
            placeholder="Search by ID, title, or requester"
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
          scroll={{ x: 1120 }}
          rowClassName="ticket-table-row"
          onRow={(record) => ({
            onClick: () => navigate(`/admin/tickets/${record.id}`),
          })}
          locale={{
            emptyText: (
              <Empty
                description="No tickets match this filter"
                style={{ padding: "24px 0" }}
              />
            ),
          }}
        />
      </Card>
    </Space>
  );
}
