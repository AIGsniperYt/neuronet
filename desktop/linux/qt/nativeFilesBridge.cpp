#include "nativeFilesBridge.h"

#include <QDate>
#include <QDesktopServices>
#include <QDir>
#include <QDirIterator>
#include <QFile>
#include <QFileDialog>
#include <QFileInfo>
#include <QSaveFile>
#include <QRegularExpression>
#include <QSettings>
#include <QUrl>
#include <QWidget>

#include <algorithm>

namespace {
constexpr qint64 kMaximumMarkdownBytes = 16LL * 1024 * 1024;
const QString kRepositorySetting = QStringLiteral("journal/repositoryRoot");

bool pathIsInside(const QString &root, const QString &path) {
    const QString prefix = root.endsWith(QDir::separator())
        ? root
        : root + QDir::separator();
    return path == root || path.startsWith(prefix);
}

QString displayRelativePath(const QString &root, const QString &path) {
    return QDir(root).relativeFilePath(path).replace(QDir::separator(), QLatin1Char('/'));
}
}

NativeFilesBridge::NativeFilesBridge(QWidget *dialogParent, QObject *parent)
    : QObject(parent), dialogParent_(dialogParent) {}

QString NativeFilesBridge::repositoryRoot() const {
    const QString saved = QSettings().value(kRepositorySetting).toString();
    const QFileInfo info(saved);
    return info.exists() && info.isDir() ? info.canonicalFilePath() : QString();
}

QVariantMap NativeFilesBridge::errorResult(const QString &message) const {
    return {{QStringLiteral("ok"), false}, {QStringLiteral("error"), message}};
}

QVariantMap NativeFilesBridge::repositoryInfo() const {
    const QString root = repositoryRoot();
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("ready"), !root.isEmpty()},
        {QStringLiteral("path"), root},
        {QStringLiteral("name"), root.isEmpty() ? QString() : QFileInfo(root).fileName()}
    };
}

QVariantMap NativeFilesBridge::chooseRepositoryFolder() {
    const QString current = repositoryRoot();
    const QString picked = QFileDialog::getExistingDirectory(
        dialogParent_,
        QStringLiteral("Choose Journal folder"),
        current.isEmpty() ? QDir::homePath() : current,
        QFileDialog::ShowDirsOnly
    );
    if (picked.isEmpty()) return {{QStringLiteral("ok"), false}, {QStringLiteral("cancelled"), true}};

    const QString canonical = QFileInfo(picked).canonicalFilePath();
    if (canonical.isEmpty() || !QFileInfo(canonical).isDir()) {
        return errorResult(QStringLiteral("That folder is not available."));
    }
    QSettings().setValue(kRepositorySetting, canonical);
    return repositoryInfo();
}

QVariantMap NativeFilesBridge::openRepositoryFolder() const {
    const QString root = repositoryRoot();
    if (root.isEmpty()) return errorResult(QStringLiteral("Choose a Journal folder first."));
    return {{QStringLiteral("ok"), QDesktopServices::openUrl(QUrl::fromLocalFile(root))}};
}

QString NativeFilesBridge::safeMarkdownPath(const QString &relativePath,
                                            bool mayNotExist,
                                            QString *error) const {
    const auto fail = [error](const QString &message) {
        if (error) *error = message;
        return QString();
    };
    const QString root = repositoryRoot();
    if (root.isEmpty()) return fail(QStringLiteral("Choose a Journal folder first."));
    if (relativePath.trimmed().isEmpty() || QFileInfo(relativePath).isAbsolute()) {
        return fail(QStringLiteral("Choose a Markdown file inside the Journal folder."));
    }
    const QString normalized = QDir::cleanPath(relativePath).replace(QLatin1Char('\\'), QLatin1Char('/'));
    if (normalized == QStringLiteral("..") || normalized.startsWith(QStringLiteral("../")) ||
        normalized.contains(QStringLiteral("/../")) ||
        !(normalized.endsWith(QStringLiteral(".md"), Qt::CaseInsensitive) ||
          normalized.endsWith(QStringLiteral(".markdown"), Qt::CaseInsensitive))) {
        return fail(QStringLiteral("Only Markdown files inside the selected folder can be opened."));
    }

    const QString candidate = QDir(root).absoluteFilePath(normalized);
    const QFileInfo info(candidate);
    if (info.exists()) {
        const QString canonical = info.canonicalFilePath();
        if (canonical.isEmpty() || !pathIsInside(root, canonical) || info.isSymLink()) {
            return fail(QStringLiteral("That file is outside the selected folder or is a link."));
        }
        if (!info.isFile()) return fail(QStringLiteral("That path is not a file."));
        if (info.size() > kMaximumMarkdownBytes) {
            return fail(QStringLiteral("This Markdown file is larger than 16 MB and cannot be opened in the editor."));
        }
        return canonical;
    }
    if (!mayNotExist) return fail(QStringLiteral("That Markdown file no longer exists."));

    const QString parentPath = QFileInfo(candidate).absolutePath();
    const QString canonicalParent = QFileInfo(parentPath).canonicalFilePath();
    if (canonicalParent.isEmpty() || !pathIsInside(root, canonicalParent)) {
        return fail(QStringLiteral("The new file must stay inside the selected folder."));
    }
    return QDir(canonicalParent).filePath(QFileInfo(candidate).fileName());
}

