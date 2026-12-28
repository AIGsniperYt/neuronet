#include "nativeAuthBridge.h"

#include <QCryptographicHash>
#include <QDesktopServices>
#include <QHostAddress>
#include <QJsonDocument>
#include <QJsonObject>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QRandomGenerator>
#include <QProcess>
#include <QStandardPaths>
#include <QRegularExpression>
#include <QTcpSocket>
#include <QUrl>
#include <QUrlQuery>

namespace {
const QUrl kBackendConfigUrl(
    QStringLiteral("https://neuronet-backend.onrender.com/auth/config"));
const QUrl kDesktopExchangeUrl(
    QStringLiteral("https://neuronet-backend.onrender.com/auth/desktop/exchange"));
const QByteArray kFrontendOrigin("http://127.0.0.1:4173");
constexpr int kAuthorizationTimeoutMs = 180000;
constexpr int kExchangeTimeoutMs = 30000;
constexpr qsizetype kMaximumCallbackBytes = 8192;

QString callbackValue(const QUrl &callbackUrl, const QString &name) {
    const QUrlQuery query(callbackUrl);
    if (query.hasQueryItem(name)) {
        return query.queryItemValue(name);
    }
    if (callbackUrl.hasFragment()) {
        const QUrlQuery fragment(callbackUrl.fragment());
        return fragment.queryItemValue(name);
    }
    return {};
}

int callbackValueCount(const QUrl &callbackUrl, const QString &name) {
    const QUrlQuery query(callbackUrl);
    int count = query.allQueryItemValues(name).size();
    if (callbackUrl.hasFragment()) {
        const QUrlQuery fragment(callbackUrl.fragment());
        count += fragment.allQueryItemValues(name).size();
    }
    return count;
}
} // namespace

NativeAuthBridge::NativeAuthBridge(QObject *parent)
    : QObject(parent) {
    timeout_.setSingleShot(true);

    connect(&timeout_, &QTimer::timeout, this, [this]() {
        finishWithError(
            QStringLiteral("Google sign-in timed out. Please try again.")
        );
    });

    connect(&loopbackServer_, &QTcpServer::newConnection, this, [this]() {
        while (loopbackServer_.hasPendingConnections()) {
            QTcpSocket *socket = loopbackServer_.nextPendingConnection();
            socket->setReadBufferSize(kMaximumCallbackBytes + 1);

            connect(socket, &QTcpSocket::readyRead, this, [this, socket]() {
                handleCallbackRequest(socket);
            });
            connect(socket, &QTcpSocket::disconnected,
                    socket, &QObject::deleteLater);
        }
    });
}

QByteArray NativeAuthBridge::randomBase64Url(int byteCount) {
    QByteArray bytes;
    bytes.reserve(byteCount);

    while (bytes.size() < byteCount) {
        const quint32 value = QRandomGenerator::system()->generate();
        for (int shift = 0; shift < 32 && bytes.size() < byteCount; shift += 8) {
            bytes.append(static_cast<char>((value >> shift) & 0xff));
        }
    }

    return bytes.toBase64(QByteArray::Base64UrlEncoding |
                          QByteArray::OmitTrailingEquals);
}

bool NativeAuthBridge::openSystemUpdates() {
#ifdef Q_OS_LINUX
    // KDE Discover owns APT transactions, authentication and package locks.
    const QString discover = QStandardPaths::findExecutable(
        QStringLiteral("plasma-discover")
    );
    if (discover.isEmpty()) return false;
    return QProcess::startDetached(
        discover, {QStringLiteral("--mode"), QStringLiteral("update")}
    );
#else
    return false;
#endif
}

void NativeAuthBridge::startGoogleLogin() {
    if (active_) {
        emit loginFailed(
            QStringLiteral("A Google sign-in attempt is already in progress.")
        );
        return;
    }

    active_ = true;
    callbackHandled_ = false;
    timeout_.start(kAuthorizationTimeoutMs);
    fetchDesktopClientId();
}

