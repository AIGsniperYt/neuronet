#pragma once

#include <QObject>
#include <QVariantList>
#include <QVariantMap>

class QWidget;

class NativeFilesBridge final : public QObject {
    Q_OBJECT

public:
    explicit NativeFilesBridge(QWidget *dialogParent, QObject *parent = nullptr);

    Q_INVOKABLE QVariantMap repositoryInfo() const;
    Q_INVOKABLE QVariantMap chooseRepositoryFolder();
    Q_INVOKABLE QVariantMap openRepositoryFolder() const;
    Q_INVOKABLE QVariantList listDirectories() const;
    Q_INVOKABLE QVariantList listMarkdownFiles() const;
    Q_INVOKABLE QVariantMap createDirectory(const QString &parentRelativePath,
                                            const QString &name) const;
    Q_INVOKABLE QVariantMap moveMarkdownFile(const QString &relativePath,
                                             const QString &targetDirectory,
                                             const QString &newName = QString()) const;
    Q_INVOKABLE QVariantMap readMarkdownFile(const QString &relativePath) const;
    Q_INVOKABLE QVariantMap writeMarkdownFile(const QString &relativePath,
                                              const QString &contents) const;
    Q_INVOKABLE QVariantMap deleteMarkdownFile(const QString &relativePath) const;
    Q_INVOKABLE QVariantMap createJournalEntry(const QString &contents,
                                               const QString &nameHint = QString(),
                                               const QString &targetDirectory = QStringLiteral("Journal")) const;

private:
    QString repositoryRoot() const;
    QString safeMarkdownPath(const QString &relativePath,
                             bool mayNotExist,
                             QString *error = nullptr) const;
    QString safeDirectoryPath(const QString &relativePath,
                              bool mayNotExist,
                              QString *error = nullptr) const;
    QVariantMap errorResult(const QString &message) const;

    QWidget *dialogParent_ = nullptr;
};
