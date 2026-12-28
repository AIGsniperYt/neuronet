#pragma once

#include <QByteArray>
#include <QObject>
#include <QNetworkReply>
#include <QNetworkAccessManager>
#include <QPointer>
#include <QTcpServer>
#include <QTimer>

class QNetworkReply;
class QTcpSocket;

class NativeAuthBridge final : public QObject {
    Q_OBJECT

public:
    explicit NativeAuthBridge(QObject *parent = nullptr);

    Q_INVOKABLE void startGoogleLogin();
    Q_INVOKABLE bool openSystemUpdates();

signals:
    void loginSucceeded(const QString &neuronetToken);
    void loginFailed(const QString &message);

private:
    void fetchDesktopClientId();
    void beginBrowserAuthorization(const QString &clientId);
    void handleCallbackRequest(QTcpSocket *socket);
    void exchangeAuthorizationCode(const QString &code);
    void finishWithError(const QString &message);
    void finishWithToken(const QString &token);

    static QByteArray randomBase64Url(int byteCount);
    static void sendLoopbackResponse(QTcpSocket *socket,
                                     int status,
                                     const QByteArray &reason,
                                     const QByteArray &body);

    QNetworkAccessManager network_;
    QPointer<QNetworkReply> activeReply_;
    QTcpServer loopbackServer_;
    QTimer timeout_;

    QString clientId_;
    QString redirectUri_;
    QString state_;
    QString codeVerifier_;

    bool active_ = false;
    bool callbackHandled_ = false;
};