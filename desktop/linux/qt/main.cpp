#include "config.h"
#include "nativeAuthBridge.h"

#include <QApplication>
#include <QCommandLineOption>
#include <QCommandLineParser>
#include <QDesktopServices>
#include <QDebug>
#include <QDir>
#include <QFile>
#include <QFileDialog>
#include <QFileInfo>
#include <QGuiApplication>
#include <QIcon>
#include <QHostAddress>
#include <QMainWindow>
#include <QMessageBox>
#include <QMimeDatabase>
#include <QMimeType>
#include <QStandardPaths>
#include <QStatusBar>
#include <QTimer>
#include <QTcpServer>
#include <QTcpSocket>
#include <QUrl>
#include <QWebChannel>
#include <QWebEngineDownloadRequest>
#include <QWebEnginePage>
#include <QWebEngineProfile>
#include <QWebEngineScript>
#include <QWebEngineScriptCollection>
#include <QWebEngineSettings>
#include <QWebEngineView>

#include <functional>
#include <utility>

namespace {
constexpr quint16 kFrontendPort = 4173;
constexpr qsizetype kMaximumHeaderBytes = 16 * 1024;
constexpr qint64 kMaximumStaticFileBytes = 64LL * 1024 * 1024;

QString canonicalFrontendRoot(const QString &candidate) {
    const QFileInfo indexFile(QDir(candidate).filePath(QStringLiteral("index.html")));
    if (!indexFile.exists() || !indexFile.isFile()) {
        return {};
    }
    return QDir(candidate).canonicalPath();
}

QIcon resolveApplicationIcon() {
    const QString installedIcon = QStandardPaths::locate(
        QStandardPaths::GenericDataLocation,
        QStringLiteral("icons/hicolor/512x512/apps/neuronet.png")
    );
    if (!installedIcon.isEmpty()) {
        return QIcon(installedIcon);
    }

    // Developer builds use the exact same PNG directly from the checkout.
    const QString sourceIcon = QString::fromUtf8(NEURONET_SOURCE_ICON_PATH);
    if (QFileInfo(sourceIcon).isFile()) {
        return QIcon(sourceIcon);
    }

    return {};
}

QString resolveFrontendRoot(const QCommandLineParser &parser) {
    if (parser.isSet(QStringLiteral("frontend-dir"))) {
        return canonicalFrontendRoot(parser.value(QStringLiteral("frontend-dir")));
    }

    const QString environmentRoot = qEnvironmentVariable("NEURONET_FRONTEND_DIR");
    if (!environmentRoot.isEmpty()) {
        return canonicalFrontendRoot(environmentRoot);
    }

    const QString sourceRoot = QString::fromUtf8(NEURONET_SOURCE_FRONTEND_DIR);
    const QString source = canonicalFrontendRoot(sourceRoot);
    if (!source.isEmpty()) {
        return source;
    }

    const QString installedRoot = QDir(QCoreApplication::applicationDirPath())
        .absoluteFilePath(QStringLiteral("../share/neuronet/frontend"));
    return canonicalFrontendRoot(installedRoot);
}

class FrontendServer final : public QTcpServer {
public:
    explicit FrontendServer(QString root, QObject *parent = nullptr)
        : QTcpServer(parent), root_(QDir(std::move(root)).canonicalPath()) {
        connect(this, &QTcpServer::newConnection, this, [this]() {
            while (hasPendingConnections()) {
                QTcpSocket *socket = nextPendingConnection();
                socket->setReadBufferSize(kMaximumHeaderBytes + 1);
                connect(socket, &QTcpSocket::readyRead, this, [this, socket]() {
                    handleRequest(socket);
                });
                connect(socket, &QTcpSocket::disconnected,
                        socket, &QObject::deleteLater);
            }
        });
    }

