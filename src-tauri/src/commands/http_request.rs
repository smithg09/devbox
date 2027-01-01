use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{Client, Method};
use serde::Serialize;
use std::time::Duration;
use tauri::{ipc::Channel, State};

const MAX_BODY: usize = 64 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpReply {
  status: u16,
  status_text: String,
  headers: Vec<(String, String)>,
  /// Base64, so images and other binary replies arrive intact.
  body: String,
  /// How many events were passed on. Large ones can arrive after this reply.
  events: usize,
}

/// Sends a request from outside the web view, where CORS does not apply.
/// Server-sent events are passed on one by one. Reading stops at the first JSON-RPC reply,
/// because some MCP servers leave the stream open after answering.
#[tauri::command]
pub async fn http_request(
  client: State<'_, Client>,
  method: String,
  url: String,
  headers: Vec<(String, String)>,
  body: Option<String>,
  on_event: Channel<String>,
) -> Result<HttpReply, String> {
  let method = Method::from_bytes(method.as_bytes()).map_err(|e| e.to_string())?;
  let mut request = client.request(method, &url).timeout(Duration::from_secs(300));
  for (name, value) in headers {
    request = request.header(name, value);
  }
  if let Some(body) = body {
    request = request.body(STANDARD.decode(body).map_err(|e| e.to_string())?);
  }
  let mut response = request.send().await.map_err(describe)?;

  let status = response.status();
  let headers: Vec<(String, String)> = response
    .headers()
    .iter()
    .map(|(k, v)| (k.to_string(), String::from_utf8_lossy(v.as_bytes()).to_string()))
    .collect();
  let streaming = headers
    .iter()
    .any(|(k, v)| k == "content-type" && v.starts_with("text/event-stream"));

  let mut buffer: Vec<u8> = Vec::new();
  let mut events = 0;
  'read: while let Some(chunk) = response.chunk().await.map_err(describe)? {
    buffer.extend_from_slice(&chunk);
    if buffer.len() > MAX_BODY {
      return Err("The reply is larger than 64 MB.".into());
    }
    if streaming {
      while let Some((end, next)) = event_end(&buffer) {
        let event = String::from_utf8_lossy(&buffer[..end]).to_string();
        buffer.drain(..next);
        let done = is_reply(&event);
        on_event.send(event).map_err(|e| e.to_string())?;
        events += 1;
        if done {
          break 'read;
        }
      }
    }
  }

  Ok(HttpReply {
    status: status.as_u16(),
    status_text: status.canonical_reason().unwrap_or("").to_string(),
    headers,
    body: STANDARD.encode(if streaming { &[][..] } else { &buffer[..] }),
    events,
  })
}

/// reqwest hides the cause behind "error sending request", so add it.
fn describe(error: reqwest::Error) -> String {
  let mut text = error.to_string();
  let mut source = std::error::Error::source(&error);
  while let Some(cause) = source {
    text = cause.to_string();
    source = cause.source();
  }
  text
}

/// Where the first event ends, and where the next one starts.
fn event_end(buffer: &[u8]) -> Option<(usize, usize)> {
  (0..buffer.len()).find_map(|i| {
    if buffer[i..].starts_with(b"\r\n\r\n") {
      Some((i, i + 4))
    } else if buffer[i..].starts_with(b"\n\n") {
      Some((i, i + 2))
    } else {
      None
    }
  })
}

fn is_reply(event: &str) -> bool {
  let data: Vec<&str> = event
    .lines()
    .filter_map(|line| line.strip_prefix("data:"))
    .map(|line| line.strip_prefix(' ').unwrap_or(line))
    .collect();
  serde_json::from_str::<serde_json::Value>(&data.join("\n"))
    .map(|v| v.get("id").is_some() && v.get("method").is_none())
    .unwrap_or(false)
}
