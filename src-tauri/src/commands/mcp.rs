use std::{collections::HashMap, sync::Mutex as StdMutex, time::Duration};
use tauri::{http, Manager, State, UriSchemeContext, Wry};
use tokio::{
  io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
  net::{TcpListener, TcpStream},
  sync::{mpsc, oneshot, Mutex},
  time::timeout,
};

const SIGN_IN_TIME: Duration = Duration::from_secs(300);

/// Waits on this computer for the browser to come back from a sign-in page.
#[derive(Default)]
pub struct SignInState {
  listener: Mutex<Option<TcpListener>>,
  cancel: Mutex<Option<oneshot::Sender<()>>>,
}

/// Opens the port first, because the sign-in server has to be told the exact address.
#[tauri::command]
pub async fn sign_in_listen(port: u16, state: State<'_, SignInState>) -> Result<u16, String> {
  if let Some(cancel) = state.cancel.lock().await.take() {
    let _ = cancel.send(());
  }
  let mut slot = state.listener.lock().await;
  *slot = None;
  let listener = TcpListener::bind(("127.0.0.1", port)).await.map_err(|e| e.to_string())?;
  let port = listener.local_addr().map_err(|e| e.to_string())?.port();
  *slot = Some(listener);
  Ok(port)
}

/// Returns the address the browser came back to. Anything without the expected `state` is ignored.
#[tauri::command]
pub async fn sign_in_wait(expected: String, state: State<'_, SignInState>) -> Result<String, String> {
  let listener = state.listener.lock().await.take().ok_or("Sign-in was not started.")?;
  let (cancel, mut cancelled) = oneshot::channel();
  *state.cancel.lock().await = Some(cancel);

  let (found, mut answer) = mpsc::channel::<String>(1);
  let accept = async {
    loop {
      if let Ok((stream, _)) = listener.accept().await {
        // Browsers open spare connections, so each one is read on its own.
        tokio::spawn(answer_browser(stream, expected.clone(), found.clone()));
      }
    }
  };
  tokio::select! {
    _ = accept => Err("Sign-in stopped.".into()),
    _ = &mut cancelled => Err("Sign-in was cancelled.".into()),
    _ = tokio::time::sleep(SIGN_IN_TIME) => Err("Sign-in took longer than five minutes.".into()),
    path = answer.recv() => path.ok_or_else(|| "Sign-in stopped.".into()),
  }
}

#[tauri::command]
pub async fn sign_in_cancel(state: State<'_, SignInState>) -> Result<(), String> {
  *state.listener.lock().await = None;
  if let Some(cancel) = state.cancel.lock().await.take() {
    let _ = cancel.send(());
  }
  Ok(())
}

async fn answer_browser(mut stream: TcpStream, expected: String, found: mpsc::Sender<String>) {
  let (reader, mut writer) = stream.split();
  let mut reader = BufReader::new(reader);
  let mut line = String::new();
  if !matches!(timeout(Duration::from_secs(30), reader.read_line(&mut line)).await, Ok(Ok(_))) {
    return;
  }
  let path = line.split(' ').nth(1).unwrap_or("").to_string();
  let (route, query) = path.split_once('?').unwrap_or((&path, ""));
  let ours = route == "/callback" && query.split('&').any(|p| p == format!("state={expected}"));
  // The rest of the request is read, so the browser does not see the connection reset.
  loop {
    let mut header = String::new();
    match timeout(Duration::from_secs(5), reader.read_line(&mut header)).await {
      Ok(Ok(n)) if n > 0 && !header.trim().is_empty() => continue,
      _ => break,
    }
  }
  let (status, text) = if ours {
    ("200 OK", "You can close this tab and go back to DevBox.")
  } else {
    ("404 Not Found", "Nothing here.")
  };
  let page = format!(
    "<!doctype html><meta charset=utf-8><title>DevBox</title><style>body{{display:grid;place-content:center;height:90vh;margin:0;font:17px system-ui;color:#ececec;background:#1b1b1b}}</style><p>{text}</p>"
  );
  let reply = format!(
    "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nReferrer-Policy: no-referrer\r\n\r\n{page}",
    page.len()
  );
  let _ = writer.write_all(reply.as_bytes()).await;
  let _ = writer.flush().await;
  if ours {
    let _ = found.send(path).await;
  }
}

/// MCP Apps are pages written by someone else. They are served from a scheme of their own with
/// their own content policy, because a srcdoc frame would take on the policy of DevBox.
#[derive(Default)]
pub struct McpApps(StdMutex<HashMap<String, (String, String)>>);

#[tauri::command]
pub fn mcp_app_open(id: String, html: String, policy: String, apps: State<'_, McpApps>) {
  apps.0.lock().unwrap().insert(id, (html, policy));
}

#[tauri::command]
pub fn mcp_app_close(id: String, apps: State<'_, McpApps>) {
  apps.0.lock().unwrap().remove(&id);
}

pub fn serve_mcp_app(
  context: UriSchemeContext<'_, Wry>,
  request: http::Request<Vec<u8>>,
) -> http::Response<Vec<u8>> {
  let id = request.uri().path().trim_start_matches('/');
  let apps = context.app_handle().state::<McpApps>();
  let app = apps.0.lock().unwrap().get(id).cloned();
  let reply = match app {
    Some((html, policy)) => http::Response::builder()
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Content-Security-Policy", policy)
      .header("Cache-Control", "no-store")
      .body(html.into_bytes()),
    None => http::Response::builder().status(404).body(Vec::new()),
  };
  reply.unwrap_or_else(|_| http::Response::new(Vec::new()))
}
