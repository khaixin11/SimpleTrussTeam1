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
import { getAuditLogs, getTickets, USE_MOCK } from "../api/ticketApi";
import { useAuth } from "../context/AuthContext";
import type { AuditAction, AuditLogEntry, Role } from "../types/ticket";

const ACTION_TAG_COLOR: Record<AuditAction, string> = {
  CREATED: "blue",
  STATUS_CHANGED: "orange",
  ASSIGNED: "cyan",
  CLOSED: "default",
  AI_TRIAGED: "purple",
  DELETED: "red",
};

const ACTION_OPTIONS: { value: "ALL" | AuditAction; label: string }[] = [
  { value: "ALL", label: "All Actions" },
  { value: "CREATED", label: "CREATED" },
  { value: "AI_TRIAGED", label: "AI_TRIAGED" },
  { value: "ASSIGNED", label: "ASSIGNED" },
  { value: "STATUS_CHANGED", label: "STATUS_CHANGED" },
  { value: "CLOSED", label: "CLOSED" },
  { value: "DELETED", label: "DELETED" },
];

const ROLE_OPTIONS: { value: "ALL" | Role; label: string }[] = [
  { value: "ALL", label: "All Roles" },
  { value: "admin", label: "Admin" },
  { value: "user", label: "User" },
];

export function AuditLogPage() {
  const { user } = useAuth();
  const { token } = theme.useToken();
  const isAdmin = user?.role === "admin";

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState<"ALL" | AuditAction>("ALL");
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [ticketSearch, setTicketSearch] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!USE_MOCK) {
        // Real backend strictly scopes /audit-logs per signed-in account:
        // Admin receives all system logs; Client receives only logs for their own account/tickets.
        const scopedLogs = await getAuditLogs();
        setLogs(scopedLogs);
      } else if (isAdmin) {
        const allLogs = await getAuditLogs();
        setLogs(allLogs);
      } else {
        const [allLogs, allTickets] = await Promise.all([
          getAuditLogs(),
          getTickets(),
        ]);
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
      const matchesRole =
        !isAdmin || roleFilter === "ALL" || entry.actorRole === roleFilter;
      const matchesSearch =
        !query ||
        entry.ticketId.toLowerCase().includes(query) ||
        entry.ticketTitle.toLowerCase().includes(query) ||
        entry.details.toLowerCase().includes(query) ||
        (isAdmin && entry.actorName.toLowerCase().includes(query));
      return matchesAction && matchesRole && matchesSearch;
    });
  }, [logs, actionFilter, roleFilter, ticketSearch, isAdmin]);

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
        <Tag style={{ whiteSpace: "nowrap", marginInlineEnd: 0 }}>
          {ticketId}
        </Tag>
      ),
    },
    {
      title: "Action",
      dataIndex: "action",
      key: "action",
      width: 155,
      render: (action: AuditAction) => (
        <Tag color={ACTION_TAG_COLOR[action] ?? "default"}>{action}</Tag>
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
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            whiteSpace: "nowrap",
          }}
        >
          <span>{actorName}</span>
          <Tag
            color={record.actorRole === "admin" ? "purple" : "blue"}
            style={{ margin: 0 }}
          >
            {record.actorRole === "admin" ? "Admin" : "User"}
          </Tag>
        </div>
      ),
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
            {isAdmin ? "System Audit Log" : "My Activity & Audit Log"}
          </Typography.Title>
          <Typography.Text type="secondary">
            {isAdmin
              ? "Track every ticket creation, AI triage, assignment, status change, closure, and deletion across all accounts."
              : `Review recent activity and status updates for your account (${user?.name ?? "User"}).`}
          </Typography.Text>
        </div>

        <Button
          icon={<ReloadOutlined />}
          onClick={() => void loadLogs()}
          loading={loading}
        >
          Refresh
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
              onClick={() => void loadLogs()}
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
          <Space size="small" wrap>
            <Select
              value={actionFilter}
              onChange={(val) => setActionFilter(val)}
              options={ACTION_OPTIONS}
              style={{ width: 185 }}
            />
            {isAdmin && (
              <Select
                value={roleFilter}
                onChange={(val) => setRoleFilter(val)}
                options={ROLE_OPTIONS}
                style={{ width: 140 }}
              />
            )}
          </Space>

          <Input.Search
            placeholder={
              isAdmin
                ? "Filter by Ticket ID, title, or user"
                : "Filter by Ticket ID or title"
            }
            allowClear
            value={ticketSearch}
            onChange={(e) => setTicketSearch(e.target.value)}
            style={{ width: 280 }}
          />
        </div>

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
