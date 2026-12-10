import {
  BookOutlined,
  ClearOutlined,
  CloseOutlined,
  FileTextOutlined,
  LockOutlined,
  RobotOutlined,
  SendOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Input,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { sendAiChat } from "../api/ticketApi";
import { useAuth } from "../context/AuthContext";
import type { ChatHistoryItem, RAGChunk } from "../types/ticket";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: RAGChunk[];
  aiSource?: "gemini" | "rag-fallback" | "rbac-guardrail";
  embeddingMode?: "gemini" | "local-semantic" | "none";
  chunkCount?: number;
  guardrailTriggered?: boolean;
  fallbackReason?: string | null;
}

const QUICK_PROMPTS = [
  "Check my open tickets",
  "My VPN keeps disconnecting",
  "How do ticket statuses and assignments work?",
];

export function AiChatWidget() {
  const { user } = useAuth();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  if (!user) return null;

  async function handleSend(customPrompt?: string) {
    const text = (customPrompt ?? draft).trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const history: ChatHistoryItem[] = messages
      .filter((m) => !m.guardrailTriggered)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setDraft("");
    setError(null);
    setSending(true);

    try {
      const res = await sendAiChat(text, history);
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.reply,
        sources: res.sources,
        aiSource: res.aiSource,
        embeddingMode: res.embeddingMode,
        chunkCount: res.chunkCount,
        guardrailTriggered: Boolean(
          res.guardrailTriggered || res.aiSource === "rbac-guardrail"
        ),
        fallbackReason: res.fallbackReason,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to get AI response."
      );
    } finally {
      setSending(false);
    }
  }

  function handleOpenSourceTicket(ticketId: string) {
    setOpen(false);
    if (user?.role === "admin") {
      navigate(`/admin/tickets/${encodeURIComponent(ticketId)}`);
    } else {
      navigate(`/user/tickets?open=${encodeURIComponent(ticketId)}`);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        right: 24,
        bottom: 24,
        zIndex: 1000,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 12,
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      {open && (
        <div
          style={{
            width: "min(420px, calc(100vw - 32px))",
            height: "min(560px, calc(100vh - 104px))",
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: 16,
            boxShadow: "0 16px 48px rgba(0, 0, 0, 0.28)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxSizing: "border-box",
          }}
        >
          {/* Chat Header */}
          <div
            style={{
              padding: "12px 14px",
              background: token.colorBgContainer,
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: token.colorPrimary,
                  color: token.colorTextLightSolid,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  flexShrink: 0,
                }}
              >
                <RobotOutlined />
              </span>
              <div style={{ minWidth: 0 }}>
                <Typography.Text
                  strong
                  style={{
                    display: "block",
                    fontSize: 14,
                    lineHeight: 1.2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  AI Support Chat
                </Typography.Text>
                <Typography.Text
                  type="secondary"
                  style={{
                    fontSize: 11,
                    display: "block",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  RBAC-Protected Hybrid RAG Assistant
                </Typography.Text>
              </div>
            </div>

            <Space size={4} style={{ flexShrink: 0 }}>
              {messages.length > 0 && (
                <Tooltip title="Clear chat">
                  <Button
                    type="text"
                    size="small"
                    icon={<ClearOutlined />}
                    onClick={() => {
                      setMessages([]);
                      setError(null);
                    }}
                  />
                </Tooltip>
              )}
              <Button
                type="text"
                size="small"
                aria-label="Close AI chat"
                icon={<CloseOutlined />}
                onClick={() => setOpen(false)}
              />
            </Space>
          </div>

          {/* Messages Area — strictly vertical scroll, zero horizontal overflow */}
          <div
            ref={scrollRef}
            style={{
              flex: 1,
              overflowY: "auto",
              overflowX: "hidden",
              padding: "14px 12px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
              boxSizing: "border-box",
            }}
          >
            {messages.length === 0 ? (
              <div style={{ padding: "8px 4px" }}>
                <Typography.Text
                  strong
                  style={{ display: "block", marginBottom: 6 }}
                >
                  Hi {user.name}, how can I help?
                </Typography.Text>
                <Typography.Text
                  type="secondary"
                  style={{ display: "block", fontSize: 12, marginBottom: 14 }}
                >
                  Ask about IT troubleshooting or your own tickets. Responses
                  use chunked semantic + BM25 keyword search strictly scoped to
                  your role ({user.role === "admin" ? "Admin" : "User"}).
                </Typography.Text>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  {QUICK_PROMPTS.map((prompt) => (
                    <Button
                      key={prompt}
                      size="small"
                      block
                      style={{
                        textAlign: "left",
                        height: "auto",
                        padding: "7px 10px",
                        whiteSpace: "normal",
                      }}
                      onClick={() => void handleSend(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                const isBlocked = Boolean(msg.guardrailTriggered);

                return (
                  <div
                    key={msg.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: isUser ? "flex-end" : "flex-start",
                      gap: 6,
                      width: "100%",
                      minWidth: 0,
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      style={{
                        maxWidth: isUser ? "86%" : "100%",
                        minWidth: 0,
                        boxSizing: "border-box",
                        padding: "10px 12px",
                        borderRadius: isUser
                          ? "12px 12px 2px 12px"
                          : "12px 12px 12px 2px",
                        background: isUser
                          ? token.colorPrimary
                          : isBlocked
                          ? token.colorWarningBg
                          : token.colorFillAlter,
                        color: isUser
                          ? token.colorTextLightSolid
                          : token.colorText,
                        border: isUser
                          ? "none"
                          : `1px solid ${
                              isBlocked
                                ? token.colorWarningBorder
                                : token.colorBorderSecondary
                            }`,
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                        wordBreak: "break-word",
                        fontSize: 13,
                        lineHeight: 1.55,
                      }}
                    >
                      {msg.content}
                    </div>

                    {!isUser && isBlocked && (
                      <Tag
                        icon={<LockOutlined />}
                        color="volcano"
                        style={{ margin: 0, fontSize: 11 }}
                      >
                        RBAC Guardrail Blocked Unauthorized Access
                      </Tag>
                    )}

                    {!isUser &&
                      !isBlocked &&
                      msg.sources &&
                      msg.sources.length > 0 && (
                        <div
                          style={{
                            width: "100%",
                            maxWidth: "100%",
                            minWidth: 0,
                            boxSizing: "border-box",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 4,
                              alignItems: "center",
                            }}
                          >
                            <Tag
                              color={
                                msg.aiSource === "gemini" ? "purple" : "blue"
                              }
                              style={{ margin: 0, fontSize: 10 }}
                            >
                              {msg.aiSource === "gemini"
                                ? "Gemini AI"
                                : "RAG Retrieval"}
                            </Tag>
                            <Tag style={{ margin: 0, fontSize: 10 }}>
                              hybrid • {msg.chunkCount} chunks (
                              {msg.embeddingMode})
                            </Tag>
                          </div>

                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 5,
                              width: "100%",
                              minWidth: 0,
                            }}
                          >
                            {msg.sources.slice(0, 3).map((src) => {
                              const isTicket = src.sourceType === "ticket";
                              return (
                                <div
                                  key={src.chunkId}
                                  onClick={() => {
                                    if (isTicket) {
                                      handleOpenSourceTicket(src.sourceId);
                                    }
                                  }}
                                  style={{
                                    width: "100%",
                                    minWidth: 0,
                                    boxSizing: "border-box",
                                    overflow: "hidden",
                                    padding: "7px 10px",
                                    borderRadius: 8,
                                    background: token.colorBgContainer,
                                    border: `1px solid ${token.colorBorderSecondary}`,
                                    cursor: isTicket ? "pointer" : "default",
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 6,
                                      width: "100%",
                                      minWidth: 0,
                                    }}
                                  >
                                    {isTicket ? (
                                      <FileTextOutlined
                                        style={{
                                          color: token.colorPrimary,
                                          fontSize: 12,
                                          flexShrink: 0,
                                        }}
                                      />
                                    ) : (
                                      <BookOutlined
                                        style={{
                                          color: token.colorSuccess,
                                          fontSize: 12,
                                          flexShrink: 0,
                                        }}
                                      />
                                    )}
                                    <span
                                      title={src.title}
                                      style={{
                                        flex: 1,
                                        minWidth: 0,
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                        fontWeight: 600,
                                        fontSize: 11.5,
                                        color: token.colorText,
                                      }}
                                    >
                                      {src.title}
                                    </span>
                                  </div>

                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: 8,
                                      marginTop: 3,
                                      fontSize: 10.5,
                                      color: token.colorTextSecondary,
                                    }}
                                  >
                                    <span
                                      style={{
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {isTicket
                                        ? "Ticket • Click to open"
                                        : "Knowledge Base"}
                                    </span>
                                    <span
                                      style={{
                                        whiteSpace: "nowrap",
                                        flexShrink: 0,
                                      }}
                                    >
                                      Chunk #{src.chunkIndex} • S:
                                      {src.semanticScore.toFixed(2)} • K:
                                      {src.keywordScore.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </div>
                );
              })
            )}

            {sending && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Spin size="small" />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Searching chunks &amp; generating reply...
                </Typography.Text>
              </div>
            )}

            {error && (
              <Alert
                type="error"
                showIcon
                closable
                message={error}
                onClose={() => setError(null)}
              />
            )}
          </div>

          {/* Input Composer */}
          <div
            style={{
              padding: "10px 12px",
              borderTop: `1px solid ${token.colorBorderSecondary}`,
              background: token.colorBgContainer,
              display: "flex",
              gap: 8,
              alignItems: "flex-end",
              flexShrink: 0,
            }}
          >
            <Input.TextArea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask AI about tickets or IT help..."
              autoSize={{ minRows: 1, maxRows: 3 }}
              disabled={sending}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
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
            />
          </div>
        </div>
      )}

      {/* Bottom-right floating Chat Tab button */}
      <Button
        type="primary"
        size="large"
        shape="round"
        icon={open ? <CloseOutlined /> : <RobotOutlined />}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          height: 46,
          padding: "0 20px",
          fontWeight: 600,
          boxShadow: "0 6px 20px rgba(22, 119, 255, 0.35)",
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        {open ? "Close Chat" : "AI Chat"}
      </Button>
    </div>
  );
}
