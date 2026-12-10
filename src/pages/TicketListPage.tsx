import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Empty, Space, Table, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getTickets } from "../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../components/Badges";
import type { Ticket } from "../types/ticket";

export function TicketListPage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const columns: ColumnsType<Ticket> = [
    {
      title: "Title",
      dataIndex: "title",
      key: "title",
      render: (title: string, record) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{title}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.id}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 150,
      render: (status: Ticket["status"]) => <StatusBadge status={status} />,
    },
    {
      title: "Assignee",
      dataIndex: "assignee",
      key: "assignee",
      width: 180,
      render: (assignee: Ticket["assignee"]) =>
        assignee ? (
          <Typography.Text>{assignee.name}</Typography.Text>
        ) : (
          <Typography.Text type="secondary" italic>
            Unassigned
          </Typography.Text>
        ),
    },
    {
      title: "AI Result",
      dataIndex: "aiResult",
      key: "aiResult",
      width: 240,
      render: (aiResult: string) => <AiResultBadge aiResult={aiResult} />,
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
            Service Desk Tickets
          </Typography.Title>
          <Typography.Text type="secondary">
            Track incoming requests, AI triage results, and resolution status.
          </Typography.Text>
        </div>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => navigate("/create")}
        >
          Create Ticket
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
              onClick={() => void loadTickets()}
            >
              Retry
            </Button>
          }
        />
      )}

      <Card styles={{ body: { padding: 0 } }}>
        <Table<Ticket>
          rowKey="id"
          columns={columns}
          dataSource={tickets}
          loading={loading}
          pagination={false}
          scroll={{ x: 640 }}
          rowClassName="ticket-table-row"
          onRow={(record) => ({
            onClick: () => navigate(`/tickets/${record.id}`),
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
                  onClick={() => navigate("/create")}
                >
                  Create Ticket
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>
    </Space>
  );
}