QString NativeFilesBridge::safeDirectoryPath(const QString &relativePath,
                                              bool mayNotExist,
                                              QString *error) const {
    const auto fail = [error](const QString &message) {
        if (error) *error = message;
        return QString();
    };
    const QString root = repositoryRoot();
    if (root.isEmpty()) return fail(QStringLiteral("Choose a Journal folder first."));
    if (relativePath.trimmed().isEmpty()) return root;
    if (QFileInfo(relativePath).isAbsolute()) {
        return fail(QStringLiteral("Choose a folder inside the Journal folder."));
    }
    const QString normalized = QDir::cleanPath(relativePath).replace(QLatin1Char('\\'), QLatin1Char('/'));
    if (normalized == QStringLiteral("..") || normalized.startsWith(QStringLiteral("../")) ||
        normalized.contains(QStringLiteral("/../"))) {
        return fail(QStringLiteral("The folder must stay inside the selected Journal folder."));
    }
    const QString candidate = QDir(root).absoluteFilePath(normalized);
    const QFileInfo info(candidate);
    if (info.exists()) {
        const QString canonical = info.canonicalFilePath();
        if (canonical.isEmpty() || !pathIsInside(root, canonical) || info.isSymLink() || !info.isDir()) {
            return fail(QStringLiteral("That folder is outside the selected folder or is a link."));
        }
        return canonical;
    }
    if (!mayNotExist) return fail(QStringLiteral("That folder no longer exists."));
    const QString parent = QFileInfo(candidate).absolutePath();
    const QString canonicalParent = QFileInfo(parent).canonicalFilePath();
    if (canonicalParent.isEmpty() || !pathIsInside(root, canonicalParent)) {
        return fail(QStringLiteral("The new folder must stay inside the selected folder."));
    }
    return QDir(canonicalParent).filePath(QFileInfo(candidate).fileName());
}

QVariantList NativeFilesBridge::listDirectories() const {
    QVariantList directories;
    const QString root = repositoryRoot();
    if (root.isEmpty()) return directories;
    QDirIterator iterator(root, QDir::Dirs | QDir::NoDotAndDotDot,
                          QDirIterator::Subdirectories);
    while (iterator.hasNext()) {
        const QString path = iterator.next();
        const QFileInfo info = iterator.fileInfo();
        const QString relative = displayRelativePath(root, path);
        if (info.isSymLink() || !pathIsInside(root, info.canonicalFilePath()) ||
            relative.split(QLatin1Char('/')).contains(QStringLiteral(".git"))) {
            continue;
        }
        directories.push_back(QVariantMap{
            {QStringLiteral("path"), relative},
            {QStringLiteral("name"), info.fileName()}
        });
    }
    std::sort(directories.begin(), directories.end(), [](const QVariant &left, const QVariant &right) {
        return left.toMap().value(QStringLiteral("path")).toString().compare(
            right.toMap().value(QStringLiteral("path")).toString(), Qt::CaseInsensitive) < 0;
    });
    return directories;
}

