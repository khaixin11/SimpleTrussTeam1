import {
  ArrowLeftOutlined,
  BugOutlined,
  CloudServerOutlined,
  ExclamationCircleOutlined,
  FileSearchOutlined,
  HomeOutlined,
  LockOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { Button, Card, Space, Tag, Typography, theme } from "antd";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getHomePathForRole, useAuth } from "../context/AuthContext";

export interface ErrorPageProps {
  status?: number;
  title?: string;
  message?: string;
  onRetry?: () => void;
  embedded?: boolean;
}

interface ErrorPreset {
  code: number;
  category: string;
  tagColor: string;
  title: string;
  defaultMessage: string;
  icon: ReactNode;
}

function getErrorPreset(status: number): ErrorPreset {
  switch (status) {
    case 400:
      return {
        code: 400,
        category: "Client Error",
        tagColor: "orange",
        title: "Bad Request",
        defaultMessage:
          "The request could not be processed because some parameters or input values were invalid.",
        icon: <ExclamationCircleOutlined />,
      };
    case 403:
      return {
        code: 403,
        category: "Access Denied",
        tagColor: "gold",
        title: "Forbidden",
        defaultMessage:
          "You do not have permission to view this page or perform this action.",
        icon: <LockOutlined />,
      };
    case 404:
      return {
        code: 404,
        category: "Not Found",
        tagColor: "blue",
        title: "Page or Resource Not Found",
        defaultMessage:
          "The page or ticket you are looking for does not exist or may have been moved.",
        icon: <FileSearchOutlined />,
      };
    case 503:
      return {
        code: 503,
        category: "Service Unavailable",
        tagColor: "volcano",
        title: "Service Temporarily Unavailable",
        defaultMessage:
          "Unable to reach the backend server or database. Please check that the service is running and try again.",
        icon: <CloudServerOutlined />,
      };
    case 500:
    default:
      return {
        code: status >= 400 && status <= 599 ? status : 500,
        category: status >= 500 ? "Server Error" : "Request Error",
        tagColor: status >= 500 ? "red" : "orange",
        title:
          status >= 500
            ? "Internal Server Error"
            : "Something Went Wrong",
        defaultMessage:
          status >= 500
            ? "An unexpected error occurred on the server while processing your request. Please try again in a moment."
            : "The request could not be completed. Please review your input and try again.",
        icon: <BugOutlined />,
      };
  }
}

export function ErrorPage({
  status = 500,
  title,
  message,
  onRetry,
  embedded = false,
}: ErrorPageProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { token } = theme.useToken();

  const preset = getErrorPreset(status);
  const homePath = user ? getHomePathForRole(user.role) : "/login";
  const isServerError = preset.code >= 500;

  return (
    <div
      style={{
        minHeight: embedded ? "60vh" : "100vh",
        background: embedded ? "transparent" : token.colorBgLayout,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: embedded ? "24px 0" : 24,
      }}
    >
      <Card
        style={{
          width: "100%",
          maxWidth: 520,
          textAlign: "center",
          borderRadius: 16,
          border: `1px solid ${token.colorBorderSecondary}`,
          boxShadow: "0 8px 28px rgba(15, 23, 42, 0.08)",
        }}
        styles={{ body: { padding: "40px 32px" } }}
      >
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              margin: "0 auto",
              background: isServerError
                ? token.colorErrorBg
                : token.colorWarningBg,
              border: `1px solid ${
                isServerError
                  ? token.colorErrorBorder
                  : token.colorWarningBorder
              }`,
              color: isServerError ? token.colorError : token.colorWarning,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
            }}
          >
            {preset.icon}
          </div>

          <div>
            <Tag
              color={preset.tagColor}
              style={{ marginBottom: 10, fontWeight: 600 }}
            >
              HTTP {preset.code} • {preset.category}
            </Tag>
            <Typography.Title
              level={1}
              style={{
                margin: "0 0 6px",
                fontSize: 48,
                lineHeight: 1.05,
                letterSpacing: "-0.03em",
              }}
            >
              {preset.code}
            </Typography.Title>
            <Typography.Title level={4} style={{ margin: "0 0 10px" }}>
              {title ?? preset.title}
            </Typography.Title>
            <Typography.Paragraph
              type="secondary"
              style={{ margin: 0, fontSize: 14 }}
            >
              {message || preset.defaultMessage}
            </Typography.Paragraph>
          </div>

          <Space
            size="middle"
            wrap
            style={{ justifyContent: "center", marginTop: 12 }}
          >
            {(onRetry || isServerError) && (
              <Button
                type="primary"
                icon={<ReloadOutlined />}
                onClick={() => {
                  if (onRetry) {
                    onRetry();
                  } else {
                    window.location.reload();
                  }
                }}
              >
                Try Again
              </Button>
            )}
            <Button
              type={onRetry || isServerError ? "default" : "primary"}
              icon={<HomeOutlined />}
              onClick={() => navigate(homePath, { replace: true })}
            >
              {user ? "Back to Workspace" : "Back to Sign In"}
            </Button>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(-1)}
            >
              Go Back
            </Button>
          </Space>
        </Space>
      </Card>
    </div>
  );
}

export function ErrorRoutePage() {
  const { code } = useParams<{ code: string }>();
  const parsed = Number(code);
  const status = Number.isInteger(parsed) && parsed >= 400 && parsed <= 599 ? parsed : 500;
  return <ErrorPage status={status} />;
}