    bool start(QString *errorMessage) {
        if (root_.isEmpty() ||
            !QFileInfo(QDir(root_).filePath(QStringLiteral("index.html"))).isFile()) {
            if (errorMessage) {
                *errorMessage = QStringLiteral("The frontend directory does not contain index.html.");
            }
            return false;
        }

        if (!listen(QHostAddress::LocalHost, kFrontendPort)) {
            if (errorMessage) {
                *errorMessage = QStringLiteral(
                    "Could not open the local NeuroNet address on 127.0.0.1:%1.\n"
                    "Another process may already be using port %1. Close the native-host "
                    "benchmark server and try again.\n\n%2")
                    .arg(kFrontendPort)
                    .arg(errorString());
            }
            return false;
        }
        return true;
    }

    QUrl homeUrl() const {
        return QUrl(QStringLiteral("http://127.0.0.1:%1/").arg(kFrontendPort));
    }

private:
    static void respond(QTcpSocket *socket, int status, const QByteArray &reason,
                        const QByteArray &contentType, const QByteArray &body,
                        bool headRequest = false, qint64 declaredLength = -1) {
        QByteArray response =
            "HTTP/1.1 " + QByteArray::number(status) + " " + reason + "\r\n";
        response += "Content-Type: " + contentType + "\r\n";
        const qint64 contentLength = declaredLength >= 0 ? declaredLength : body.size();
        response += "Content-Length: " + QByteArray::number(contentLength) + "\r\n";
        response += "Cache-Control: no-cache\r\n";
        response += "X-Content-Type-Options: nosniff\r\n";
        response += "Referrer-Policy: strict-origin-when-cross-origin\r\n";
        response += "Connection: close\r\n\r\n";

        socket->write(response);
        if (!headRequest && !body.isEmpty()) {
            socket->write(body);
        }
        socket->disconnectFromHost();
    }

