import { ReloadOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuditLogs, getTickets } from "../api/ticketApi";
import { useAuth } from "../context/AuthContext";
import type { AuditAction, AuditLogEntry } from "../types/ticket";

const ACTION_TAG_COLOR: Record<AuditAction, string> = {
  CREATED: "blue",
  STATUS_CHANGED: "orange",
  ASSIGNED: "cyan",
  CLOSED: "default",
  AI_TRIAGED: "purple",
};

const ACTION_OPTIONS: { value: "ALL" | AuditAction; label: string }[] = [
  { value: "ALL", label: "All Actions" },
  { value: "CREATED", label: "CREATED" },
  { value: "AI_TRIAGED", label: "AI_TRIAGED" },
  { value: "ASSIGNED", label: "ASSIGNED" },
  { value: "STATUS_CHANGED", label: "STATUS_CHANGED" },
  { value: "CLOSED", label: "CLOSED" },
];

export function AuditLogPage() {
  const { user } = useAuth();
  const { token } = theme.useToken();
  const isAdmin = user?.role === "admin";

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState<"ALL" | AuditAction>("ALL");
  const [ticketSearch, setTicketSearch] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allLogs, allTickets] = await Promise.all([
        getAuditLogs(),
        isAdmin ? Promise.resolve([]) : getTickets(),
      ]);

      if (isAdmin) {
        setLogs(allLogs);
      } else {
        const myTicketIds = new Set(
          allTickets
            .filter(
              (t) =>
                t.createdBy.id === user?.id ||
                t.createdBy.email.toLowerCase() === user?.email.toLowerCase()
            )
            .map((t) => t.id)
        );
        const myLogs = allLogs.filter(
          (entry) =>
            myTicketIds.has(entry.ticketId) ||
            entry.actorName.toLowerCase() === user?.name.toLowerCase()
        );
        setLogs(myLogs);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load audit logs."
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const query = ticketSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      const matchesAction =
        actionFilter === "ALL" || entry.action === actionFilter;
      const matchesTicket =
        !query ||
        entry.ticketId.toLowerCase().includes(query) ||
        entry.ticketTitle.toLowerCase().includes(query);
      return matchesAction && matchesTicket;
    });
  }, [logs, actionFilter, ticketSearch]);

  const columns: ColumnsType<AuditLogEntry> = [
    {
      title: "Timestamp",
      dataIndex: "timestamp",
      key: "timestamp",
      width: 190,
      render: (ts: string) => new Date(ts).toLocaleString(),
    },
    {
      title: "Ticket ID",
      dataIndex: "ticketId",
      key: "ticketId",
      width: 110,
      render: (ticketId: string) => (
        <Tag style={{ whiteSpace: "nowrap", marginInlineEnd: 0 }}>{ticketId}</Tag>
      ),
    },
    {
      title: "Action",
      dataIndex: "action",
      key: "action",
      width: 150,
      render: (action: AuditAction) => (
        <Tag color={ACTION_TAG_COLOR[action]}>{action}</Tag>
      ),
    },
    {
      title: "Details",
      dataIndex: "details",
      key: "details",
      onCell: () => ({
        style: {
          minWidth: 220,
          wordBreak: "normal",
          overflowWrap: "break-word",
        },
      }),
      render: (details: string, record) => (
        <Space direction="vertical" size={0}>
          <Typography.Text>{details}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.ticketTitle}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Performed By",
      dataIndex: "actorName",
      key: "actorName",
      width: 230,
      render: (actorName: string, record) => (
        <div style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
          <span>{actorName}</span>
          <Tag color={record.actorRole === "admin" ? "purple" : "blue"}>
            {record.actorRole}
          </Tag>
        </div>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          {isAdmin ? "System Audit Log" : "My Activity & Audit Log"}
        </Typography.Title>
        <Typography.Text type="secondary">
          {isAdmin
            ? "Track every ticket creation, AI triage, assignment, status change, and closure across the system."
            : "Review recent activity and status updates on your submitted tickets."}
        </Typography.Text>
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
              onClick={() => void loadLogs()}
            >
              Retry
            </Button>
          }
        />
      )}

      <Card
        style={{ borderRadius: 12, border: `1px solid ${token.colorBorderSecondary}` }}
        styles={{ body: { padding: 0 } }}
      >
        {isAdmin && (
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
            <Select
              value={actionFilter}
              onChange={(val) => setActionFilter(val)}
              options={ACTION_OPTIONS}
              style={{ width: 200 }}
            />
            <Input.Search
              placeholder="Filter by Ticket ID or title"
              allowClear
              value={ticketSearch}
              onChange={(e) => setTicketSearch(e.target.value)}
              style={{ width: 280 }}
            />
          </div>
        )}

        <Table<AuditLogEntry>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={filteredLogs}
          loading={loading}
          pagination={{ pageSize: 8, hideOnSinglePage: true }}
          locale={{
            emptyText: (
              <Empty
                description="No audit log entries found"
                style={{ padding: "24px 0" }}
              />
            ),
          }}
        />
      </Card>
    </Space>
  );
}
