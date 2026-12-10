import {
  MessageOutlined,
  ReloadOutlined,
  SendOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Avatar,
  Button,
  Empty,
  Input,
  Space,
  Spin,
  Tag,
  Typography,
  theme,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { createTicketReply, getTicketReplies } from "../api/ticketApi";
import type { Ticket, TicketReply } from "../types/ticket";

interface TicketRepliesSectionProps {
  ticket: Ticket;
}

export function TicketRepliesSection({ ticket }: TicketRepliesSectionProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [replies, setReplies] = useState<TicketReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const loadReplies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTicketReplies(ticket.id);
      setReplies(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load ticket replies."
      );
    } finally {
      setLoading(false);
    }
  }, [ticket.id]);

  useEffect(() => {
    void loadReplies();
  }, [loadReplies]);

  async function handleSend() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      const created = await createTicketReply(ticket.id, trimmed);
      setReplies((prev) => [...prev, created]);
      setDraft("");
      message.success("Reply sent");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Failed to send reply."
      );
    } finally {
      setSending(false);
    }
  }

  function getRoleTag(reply: TicketReply) {
    if (reply.authorRole === "admin") {
      return <Tag color="purple" style={{ margin: 0 }}>Admin</Tag>;
    }
    if (ticket.assignee && reply.authorId === ticket.assignee.id) {
      return <Tag color="cyan" style={{ margin: 0 }}>Assignee</Tag>;
    }
    if (reply.authorId && reply.authorId === ticket.createdBy.id) {
      return <Tag color="blue" style={{ margin: 0 }}>Submitter</Tag>;
    }
    return <Tag color="blue" style={{ margin: 0 }}>User</Tag>;
  }

  return (
    <div
      style={{
        padding: "16px 18px",
        borderRadius: 10,
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 12,
        }}
      >
        <Space size={8}>
          <MessageOutlined style={{ color: token.colorPrimary }} />
          <Typography.Text strong>
            Replies &amp; Conversation ({replies.length})
          </Typography.Text>
        </Space>
        <Button
          size="small"
          type="text"
          icon={<ReloadOutlined />}
          onClick={() => void loadReplies()}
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
          style={{ marginBottom: 12 }}
        />
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "20px 0" }}>
          <Spin size="small" />
        </div>
      ) : replies.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No replies yet. Post an update or question below."
          style={{ margin: "12px 0" }}
        />
      ) : (
        <Space
          direction="vertical"
          size={10}
          style={{
            width: "100%",
            maxHeight: 260,
            overflowY: "auto",
            marginBottom: 14,
            paddingRight: 4,
          }}
        >
          {replies.map((reply) => {
            const initials = reply.authorName
              .split(/\s+/)
              .filter(Boolean)
              .map((p) => p[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();
            return (
              <div
                key={reply.id}
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: token.colorFillAlter,
                  border: `1px solid ${token.colorBorderSecondary}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Space size={8}>
                    <Avatar
                      size="small"
                      style={{
                        backgroundColor: token.colorPrimaryBg,
                        color: token.colorPrimary,
                        fontWeight: 600,
                      }}
                    >
                      {initials}
                    </Avatar>
                    <Typography.Text strong style={{ fontSize: 13 }}>
                      {reply.authorName}
                    </Typography.Text>
                    {getRoleTag(reply)}
                  </Space>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {new Date(reply.createdAt).toLocaleString()}
                  </Typography.Text>
                </div>
                <Typography.Paragraph
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    fontSize: 13,
                  }}
                >
                  {reply.message}
                </Typography.Paragraph>
              </div>
            );
          })}
        </Space>
      )}

      <Space.Compact style={{ width: "100%", display: "flex", gap: 8 }}>
        <Input.TextArea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a reply to this ticket... (Ctrl+Enter to send)"
          autoSize={{ minRows: 2, maxRows: 4 }}
          disabled={sending}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void handleSend();
            }
          }}
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={() => void handleSend()}
          loading={sending}
          disabled={!draft.trim()}
          style={{ height: "auto" }}
        >
          Reply
        </Button>
      </Space.Compact>
    </div>
  );
}