    void handleRequest(QTcpSocket *socket) {
        if (socket->property("neuronetRequestHandled").toBool()) {
            return;
        }

        const QByteArray request = socket->peek(socket->bytesAvailable());
        if (request.size() > kMaximumHeaderBytes) {
            socket->setProperty("neuronetRequestHandled", true);
            respond(socket, 431, "Request Header Fields Too Large",
                    "text/plain; charset=utf-8", "Request headers are too large.");
            return;
        }

        const qsizetype headerEnd = request.indexOf("\r\n\r\n");
        if (headerEnd < 0) {
            return;
        }
        socket->setProperty("neuronetRequestHandled", true);

        const qsizetype lineEnd = request.indexOf("\r\n");
        if (lineEnd < 0) {
            respond(socket, 400, "Bad Request", "text/plain; charset=utf-8",
                    "Malformed HTTP request.");
            return;
        }

        const QList<QByteArray> requestParts = request.first(lineEnd).split(' ');
        if (requestParts.size() != 3 ||
            !requestParts.at(2).startsWith("HTTP/1.")) {
            respond(socket, 400, "Bad Request", "text/plain; charset=utf-8",
                    "Malformed HTTP request.");
            return;
        }

        const QByteArray method = requestParts.at(0);
        const bool headRequest = method == "HEAD";
        if (method != "GET" && !headRequest) {
            respond(socket, 405, "Method Not Allowed", "text/plain; charset=utf-8",
                    "Only GET and HEAD are supported.");
            return;
        }

        QByteArray hostHeader;
        const QList<QByteArray> headerLines =
            request.first(headerEnd).split('\n');
        for (const QByteArray &rawLine : headerLines) {
            const QByteArray line = rawLine.trimmed();
            if (line.left(5).toLower() == "host:") {
                hostHeader = line.mid(5).trimmed().toLower();
                break;
            }
        }
        if (hostHeader != "127.0.0.1:4173") {
            respond(socket, 421, "Misdirected Request", "text/plain; charset=utf-8",
                    "Unexpected Host header.");
            return;
        }

        const QUrl requestUrl = QUrl::fromEncoded(requestParts.at(1));
        if (!requestUrl.isValid() || !requestUrl.scheme().isEmpty() ||
            !requestUrl.host().isEmpty()) {
            respond(socket, 400, "Bad Request", "text/plain; charset=utf-8",
                    "Only local relative paths are supported.");
            return;
        }

        QString relativePath = requestUrl.path(QUrl::FullyDecoded);
        if (relativePath.isEmpty() || relativePath == QStringLiteral("/")) {
            relativePath = QStringLiteral("/index.html");
        }
        if (!relativePath.startsWith('/') || relativePath.contains(QChar::Null) ||
            relativePath.contains('\\')) {
            respond(socket, 400, "Bad Request", "text/plain; charset=utf-8",
                    "Invalid request path.");
            return;
        }
        if (relativePath.endsWith('/')) {
            relativePath += QStringLiteral("index.html");
        }

        const QString candidatePath =
            QDir(root_).filePath(relativePath.mid(1));
        const QString canonicalPath = QFileInfo(candidatePath).canonicalFilePath();
        const QString rootPrefix = root_ + QDir::separator();
        if (canonicalPath.isEmpty() ||
            !canonicalPath.startsWith(rootPrefix) ||
            !QFileInfo(canonicalPath).isFile()) {
            respond(socket, 404, "Not Found", "text/plain; charset=utf-8",
                    "The requested NeuroNet asset was not found.", headRequest);
            return;
        }

        QFile file(canonicalPath);
        if (!file.open(QIODevice::ReadOnly)) {
            respond(socket, 500, "Internal Server Error", "text/plain; charset=utf-8",
                    "The requested NeuroNet asset could not be opened.", headRequest);
            return;
        }
        const qint64 fileSize = file.size();
        if (fileSize > kMaximumStaticFileBytes) {
            respond(socket, 413, "Content Too Large", "text/plain; charset=utf-8",
                    "This frontend asset exceeds the static server's 64 MiB limit.", headRequest);
            return;
        }
        QMimeDatabase mimeDatabase;
        QString contentType = mimeDatabase.mimeTypeForFile(canonicalPath).name();
        const QString suffix = QFileInfo(canonicalPath).suffix().toLower();
        if (suffix == QStringLiteral("js") || suffix == QStringLiteral("mjs")) {
            contentType = QStringLiteral("text/javascript");
        } else if (suffix == QStringLiteral("css")) {
            contentType = QStringLiteral("text/css");
        } else if (suffix == QStringLiteral("html")) {
            contentType = QStringLiteral("text/html");
        } else if (suffix == QStringLiteral("json")) {
            contentType = QStringLiteral("application/json");
        } else if (suffix == QStringLiteral("wasm")) {
            contentType = QStringLiteral("application/wasm");
        } else if (suffix == QStringLiteral("woff")) {
            contentType = QStringLiteral("font/woff");
        } else if (suffix == QStringLiteral("woff2")) {
            contentType = QStringLiteral("font/woff2");
        } else if (suffix == QStringLiteral("ttf")) {
            contentType = QStringLiteral("font/ttf");
        } else if (suffix == QStringLiteral("otf")) {
            contentType = QStringLiteral("font/otf");
        } else if (suffix == QStringLiteral("svg")) {
            contentType = QStringLiteral("image/svg+xml");
        }

        if (contentType.startsWith(QStringLiteral("text/")) ||
            contentType == QStringLiteral("application/json") ||
            contentType == QStringLiteral("application/javascript")) {
            contentType += QStringLiteral("; charset=utf-8");
        }

        if (headRequest) {
            respond(socket, 200, "OK", contentType.toUtf8(), {}, true, fileSize);
            return;
        }

        const QByteArray body = file.readAll();
        if (file.error() != QFileDevice::NoError || body.size() != fileSize) {
            respond(socket, 500, "Internal Server Error", "text/plain; charset=utf-8",
                    "The requested NeuroNet asset could not be read.");
            return;
        }

        respond(socket, 200, "OK", contentType.toUtf8(), body);
    }