void NativeAuthBridge::fetchDesktopClientId() {
    QNetworkRequest request(kBackendConfigUrl);
    request.setRawHeader("Accept", "application/json");
    request.setAttribute(QNetworkRequest::CacheLoadControlAttribute,
                         QNetworkRequest::AlwaysNetwork);

    QNetworkReply *reply = network_.get(request);
    activeReply_ = reply;

    connect(reply, &QNetworkReply::finished, this, [this, reply]() {
        if (activeReply_ == reply) {
            activeReply_ = nullptr;
        }

        const QByteArray responseBytes = reply->readAll();
        const int status = reply->attribute(
            QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const QNetworkReply::NetworkError networkError = reply->error();
        reply->deleteLater();

        if (!active_) return;
        if (networkError != QNetworkReply::NoError || status < 200 || status >= 300) {
            finishWithError(
                QStringLiteral("NeuroNet could not retrieve its desktop sign-in configuration.")
            );
            return;
        }

        QJsonParseError parseError;
        const QJsonDocument document =
            QJsonDocument::fromJson(responseBytes, &parseError);
        if (parseError.error != QJsonParseError::NoError ||
            !document.isObject()) {
            finishWithError(
                QStringLiteral("The sign-in service returned an invalid configuration.")
            );
            return;
        }

        const QString clientId =
            document.object().value(QStringLiteral("desktopClientId")).toString();
        if (clientId.trimmed().isEmpty()) {
            finishWithError(
                QStringLiteral(
                    "Native Google sign-in is not configured yet. "
                    "The desktop OAuth client still needs to be enabled on the backend."
                )
            );
            return;
        }

        beginBrowserAuthorization(clientId);
    });
}

void NativeAuthBridge::beginBrowserAuthorization(const QString &clientId) {
    clientId_ = clientId;
    state_ = QString::fromLatin1(randomBase64Url(32));
    codeVerifier_ = QString::fromLatin1(randomBase64Url(32));

    const QByteArray challengeBytes = QCryptographicHash::hash(
        codeVerifier_.toLatin1(), QCryptographicHash::Sha256
    ).toBase64(QByteArray::Base64UrlEncoding |
               QByteArray::OmitTrailingEquals);
    const QString codeChallenge = QString::fromLatin1(challengeBytes);

    if (!loopbackServer_.listen(QHostAddress::LocalHost, 0)) {
        finishWithError(
            QStringLiteral("NeuroNet could not open a temporary local sign-in callback.")
        );
        return;
    }

    redirectUri_ = QStringLiteral("http://127.0.0.1:%1")
        .arg(loopbackServer_.serverPort());

    QUrl authorizationUrl(
        QStringLiteral("https://accounts.google.com/o/oauth2/v2/auth")
    );
    QUrlQuery query;
    query.addQueryItem(QStringLiteral("client_id"), clientId_);
    query.addQueryItem(QStringLiteral("redirect_uri"), redirectUri_);
    query.addQueryItem(QStringLiteral("response_type"), QStringLiteral("code"));
    query.addQueryItem(QStringLiteral("scope"), QStringLiteral("openid email profile"));
    query.addQueryItem(QStringLiteral("state"), state_);
    query.addQueryItem(QStringLiteral("code_challenge"), codeChallenge);
    query.addQueryItem(QStringLiteral("code_challenge_method"), QStringLiteral("S256"));
    authorizationUrl.setQuery(query);

    timeout_.start(kAuthorizationTimeoutMs);
    if (!QDesktopServices::openUrl(authorizationUrl)) {
        finishWithError(
            QStringLiteral("NeuroNet could not open your system browser for Google sign-in.")
        );
    }
}

void NativeAuthBridge::sendLoopbackResponse(
    QTcpSocket *socket,
    int status,
    const QByteArray &reason,
    const QByteArray &body
) {
    if (!socket || socket->state() == QAbstractSocket::UnconnectedState) {
        return;
    }

    QByteArray response =
        "HTTP/1.1 " + QByteArray::number(status) + " " + reason + "\r\n";
    response += "Content-Type: text/html; charset=utf-8\r\n";
    response += "Content-Length: " + QByteArray::number(body.size()) + "\r\n";
    response += "Cache-Control: no-store\r\n";
    response += "X-Content-Type-Options: nosniff\r\n";
    response += "Connection: close\r\n\r\n";
    response += body;

    socket->write(response);
    socket->disconnectFromHost();
}

void NativeAuthBridge::handleCallbackRequest(QTcpSocket *socket) {
    if (!socket || callbackHandled_) {
        return;
    }

    if (!socket->peerAddress().isLoopback()) {
        sendLoopbackResponse(
            socket, 403, "Forbidden",
            "<!doctype html><title>NeuroNet</title><p>Local callback only.</p>"
        );
        return;
    }

    QByteArray request = socket->property("neuronetCallbackBuffer").toByteArray();
    request += socket->readAll();
    if (request.size() > kMaximumCallbackBytes) {
        sendLoopbackResponse(
            socket, 431, "Request Header Fields Too Large",
            "<!doctype html><title>NeuroNet</title><p>Request too large.</p>"
        );
        return;
    }
    socket->setProperty("neuronetCallbackBuffer", request);

    const qsizetype headerEnd = request.indexOf("\r\n\r\n");
    if (headerEnd < 0) {
        return;
    }

    const qsizetype lineEnd = request.indexOf("\r\n");
    if (lineEnd < 0) {
        sendLoopbackResponse(
            socket, 400, "Bad Request",
            "<!doctype html><title>NeuroNet</title><p>Invalid sign-in response.</p>"
        );
        return;
    }

    const QList<QByteArray> requestParts = request.first(lineEnd).split(' ');
    if (requestParts.size() != 3 || requestParts.at(0) != "GET" ||
        !requestParts.at(2).startsWith("HTTP/1.")) {
        sendLoopbackResponse(
            socket, 405, "Method Not Allowed",
            "<!doctype html><title>NeuroNet</title><p>Invalid sign-in response.</p>"
        );
        return;
    }

    QByteArray hostHeader;
    const QList<QByteArray> headerLines = request.first(headerEnd).split('\n');
    for (const QByteArray &rawLine : headerLines) {
        const QByteArray line = rawLine.trimmed();
        if (line.left(5).compare("host:", Qt::CaseInsensitive) == 0) {
            hostHeader = line.mid(5).trimmed().toLower();
            break;
        }
    }

    const QByteArray expectedHost =
        QByteArray("127.0.0.1:") + QByteArray::number(loopbackServer_.serverPort());
    if (hostHeader != expectedHost) {
        sendLoopbackResponse(
            socket, 421, "Misdirected Request",
            "<!doctype html><title>NeuroNet</title><p>Invalid callback host.</p>"
        );
        return;
    }

    const QUrl callbackUrl = QUrl::fromEncoded(
        QByteArray("http://127.0.0.1") + requestParts.at(1)
    );
    if (!callbackUrl.isValid() || callbackUrl.path() != QStringLiteral("/") ||
        callbackUrl.host() != QStringLiteral("127.0.0.1")) {
        sendLoopbackResponse(
            socket, 400, "Bad Request",
            "<!doctype html><title>NeuroNet</title><p>Invalid callback address.</p>"
        );
        return;
    }

    if (callbackValueCount(callbackUrl, QStringLiteral("state")) != 1 ||
        callbackValue(callbackUrl, QStringLiteral("state")) != state_) {
        sendLoopbackResponse(
            socket, 400, "Bad Request",
            "<!doctype html><title>NeuroNet</title><p>Sign-in verification failed. Return to NeuroNet.</p>"
        );
        return;
    }

    const QString oauthError = callbackValue(callbackUrl, QStringLiteral("error"));
    if (!oauthError.isEmpty()) {
        callbackHandled_ = true;
        loopbackServer_.close();
        sendLoopbackResponse(
            socket, 200, "OK",
            "<!doctype html><title>NeuroNet</title><p>Sign-in was not completed. You can close this tab.</p>"
        );
        finishWithError(
            QStringLiteral("Google sign-in was not completed (%1).").arg(oauthError)
        );
        return;
    }

    const QString code = callbackValue(callbackUrl, QStringLiteral("code"));
    if (callbackValueCount(callbackUrl, QStringLiteral("code")) != 1 ||
        code.size() < 10 || code.size() > 2048) {
        sendLoopbackResponse(
            socket, 400, "Bad Request",
            "<!doctype html><title>NeuroNet</title><p>Google did not return a valid sign-in code.</p>"
        );
        return;
    }

    callbackHandled_ = true;
    loopbackServer_.close();
    sendLoopbackResponse(
        socket, 200, "OK",
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>NeuroNet</title></head>"
        "<body><p>Sign-in complete. You can close this tab and return to NeuroNet.</p></body></html>"
    );
    timeout_.start(kExchangeTimeoutMs);
    exchangeAuthorizationCode(code);
}

void NativeAuthBridge::exchangeAuthorizationCode(const QString &code) {
    QNetworkRequest request(kDesktopExchangeUrl);
    request.setHeader(QNetworkRequest::ContentTypeHeader,
                      QStringLiteral("application/json"));
    request.setRawHeader("Accept", "application/json");
    request.setRawHeader("Origin", kFrontendOrigin);
    request.setRawHeader("X-Requested-With", "NeuroNetDesktop");

    QJsonObject payload;
    payload.insert(QStringLiteral("code"), code);
    payload.insert(QStringLiteral("redirectUri"), redirectUri_);
    payload.insert(QStringLiteral("codeVerifier"), codeVerifier_);

    QNetworkReply *reply = network_.post(
        request,
        QJsonDocument(payload).toJson(QJsonDocument::Compact)
    );
    activeReply_ = reply;

    connect(reply, &QNetworkReply::finished, this, [this, reply]() {
        if (activeReply_ == reply) {
            activeReply_ = nullptr;
        }

        const QByteArray responseBytes = reply->readAll();
        const int status = reply->attribute(
            QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const QNetworkReply::NetworkError networkError = reply->error();
        reply->deleteLater();

        if (!active_) return;

        QJsonParseError parseError;
        const QJsonDocument document =
            QJsonDocument::fromJson(responseBytes, &parseError);
        const QJsonObject response =
            parseError.error == QJsonParseError::NoError && document.isObject()
                ? document.object()
                : QJsonObject();

        if (networkError != QNetworkReply::NoError || status < 200 || status >= 300) {
            const QString message = response.value(QStringLiteral("error")).toString();
            finishWithError(
                message.isEmpty()
                    ? QStringLiteral("NeuroNet could not complete Google sign-in.")
                    : message
            );
            return;
        }

        const QString token = response.value(QStringLiteral("token")).toString();
        static const QRegularExpression tokenPattern(
            QStringLiteral("^[A-Za-z0-9_-]{43}$")
        );
        if (!tokenPattern.match(token).hasMatch()) {
            finishWithError(
                QStringLiteral("The sign-in service returned an invalid NeuroNet session.")
            );
            return;
        }

        finishWithToken(token);
    });
}

void NativeAuthBridge::finishWithError(const QString &message) {
    timeout_.stop();
    if (activeReply_) {
        QNetworkReply *reply = activeReply_;
        activeReply_ = nullptr;
        reply->abort();
    }
    if (loopbackServer_.isListening()) {
        loopbackServer_.close();
    }

    active_ = false;
    callbackHandled_ = false;
    clientId_.clear();
    redirectUri_.clear();
    state_.clear();
    codeVerifier_.clear();

    emit loginFailed(message);
}

void NativeAuthBridge::finishWithToken(const QString &token) {
    timeout_.stop();
    if (loopbackServer_.isListening()) {
        loopbackServer_.close();
    }

    active_ = false;
    callbackHandled_ = false;
    clientId_.clear();
    redirectUri_.clear();
    state_.clear();
    codeVerifier_.clear();

    emit loginSucceeded(token);
}