QVariantList NativeFilesBridge::listMarkdownFiles() const {
    QVariantList files;
    const QString root = repositoryRoot();
    if (root.isEmpty()) return files;

    QDirIterator iterator(root, {QStringLiteral("*.md"), QStringLiteral("*.markdown")},
                          QDir::Files | QDir::NoDotAndDotDot,
                          QDirIterator::Subdirectories);
    while (iterator.hasNext()) {
        const QString path = iterator.next();
        const QFileInfo info = iterator.fileInfo();
        const QString relative = displayRelativePath(root, path);
        if (info.isSymLink() || !pathIsInside(root, info.canonicalFilePath()) ||
            relative.split(QLatin1Char('/')).contains(QStringLiteral(".git"))) {
            continue;
        }
        files.push_back(QVariantMap{
            {QStringLiteral("path"), relative},
            {QStringLiteral("name"), info.fileName()},
            {QStringLiteral("size"), info.size()},
            {QStringLiteral("modifiedAt"), info.lastModified().toMSecsSinceEpoch()}
        });
    }
    std::sort(files.begin(), files.end(), [](const QVariant &left, const QVariant &right) {
        const QVariantMap a = left.toMap();
        const QVariantMap b = right.toMap();
        return a.value(QStringLiteral("modifiedAt")).toLongLong() >
               b.value(QStringLiteral("modifiedAt")).toLongLong();
    });
    return files;
}

QVariantMap NativeFilesBridge::createDirectory(const QString &parentRelativePath,
                                                const QString &name) const {
    QString error;
    const QString parent = safeDirectoryPath(parentRelativePath, false, &error);
    if (parent.isEmpty()) return errorResult(error);
    const QString cleanName = name.trimmed();
    if (cleanName.isEmpty() || cleanName == QStringLiteral(".") || cleanName == QStringLiteral("..") ||
        cleanName.contains(QLatin1Char('/')) || cleanName.contains(QLatin1Char('\\')) ||
        cleanName.contains(QChar::Null)) {
        return errorResult(QStringLiteral("Enter a folder name without a path."));
    }
    if (!QDir(parent).mkdir(cleanName)) {
        return errorResult(QStringLiteral("That folder already exists or could not be created."));
    }
    const QString fullPath = QDir(parent).filePath(cleanName);
    return {{QStringLiteral("ok"), true},
            {QStringLiteral("path"), displayRelativePath(repositoryRoot(), fullPath)}};
}

QVariantMap NativeFilesBridge::moveMarkdownFile(const QString &relativePath,
                                                 const QString &targetDirectory,
                                                 const QString &newName) const {
    QString error;
    const QString source = safeMarkdownPath(relativePath, false, &error);
    if (source.isEmpty()) return errorResult(error);
    const QString directory = safeDirectoryPath(targetDirectory, false, &error);
    if (directory.isEmpty()) return errorResult(error);

    QString fileName = newName.trimmed();
    if (fileName.isEmpty()) fileName = QFileInfo(source).fileName();
    if (fileName == QStringLiteral(".") || fileName == QStringLiteral("..") ||
        fileName.contains(QLatin1Char('/')) || fileName.contains(QLatin1Char('\\')) ||
        QFileInfo(fileName).fileName() != fileName) {
        return errorResult(QStringLiteral("Enter a file name without a path."));
    }
    if (!fileName.endsWith(QStringLiteral(".md"), Qt::CaseInsensitive) &&
        !fileName.endsWith(QStringLiteral(".markdown"), Qt::CaseInsensitive)) {
        const QString suffix = QFileInfo(source).suffix();
        fileName += QStringLiteral(".") + (suffix.isEmpty() ? QStringLiteral("md") : suffix);
    }
    const QString destination = QDir(directory).filePath(fileName);
    if (QDir::cleanPath(source) == QDir::cleanPath(destination)) {
        return {{QStringLiteral("ok"), true},
                {QStringLiteral("path"), displayRelativePath(repositoryRoot(), destination)}};
    }
    if (QFileInfo::exists(destination)) {
        return errorResult(QStringLiteral("A file with that name already exists in the destination folder."));
    }
    if (!QFile::rename(source, destination)) {
        return errorResult(QStringLiteral("Could not move that Markdown file."));
    }
    return {{QStringLiteral("ok"), true},
            {QStringLiteral("path"), displayRelativePath(repositoryRoot(), destination)}};
}