    QString root_;
};

class HostPage final : public QWebEnginePage {
public:
    using PopupFactory = std::function<QWebEnginePage *(WebWindowType)>;

    HostPage(QWebEngineProfile *profile, QObject *parent,
             PopupFactory popupFactory = {}, bool closeOnExternalNavigation = false)
        : QWebEnginePage(profile, parent),
          popupFactory_(std::move(popupFactory)),
          closeOnExternalNavigation_(closeOnExternalNavigation) {}

protected:
    QWebEnginePage *createWindow(WebWindowType type) override {
        return popupFactory_ ? popupFactory_(type) : nullptr;
    }

    bool acceptNavigationRequest(const QUrl &url, NavigationType type,
                                 bool isMainFrame) override {
        const bool localFrontend =
            url.scheme() == QStringLiteral("http") &&
            url.host() == QStringLiteral("127.0.0.1") &&
            url.port() == 4173;
        const bool localBlob =
            url.scheme() == QStringLiteral("blob") &&
            url.toString().startsWith(QStringLiteral("blob:http://127.0.0.1:4173/"));
        if (localFrontend || localBlob) {
            return QWebEnginePage::acceptNavigationRequest(url, type, isMainFrame);
        }

        // Keep the privileged native bridge confined to NeuroNet's own origin.
        // External top-level links go to the user's system browser; external
        // iframes are blocked so they cannot reach the page's WebChannel.
        if (isMainFrame &&
            (url.scheme() == QStringLiteral("https") ||
             url.scheme() == QStringLiteral("http") ||
             url.scheme() == QStringLiteral("mailto"))) {
            QDesktopServices::openUrl(url);
        }

        if (isMainFrame && closeOnExternalNavigation_) {
            QTimer::singleShot(0, this, [this]() {
                if (auto *window = qobject_cast<QWidget *>(parent())) {
                    window->close();
                }
            });
        }
        return false;
    }

private:
    PopupFactory popupFactory_;
    bool closeOnExternalNavigation_ = false;
};

class NeuroNetWindow final : public QMainWindow {
public:
    QWebEnginePage *mainPage() const { return page_; }

