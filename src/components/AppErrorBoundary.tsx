import { BugOutlined, HomeOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Card, Space, Tag, Typography } from "antd";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage:
        error?.message || "An unexpected application error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Card
          style={{
            width: "100%",
            maxWidth: 520,
            textAlign: "center",
            borderRadius: 16,
          }}
          styles={{ body: { padding: "40px 32px" } }}
        >
          <Space direction="vertical" size="middle" style={{ width: "100%" }}>
            <div style={{ fontSize: 40, color: "#dc2626" }}>
              <BugOutlined />
            </div>
            <div>
              <Tag color="red" style={{ marginBottom: 10, fontWeight: 600 }}>
                HTTP 500 • Application Error
              </Tag>
              <Typography.Title level={1} style={{ margin: "0 0 6px" }}>
                500
              </Typography.Title>
              <Typography.Title level={4} style={{ margin: "0 0 10px" }}>
                Internal Application Error
              </Typography.Title>
              <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                {this.state.errorMessage}
              </Typography.Paragraph>
            </div>
            <Space style={{ justifyContent: "center", marginTop: 8 }} wrap>
              <Button
                type="primary"
                icon={<ReloadOutlined />}
                onClick={() => window.location.reload()}
              >
                Reload Page
              </Button>
              <Button
                icon={<HomeOutlined />}
                onClick={() => window.location.assign("/")}
              >
                Back to Home
              </Button>
            </Space>
          </Space>
        </Card>
      </div>
    );
  }
}
