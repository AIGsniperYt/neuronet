use tauri::{
    webview::{PageLoadEvent, WebviewWindowBuilder},
    WebviewUrl,
};

const READY_SCRIPT: &str = r#"
(() => {
  if (window.__NEURONET_NATIVE_POC_READY_HOOK__) return;
  window.__NEURONET_NATIVE_POC_READY_HOOK__ = true;
  const reportReady = () => {
    const overlay = document.getElementById("loadingOverlay");
    const ready = overlay && overlay.classList.contains("completed");
    if (!ready) {
      window.setTimeout(reportReady, 50);
      return;
    }
    fetch("/__poc/ready?host=tauri", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        host: "tauri",
        pageReadyMs: Math.round(performance.now()),
        title: document.title
      })
    }).catch(() => {});
  };
  reportReady();
})();
"#;

fn main() {
    let target = std::env::var("NEURONET_POC_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:4173/".to_string());
    let target_url = url::Url::parse(&target)
        .expect("NEURONET_POC_URL must be a valid URL");

    tauri::Builder::default()
        .setup(move |app| {
            WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(target_url.clone()),
            )
            .on_page_load(|webview, payload| {
                if payload.event() == PageLoadEvent::Finished
                    && payload.url().host_str() == Some("127.0.0.1")
                {
                    let _ = webview.eval(READY_SCRIPT);
                }
            })
            .title("NeuroNet — Tauri native host POC")
            .inner_size(1320.0, 860.0)
            // No min size: allow narrow/mobile-width testing like a browser.
            .resizable(true)
            .center()
            .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tauri native host failed");
}