    explicit NeuroNetWindow(QWebEngineProfile *profile, const QUrl &homeUrl)
        : profile_(profile) {
        nativeAuthBridge_ = new NativeAuthBridge(this);
        setWindowTitle(QStringLiteral("NeuroNet"));
        setWindowIcon(QGuiApplication::windowIcon());
        resize(1320, 860);
        setMinimumSize(360, 480);

        auto *view = new QWebEngineView(this);
        page_ = new HostPage(
            profile_, view,
            [this](QWebEnginePage::WebWindowType type) {
                return createPopupPage(type);
            }
        );
        view->setPage(page_);
        installNativeAuthBridge(page_);
        page_->settings()->setAttribute(QWebEngineSettings::JavascriptEnabled, true);
        page_->settings()->setAttribute(QWebEngineSettings::LocalStorageEnabled, true);
        page_->settings()->setAttribute(QWebEngineSettings::JavascriptCanOpenWindows, true);

        connect(page_, &QWebEnginePage::loadFinished, this, [this](bool ok) {
            if (!ok) {
                statusBar()->showMessage(
                    QStringLiteral("NeuroNet could not load its local frontend. Check the application log.")
                );
                return;
            }

            // Do not create a blank native status bar on every successful load.
            // If a previous failure created one, clear and hide it again.
            if (auto *bar = findChild<QStatusBar *>()) {
                bar->clearMessage();
                bar->hide();
            }
        });

        setCentralWidget(view);
        page_->load(homeUrl);
    }

private:
    void installNativeAuthBridge(QWebEnginePage *page) {
        auto *channel = new QWebChannel(page);
        channel->registerObject(QStringLiteral("neuronetNativeAuth"), nativeAuthBridge_);
        page->setWebChannel(channel);

        QWebEngineScript nativeMarker;
        nativeMarker.setName(QStringLiteral("neuronet-native-host-marker"));
        nativeMarker.setInjectionPoint(QWebEngineScript::DocumentCreation);
        nativeMarker.setWorldId(QWebEngineScript::MainWorld);
        nativeMarker.setRunsOnSubFrames(false);
        nativeMarker.setSourceCode(QStringLiteral(
            "window.__NEURONET_NATIVE_HOST__ = true;"
        ));
        page->scripts().insert(nativeMarker);

        QWebEngineScript bridgeLoader;
        bridgeLoader.setName(QStringLiteral("neuronet-native-auth-channel"));
        bridgeLoader.setInjectionPoint(QWebEngineScript::DocumentReady);
        bridgeLoader.setWorldId(QWebEngineScript::MainWorld);
        bridgeLoader.setRunsOnSubFrames(false);
        bridgeLoader.setSourceCode(QString::fromUtf8(R"JS(
            (() => {
                if (window.__NEURONET_QT_CHANNEL_STARTED__) return;
                window.__NEURONET_QT_CHANNEL_STARTED__ = true;
                const script = document.createElement("script");
                script.src = "qrc:///qtwebchannel/qwebchannel.js";
                script.onload = () => {
                    if (!window.qt?.webChannelTransport || typeof QWebChannel !== "function") {
                        console.error("[NeuroNet] Qt WebChannel transport unavailable.");
                        return;
                    }
                    new QWebChannel(qt.webChannelTransport, (channel) => {
                        window.neuronetNativeAuth = channel.objects.neuronetNativeAuth;
                        window.dispatchEvent(new Event("neuronet-native-auth-ready"));
                    });
                };
                script.onerror = () => console.error("[NeuroNet] Could not load Qt WebChannel client.");
                (document.head || document.documentElement).appendChild(script);
            })();
        )JS"));
        page->scripts().insert(bridgeLoader);
    }

    QWebEnginePage *createPopupPage(QWebEnginePage::WebWindowType type) {
        Q_UNUSED(type);

        auto *popupView = new QWebEngineView(this);
        popupView->setWindowFlags(Qt::Window);
        popupView->setAttribute(Qt::WA_DeleteOnClose, true);
        popupView->resize(520, 700);
        popupView->setWindowTitle(QStringLiteral("NeuroNet"));

        auto *popupPage = new HostPage(
            profile_, popupView,
            [this](QWebEnginePage::WebWindowType nestedType) {
                return createPopupPage(nestedType);
            },
            true
        );
        popupView->setPage(popupPage);

        connect(popupPage, &QWebEnginePage::windowCloseRequested,
                popupView, &QWidget::close);
        connect(popupPage, &QWebEnginePage::geometryChangeRequested,
                popupView, [popupView](const QRect &geometry) {
                    popupView->setGeometry(geometry);
                });

        popupView->show();
        return popupPage;
    }

    QWebEngineProfile *profile_;
    QWebEnginePage *page_ = nullptr;
    NativeAuthBridge *nativeAuthBridge_ = nullptr;
};
} // namespace

int main(int argc, char *argv[]) {
    QApplication app(argc, argv);
    QCoreApplication::setOrganizationName(QStringLiteral("AIGsniper"));
    QCoreApplication::setApplicationName(QStringLiteral("NeuroNet"));
    QCoreApplication::setApplicationVersion(QStringLiteral("0.1.3"));
    QGuiApplication::setDesktopFileName(QStringLiteral("neuronet"));

    const QIcon applicationIcon = resolveApplicationIcon();
    if (!applicationIcon.isNull()) {
        QGuiApplication::setWindowIcon(applicationIcon);
    }

    QCommandLineParser parser;
    parser.setApplicationDescription(
        QStringLiteral("Native Linux desktop host for the NeuroNet web application.")
    );
    parser.addHelpOption();
    parser.addOption(QCommandLineOption(
        QStringList{QStringLiteral("smoke-test")},
        QStringLiteral("Open the frontend and exit after its first successful load (automated smoke test).")
    ));
    parser.addOption(QCommandLineOption(
        QStringList{QStringLiteral("f"), QStringLiteral("frontend-dir")},
        QStringLiteral("Frontend directory containing index.html, src/ and tools/."),
        QStringLiteral("path")
    ));
    parser.process(app);

    // Keep automated smoke-test data separate from a developer's real profile.
    if (parser.isSet(QStringLiteral("smoke-test"))) {
        QStandardPaths::setTestModeEnabled(true);
    }

    const QString frontendRoot = resolveFrontendRoot(parser);
    if (frontendRoot.isEmpty()) {
        QMessageBox::critical(
            nullptr,
            QStringLiteral("NeuroNet frontend not found"),
            QStringLiteral(
                "Could not find index.html.\n\n"
                "Run this application from the NeuroNet checkout, install its frontend "
                "assets alongside the application, or pass --frontend-dir PATH."
            )
        );
        return 2;
    }

    FrontendServer server(frontendRoot);
    QString serverError;
    if (!server.start(&serverError)) {
        QMessageBox::critical(
            nullptr, QStringLiteral("NeuroNet could not start"), serverError
        );
        return 3;
    }

    const QString dataRoot =
        QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation);
    if (dataRoot.isEmpty() || !QDir().mkpath(dataRoot)) {
        QMessageBox::critical(
            nullptr,
            QStringLiteral("NeuroNet storage unavailable"),
            QStringLiteral("Could not create the application data directory.")
        );
        return 4;
    }

