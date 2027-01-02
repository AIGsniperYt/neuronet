#pragma once

#include <QObject>
#include <QString>
#include <QVariantMap>

class QWidget;

// Trust boundary:
// Registered ONLY on the main window's QWebChannel (never popups, never
// external frames, never HTTP server). All Markdown previews MUST be sanitized
// before reaching innerHTML in the SPA so untrusted content cannot invoke this
// bridge. All file operations are enforced in C++ to stay inside the canonical
// user-selected home folder, reject hidden/.git paths, restrict text files to
// .md, and refuse silent overwrites.
class NativeFilesystemBridge final : public QObject {
    Q_OBJECT

public:
    explicit NativeFilesystemBridge(QWidget *dialogParent = nullptr,
                                    QObject *parent = nullptr);

    // Non-invokable helper for C++ unit tests using a temporary directory.
    // Not exposed to Qt WebChannel / JavaScript.
    void setHomeFolderForTesting(const QString &path);

    Q_INVOKABLE QVariantMap getHomeInfo() const;
    Q_INVOKABLE QVariantMap chooseHomeFolder();
    Q_INVOKABLE QVariantMap clearHomeFolder();

    Q_INVOKABLE QVariantMap listMarkdownFiles() const;
    Q_INVOKABLE QVariantMap listFolders() const;
    Q_INVOKABLE QVariantMap readFile(const QString &relPath) const;
    Q_INVOKABLE QVariantMap writeFileAtomic(const QString &relPath,
                                            const QString &content,
                                            const QString &expectedHash = QString(),
                                            bool mustNotExist = false);
    Q_INVOKABLE QVariantMap createFolder(const QString &relPath);
    Q_INVOKABLE QVariantMap renameEntry(const QString &oldRelPath,
                                        const QString &newRelPath);
    Q_INVOKABLE QVariantMap createQuickCapture(const QString &title,
                                               const QString &body,
                                               const QString &isoDate = QString());

signals:
    void homeFolderChanged(const QString &homePath);

private:
    QString canonicalHomeRoot() const;
    bool resolveConfinedPath(const QString &relPath,
                             QString *outAbsolutePath,
                             QString *outNormalizedRel,
                             QString *outError,
                             bool requireExisting = false) const;

    static bool isMarkdownPath(const QString &relPath);
    static QString normalizeRelPath(const QString &rawPath);
    static QString computeSha256Hex(const QByteArray &bytes);
    static QString slugifyTitle(const QString &title);
    static QVariantMap makeError(const QString &error, const QVariantMap &extra = {});

    QWidget *dialogParent_ = nullptr;
    QString homePath_;
};
