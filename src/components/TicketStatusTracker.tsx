import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  StopOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { Space, Steps, Tag, Typography, theme } from "antd";
import type { TicketStatus } from "../types/ticket";

interface TicketStatusTrackerProps {
  status: TicketStatus;
  assigneeName?: string | null;
}

export function TicketStatusTracker({
  status,
  assigneeName,
}: TicketStatusTrackerProps) {
  const { token } = theme.useToken();

  const isClosed = status === "Closed";
  const currentStep =
    status === "Open" ? 0 : status === "In Progress" ? 1 : 2;

  const statusMeta: Record<
    TicketStatus,
    { color: string; bg: string; border: string; summary: string }
  > = {
    Open: {
      color: token.colorInfo,
      bg: token.colorInfoBg,
      border: token.colorInfoBorder,
      summary: assigneeName
        ? `Assigned to ${assigneeName} — awaiting work to begin.`
        : "Ticket is open and waiting to be assigned.",
    },
    "In Progress": {
      color: token.colorWarning,
      bg: token.colorWarningBg,
      border: token.colorWarningBorder,
      summary: assigneeName
        ? `${assigneeName} is actively working on this ticket.`
        : "Support team is actively investigating this ticket.",
    },
    Completed: {
      color: token.colorSuccess,
      bg: token.colorSuccessBg,
      border: token.colorSuccessBorder,
      summary: "This ticket has been resolved and marked as completed.",
    },
    Closed: {
      color: token.colorTextSecondary,
      bg: token.colorFillAlter,
      border: token.colorBorderSecondary,
      summary: "This ticket has been closed and no further transitions apply.",
    },
  };

  const activeMeta = statusMeta[status];

  const items = isClosed
    ? [
        {
          title: "Open",
          description: "Submitted",
          status: "finish" as const,
          icon: <ClockCircleOutlined />,
        },
        {
          title: "Closed",
          description: "Ticket closed",
          status: "error" as const,
          icon: <StopOutlined />,
        },
      ]
    : [
        {
          title: "Open",
          description: status === "Open" ? "Current stage" : "Submitted",
          status:
            currentStep > 0 ? ("finish" as const) : ("process" as const),
          icon: <ClockCircleOutlined />,
        },
        {
          title: "In Progress",
          description:
            status === "In Progress"
              ? "Active work"
              : currentStep > 1
              ? "Handled"
              : "Pending",
          status:
            currentStep > 1
              ? ("finish" as const)
              : currentStep === 1
              ? ("process" as const)
              : ("wait" as const),
          icon: <SyncOutlined spin={status === "In Progress"} />,
        },
        {
          title: "Completed",
          description:
            status === "Completed" ? "Resolved" : "Awaiting resolution",
          status:
            status === "Completed" ? ("finish" as const) : ("wait" as const),
          icon: <CheckCircleOutlined />,
        },
      ];

  return (
    <div
      style={{
        padding: "16px 18px",
        borderRadius: 10,
        background: token.colorFillAlter,
        border: `1px solid ${token.colorBorderSecondary}`,
        transition: "all 0.25s ease",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        <Typography.Text strong style={{ fontSize: 13 }}>
          Live Ticket Progress
        </Typography.Text>
        <Tag
          color={
            status === "Open"
              ? "blue"
              : status === "In Progress"
              ? "orange"
              : status === "Completed"
              ? "green"
              : "default"
          }
          icon={
            status === "Open" ? (
              <ClockCircleOutlined />
            ) : status === "In Progress" ? (
              <SyncOutlined spin />
            ) : status === "Completed" ? (
              <CheckCircleOutlined />
            ) : (
              <StopOutlined />
            )
          }
          style={{ margin: 0, fontWeight: 600 }}
        >
          {status}
        </Tag>
      </div>

      <Steps
        size="small"
        current={isClosed ? 1 : currentStep}
        items={items}
        style={{ marginBottom: 14 }}
      />

      <div
        style={{
          padding: "8px 12px",
          borderRadius: 8,
          background: activeMeta.bg,
          border: `1px solid ${activeMeta.border}`,
        }}
      >
        <Space size={8}>
          <Typography.Text style={{ fontSize: 12, color: activeMeta.color }}>
            {activeMeta.summary}
          </Typography.Text>
        </Space>
      </div>
    </div>
  );
}
