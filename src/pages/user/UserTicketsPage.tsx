import {
  DeleteOutlined,
  EyeOutlined,
  PaperClipOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteTicket, getTickets, updateTicket } from "../../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../../components/Badges";
import { useAuth } from "../../context/AuthContext";
import type { Ticket, TicketStatus } from "../../types/ticket";

type FilterTab = "All" | TicketStatus;

export function UserTicketsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { message } = App.useApp();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterTab>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const loadMyTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allTickets = await getTickets();
      const mine = allTickets.filter(
        (t) =>
          t.createdBy.id === user?.id ||
          t.createdBy.email.toLowerCase() === user?.email.toLowerCase()
      );
      setTickets(mine);
    } catch (err) {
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
      if (selectedTicket?.id === ticketId) {
        setSelectedTicket(updated);
      }
      message.success("Ticket closed");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to close ticket."
      );
    } finally {
      setClosingId(null);
    }
  }

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchesStatus =
        statusFilter === "All" || t.status === statusFilter;
      const matchesQuery =
        !query ||
        t.id.toLowerCase().includes(query) ||
        t.title.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query);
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
        <span
          className="ticket-title-link"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedTicket(record);
          }}
        >
          {title}
        </span>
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
      width: 290,
      render: (_, record) => {
        const canClose =
          record.status === "Open" || record.status === "In Progress";

        return (
          <Space size="small" onClick={(e) => e.stopPropagation()}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setSelectedTicket(record)}
            >
              View
            </Button>
            {canClose && (
              <Popconfirm
                title="Close this ticket?"
                description="Use this if you submitted the ticket by mistake."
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
            {record.status === "Open" && (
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
            My Submitted Tickets
          </Typography.Title>
          <Typography.Text type="secondary">
            Track the status and AI triage results of your support requests.
          </Typography.Text>
        </div>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => navigate("/user/create")}
        >
          New Ticket
        </Button>
      </div>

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
          scroll={{ x: 1120 }}
          rowClassName="ticket-table-row"
          onRow={(record) => ({
            onClick: () => setSelectedTicket(record),
          })}
          locale={{
            emptyText: (
              <Empty
                description="No tickets found"
                style={{ padding: "24px 0" }}
              >
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => navigate("/user/home")}
                >
                  Report an Issue
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>

      <Modal
        open={Boolean(selectedTicket)}
        title={selectedTicket?.title}
        onCancel={() => setSelectedTicket(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedTicket(null)}>
            Close
          </Button>,
        ]}
        width={640}
      >
        {selectedTicket && (
          <Descriptions
            bordered
            column={1}
            labelStyle={{ width: 130, fontWeight: 600 }}
          >
            <Descriptions.Item label="Ticket ID">
              <Typography.Text code>{selectedTicket.id}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label="Category">
              <Tag>{selectedTicket.category}</Tag>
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
              <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>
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
        )}
      </Modal>
    </Space>
  );
}
