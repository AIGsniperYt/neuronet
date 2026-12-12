#include <QApplication>
#include <QDir>
#include <QMainWindow>
#include <QWebEnginePage>
#include <QWebEngineProfile>
#include <QWebEngineSettings>
#include <QWebEngineView>
#include <QUrl>
#include <QDebug>

static const char *READY_SCRIPT = R"JS(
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
    fetch("/__poc/ready?host=qt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        host: "qt",
        pageReadyMs: Math.round(performance.now()),
        title: document.title
      })
    }).catch(() => {});
  };
  reportReady();
})();
)JS";

int main(int argc, char *argv[]) {
    QApplication app(argc, argv);
    QCoreApplication::setApplicationName("NeuroNet Native POC Qt");
    QCoreApplication::setOrganizationName("AIGsniper");

    const QByteArray targetEnv = qgetenv("NEURONET_POC_URL");
    const QUrl target = targetEnv.isEmpty()
        ? QUrl(QStringLiteral("http://127.0.0.1:4173/"))
        : QUrl(QString::fromUtf8(targetEnv));

    QString cacheRoot = qEnvironmentVariable("XDG_CACHE_HOME");
    if (cacheRoot.isEmpty())
        cacheRoot = QDir::homePath() + QStringLiteral("/.cache");
    const QString profileRoot = QDir::cleanPath(
        cacheRoot + QStringLiteral("/neuronet-native-poc/qt/profile"));
    const QString webCache = QDir::cleanPath(
        cacheRoot + QStringLiteral("/neuronet-native-poc/qt/web-cache"));

    QDir().mkpath(profileRoot);
    QDir().mkpath(webCache);

    auto *profile = new QWebEngineProfile(
        QStringLiteral("neuronet-native-poc-qt"), &app);
    profile->setPersistentStoragePath(profileRoot);
    profile->setCachePath(webCache);
    profile->setHttpCacheType(QWebEngineProfile::DiskHttpCache);
    profile->setPersistentCookiesPolicy(QWebEngineProfile::AllowPersistentCookies);

    auto *window = new QMainWindow();
    auto *view = new QWebEngineView(window);
    auto *page = new QWebEnginePage(profile, view);
    view->setPage(page);
    page->settings()->setAttribute(QWebEngineSettings::JavascriptEnabled, true);

    QObject::connect(view, &QWebEngineView::loadFinished, view, [page](bool ok) {
        if (!ok) {
            qWarning() << "NeuroNet page failed to load.";
            return;
        }
        page->runJavaScript(QString::fromUtf8(READY_SCRIPT));
    });

    window->setWindowTitle(QStringLiteral("NeuroNet — Qt WebEngine native host POC"));
    window->resize(1320, 860);
    window->setMinimumSize(960, 620);
    window->setCentralWidget(view);
    window->show();

    view->load(target);
    const int exitCode = app.exec();
    delete window;
    return exitCode;
}
