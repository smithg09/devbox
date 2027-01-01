import React, { Component, ErrorInfo, ReactNode } from "react";
import { Button, Code, Stack, Text, Title } from "@mantine/core";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <Stack
            role="alert"
            h="100%"
            align="flex-start"
            justify="center"
            gap="md"
            p={40}
            maw={560}
          >
            <Title order={2}>This screen stopped working</Title>
            <Text c="dimmed">
              Reload to try again. If it keeps happening, report it on GitHub with the message
              below.
            </Text>
            {this.state.error && (
              <Code block w="100%" style={{ whiteSpace: "pre-wrap" }}>
                {this.state.error.message}
              </Code>
            )}
            <Button onClick={() => window.location.reload()}>Reload DevBox</Button>
          </Stack>
        )
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