    const QString profileRoot = QDir(dataRoot).filePath(QStringLiteral("web-profile"));
    const QString cacheRoot = QDir(dataRoot).filePath(QStringLiteral("web-cache"));
    if (!QDir().mkpath(profileRoot) || !QDir().mkpath(cacheRoot)) {
        QMessageBox::critical(
            nullptr,
            QStringLiteral("NeuroNet storage unavailable"),
            QStringLiteral("Could not create the embedded browser profile directories.")
        );
        return 4;
    }

    auto *profile = new QWebEngineProfile(QStringLiteral("neuronet-desktop"), &app);
    profile->setPersistentStoragePath(profileRoot);
    profile->setCachePath(cacheRoot);
    profile->setHttpCacheType(QWebEngineProfile::DiskHttpCache);
    profile->setPersistentCookiesPolicy(QWebEngineProfile::AllowPersistentCookies);

    NeuroNetWindow window(profile, server.homeUrl());
    QObject::connect(
        profile, &QWebEngineProfile::downloadRequested, &window,
        [&window](QWebEngineDownloadRequest *download) {
            const QString suggestedName = download->downloadFileName().isEmpty()
                ? QStringLiteral("download")
                : download->downloadFileName();
            const QString destination = QFileDialog::getSaveFileName(
                &window,
                QStringLiteral("Save NeuroNet download"),
                QDir::home().filePath(suggestedName)
            );
            if (destination.isEmpty()) {
                download->cancel();
                return;
            }

            const QFileInfo target(destination);
            download->setDownloadDirectory(target.absolutePath());
            download->setDownloadFileName(target.fileName());
            download->accept();
        }
    );