QVariantMap NativeFilesBridge::readMarkdownFile(const QString &relativePath) const {
    QString error;
    const QString path = safeMarkdownPath(relativePath, false, &error);
    if (path.isEmpty()) return errorResult(error);

    QFile file(path);
    if (!file.open(QIODevice::ReadOnly)) return errorResult(file.errorString());
    const QByteArray bytes = file.readAll();
    if (file.error() != QFileDevice::NoError) return errorResult(file.errorString());
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("path"), displayRelativePath(repositoryRoot(), path)},
        {QStringLiteral("contents"), QString::fromUtf8(bytes)}
    };
}

QVariantMap NativeFilesBridge::writeMarkdownFile(const QString &relativePath,
                                                  const QString &contents) const {
    if (contents.toUtf8().size() > kMaximumMarkdownBytes) {
        return errorResult(QStringLiteral("This Markdown file is larger than 16 MB and cannot be saved from the editor."));
    }
    QString error;
    const QString path = safeMarkdownPath(relativePath, true, &error);
    if (path.isEmpty()) return errorResult(error);
    if (!QFileInfo(QFileInfo(path).absolutePath()).isDir()) {
        return errorResult(QStringLiteral("The parent folder does not exist."));
    }

    QSaveFile file(path);
    if (!file.open(QIODevice::WriteOnly)) return errorResult(file.errorString());
    const QByteArray bytes = contents.toUtf8();
    if (file.write(bytes) != bytes.size() || !file.commit()) return errorResult(file.errorString());
    return {{QStringLiteral("ok"), true}, {QStringLiteral("path"), displayRelativePath(repositoryRoot(), path)}};
}

QVariantMap NativeFilesBridge::deleteMarkdownFile(const QString &relativePath) const {
    QString error;
    const QString path = safeMarkdownPath(relativePath, false, &error);
    if (path.isEmpty()) return errorResult(error);
    if (!QFile::remove(path)) return errorResult(QStringLiteral("Could not delete the Markdown file."));
    return {{QStringLiteral("ok"), true}, {QStringLiteral("path"), relativePath}};
}

QVariantMap NativeFilesBridge::createJournalEntry(const QString &contents,
                                                   const QString &nameHint,
                                                   const QString &targetDirectory) const {
    const QString root = repositoryRoot();
    if (root.isEmpty()) return errorResult(QStringLiteral("Choose a Journal folder first."));
    QString directoryError;
    const QString target = safeDirectoryPath(targetDirectory, true, &directoryError);
    if (target.isEmpty()) return errorResult(directoryError);
    if (!QDir().mkpath(target)) return errorResult(QStringLiteral("Could not create the destination folder."));

    const QString day = QDate::currentDate().toString(QStringLiteral("yyyy-MM-dd"));
    QString baseName = nameHint;
    baseName.replace(QRegularExpression(QStringLiteral("[^A-Za-z0-9._-]+")), QStringLiteral("-"));
    baseName.remove(QRegularExpression(QStringLiteral("^-+|-+$")));
    if (baseName.isEmpty()) baseName = day;
    QString relativeDirectory = displayRelativePath(root, target);
    if (relativeDirectory == QStringLiteral(".")) relativeDirectory.clear();
    QString relative = relativeDirectory.isEmpty()
        ? baseName + QStringLiteral(".md")
        : relativeDirectory + QLatin1Char('/') + baseName + QStringLiteral(".md");
    if (QFileInfo::exists(QDir(root).filePath(relative))) {
        QFile existing(QDir(root).filePath(relative));
        if (existing.open(QIODevice::ReadOnly) && existing.readAll() == contents.toUtf8()) {
            return {{QStringLiteral("ok"), true}, {QStringLiteral("path"), relative}};
        }
    }
    int suffix = 2;
    while (QFileInfo::exists(QDir(root).filePath(relative))) {
        relative = (relativeDirectory.isEmpty() ? QString() : relativeDirectory + QLatin1Char('/')) +
                   baseName + QStringLiteral("-") + QString::number(suffix++) + QStringLiteral(".md");
    }
    return writeMarkdownFile(relative, contents);
}
