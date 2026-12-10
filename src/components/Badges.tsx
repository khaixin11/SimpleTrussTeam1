import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  RobotOutlined,
  StopOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { Tag } from "antd";
import type { TicketStatus } from "../types/ticket";

const STATUS_CONFIG: Record<
  TicketStatus,
  { color: string; icon: JSX.Element }
> = {
  Open: {
    color: "blue",
    icon: <ClockCircleOutlined />,
  },
  "In Progress": {
    color: "orange",
    icon: <SyncOutlined />,
  },
  Completed: {
    color: "green",
    icon: <CheckCircleOutlined />,
  },
  Closed: {
    color: "default",
    icon: <StopOutlined />,
  },
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const config = STATUS_CONFIG[status];
  return (
    <Tag color={config.color} icon={config.icon}>
      {status}
    </Tag>
  );
}

export function AiResultBadge({ aiResult }: { aiResult: string }) {
  const isFallback =
    aiResult.toLowerCase().includes("unavailable") ||
    aiResult.toLowerCase().includes("unclassified");

  return (
    <Tag icon={<RobotOutlined />} color={isFallback ? "default" : "purple"}>
      {aiResult}
    </Tag>
  );
}