    if (parser.isSet(QStringLiteral("smoke-test"))) {
        auto *smokeTimer = new QTimer(&app);
        smokeTimer->setInterval(100);
        int smokeAttempts = 0;
        bool probeInFlight = false;
        bool schedulerClickIssued = false;

        QObject::connect(
            window.mainPage(), &QWebEnginePage::loadFinished, &app,
            [&app, page = window.mainPage(), smokeTimer,
             expectedUrl = server.homeUrl()](bool ok) {
                if (page->url() != expectedUrl) {
                    return;
                }
                if (!ok) {
                    qCritical("NeuroNet frontend failed to load in smoke-test mode.");
                    app.exit(5);
                    return;
                }
                qInfo("NeuroNet frontend loaded successfully in smoke-test mode.");
                smokeTimer->start();
            }
        );

        QObject::connect(smokeTimer, &QTimer::timeout, &app,
            [&app, page = window.mainPage(), smokeTimer,
             &smokeAttempts, &probeInFlight, &schedulerClickIssued]() {
                if (probeInFlight) {
                    return;
                }
                if (++smokeAttempts > 600) {
                    qCritical("NeuroNet Scheduler navigation timed out in smoke-test mode.");
                    smokeTimer->stop();
                    app.exit(6);
                    return;
                }

                probeInFlight = true;
                const QString expression = schedulerClickIssued
                    ? QStringLiteral("(() => { const tool = document.querySelector('#schedulerTool'); return Boolean(tool && !tool.hidden && tool.getClientRects().length); })()")
                    : QStringLiteral(R"JS(
                        (() => {
                            const visible = (element) => Boolean(element && !element.hidden);
                            const loading = document.querySelector("#loadingOverlay");
                            if (loading && getComputedStyle(loading).display !== "none") return "loading";
                            const scheduler = document.querySelector("#schedulerTool");
                            if (visible(scheduler) && scheduler.getClientRects().length) return "ready";

                            // A fresh workspace may be showing optional onboarding.
                            // Dismiss it through its normal UI before continuing.
                            const onboarding = document.querySelector(".nn-onboard");
                            if (visible(onboarding)) {
                                const skip = onboarding.querySelector("[data-skip]");
                                if (skip) {
                                    skip.click();
                                    return "onboarding-dismissed";
                                }
                                return "waiting";
                            }

                            // Scheduler is no longer guaranteed to be pinned on a
                            // fresh profile. Open it through the same full tool
                            // catalogue available to a user instead.
                            const catalogue = document.querySelector(".nn-catalogue");
                            if (visible(catalogue)) {
                                const scheduler = catalogue.querySelector('button[data-open="scheduler"]');
                                if (scheduler) {
                                    scheduler.click();
                                    return "opened";
                                }
                                return "waiting";
                            }

                            const pinned = document.querySelector('.tool-btn[data-tool="scheduler"]');
                            if (pinned) {
                                pinned.click();
                                return "opened";
                            }

                            const browse = document.querySelector("#browseToolsBtn");
                            if (browse) {
                                browse.click();
                                return "catalogue";
                            }
                            return "waiting";
                        })()
                    )JS");

                page->runJavaScript(expression,
                    [&app, smokeTimer, &probeInFlight,
                     &schedulerClickIssued](const QVariant &result) {
                        if (schedulerClickIssued) {
                            if (!result.toBool()) {
                                probeInFlight = false;
                                return;
                            }
                            qInfo("NeuroNet Scheduler opened successfully in native smoke-test mode.");
                            smokeTimer->stop();
                            app.exit(0);
                            probeInFlight = false;
                            return;
                        }

                        const QString action = result.toString();
                        if (action == QStringLiteral("ready")) {
                            qInfo("NeuroNet Scheduler opened successfully in native smoke-test mode.");
                            smokeTimer->stop();
                            app.exit(0);
                        } else if (action == QStringLiteral("opened")) {
                            schedulerClickIssued = true;
                            qInfo("NeuroNet smoke test opened Scheduler through the available tool navigation.");
                        } else if (action == QStringLiteral("catalogue")) {
                            qInfo("NeuroNet smoke test opened the full tool catalogue.");
                        } else if (action == QStringLiteral("onboarding-dismissed")) {
                            qInfo("NeuroNet smoke test dismissed optional first-run onboarding.");
                        }
                        probeInFlight = false;
                    }
                );
            }
        );

        QTimer::singleShot(60'000, &app, [&app, smokeTimer]() {
            qCritical("NeuroNet native smoke test timed out before Scheduler became interactive.");
            smokeTimer->stop();
            app.exit(6);
        });
    }

    window.show();
    return app.exec();
}