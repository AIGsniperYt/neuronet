#include "nativeFilesystemBridge.h"

#include <QCryptographicHash>
#include <QDate>
#include <QDateTime>
#include <QDir>
#include <QDirIterator>
#include <QFile>
#include <QFileDialog>
#include <QFileInfo>
#include <QRegularExpression>
#include <QSaveFile>
#include <QSettings>
#include <QStringConverter>
#include <QVariantList>

namespace {
constexpr const char *kHomeFolderSettingKey = "desktop/homeFolder";
constexpr qint64 kMaxTextFileBytes = 8LL * 1024 * 1024; // 8 MiB
constexpr int kMaxListedEntries = 10000;
} // namespace

NativeFilesystemBridge::NativeFilesystemBridge(QWidget *dialogParent, QObject *parent)
    : QObject(parent), dialogParent_(dialogParent) {
    QSettings settings;
    const QString saved = settings.value(QString::fromLatin1(kHomeFolderSettingKey)).toString().trimmed();
    if (!saved.isEmpty()) {
        const QString canonical = QDir(saved).canonicalPath();
        homePath_ = canonical.isEmpty() ? saved : canonical;
    }
}

void NativeFilesystemBridge::setHomeFolderForTesting(const QString &path) {
    const QString canonical = QDir(path).canonicalPath();
    homePath_ = canonical.isEmpty() ? path : canonical;
}

bool NativeFilesystemBridge::isMarkdownPath(const QString &relPath) {
    return relPath.endsWith(QStringLiteral(".md"), Qt::CaseInsensitive);
}

QVariantMap NativeFilesystemBridge::makeError(const QString &error, const QVariantMap &extra) {
    QVariantMap out = extra;
    out.insert(QStringLiteral("ok"), false);
    out.insert(QStringLiteral("error"), error);
    return out;
}

QString NativeFilesystemBridge::normalizeRelPath(const QString &rawPath) {
    if (rawPath.isEmpty() || rawPath.contains(QChar::Null) || rawPath.contains(QLatin1Char('\\'))) {
        return {};
    }
    if (rawPath.startsWith(QLatin1Char('/'))) {
        return {};
    }
    if (rawPath.size() >= 2 && rawPath.at(0).isLetter() && rawPath.at(1) == QLatin1Char(':')) {
        return {};
    }

    const QStringList rawParts = rawPath.split(QLatin1Char('/'), Qt::SkipEmptyParts);
    QStringList parts;
    parts.reserve(rawParts.size());
    for (const QString &part : rawParts) {
        if (part == QStringLiteral(".")) {
            continue;
        }
        if (part == QStringLiteral("..") ||
            part.compare(QStringLiteral(".git"), Qt::CaseInsensitive) == 0 ||
            part.startsWith(QLatin1Char('.'))) {
            return {};
        }
        parts.append(part);
    }
    return parts.join(QLatin1Char('/'));
}

QString NativeFilesystemBridge::computeSha256Hex(const QByteArray &bytes) {
    return QString::fromLatin1(QCryptographicHash::hash(bytes, QCryptographicHash::Sha256).toHex());
}

QString NativeFilesystemBridge::slugifyTitle(const QString &title) {
    QString slug = title.toLower();
    slug.replace(QRegularExpression(QStringLiteral("[^a-z0-9]+")), QStringLiteral("-"));
    slug.replace(QRegularExpression(QStringLiteral("^-+|-+$")), QString());
    if (slug.size() > 60) {
        slug.truncate(60);
    }
    return slug.isEmpty() ? QStringLiteral("capture") : slug;
}

QString NativeFilesystemBridge::canonicalHomeRoot() const {
    if (homePath_.isEmpty()) {
        return {};
    }
    const QFileInfo info(homePath_);
    if (!info.exists() || !info.isDir()) {
        return {};
    }
    return QDir(homePath_).canonicalPath();
}

bool NativeFilesystemBridge::resolveConfinedPath(const QString &relPath,
                                                 QString *outAbsolutePath,
                                                 QString *outNormalizedRel,
                                                 QString *outError,
                                                 bool requireExisting) const {
    const QString root = canonicalHomeRoot();
    if (root.isEmpty()) {
        if (outError) *outError = QStringLiteral("No accessible home folder is selected.");
        return false;
    }

    const QString normalized = normalizeRelPath(relPath);
    if (normalized.isEmpty()) {
        if (outError) *outError = QStringLiteral("Invalid or disallowed relative path.");
        return false;
    }

    const QString rootPrefix = root + QDir::separator();
    const QString candidate = QDir(root).filePath(normalized);
    const QFileInfo candidateInfo(candidate);

    if (requireExisting && !candidateInfo.exists()) {
        if (outError) *outError = QStringLiteral("File or folder does not exist.");
        return false;
    }

    // Check symlink escape on the target itself (when it exists) or its nearest
    // existing ancestor directory (for new files/folders).
    QString checkPath;
    if (candidateInfo.exists() || candidateInfo.isSymLink()) {
        checkPath = candidateInfo.canonicalFilePath();
        if (checkPath.isEmpty() ||
            (checkPath != root && !checkPath.startsWith(rootPrefix))) {
            if (outError) *outError = QStringLiteral("Path escapes the selected home folder.");
            return false;
        }
    } else {
        QString ancestorPath = candidateInfo.path();
        while (!QFileInfo::exists(ancestorPath)) {
            const QString parentPath = QFileInfo(ancestorPath).path();
            if (parentPath.isEmpty() || parentPath == ancestorPath) {
                break;
            }
            ancestorPath = parentPath;
        }
        const QString canonicalAncestor = QDir(ancestorPath).canonicalPath();
        if (canonicalAncestor.isEmpty() ||
            (canonicalAncestor != root && !canonicalAncestor.startsWith(rootPrefix))) {
            if (outError) *outError = QStringLiteral("Parent directory escapes the selected home folder.");
            return false;
        }
        const QString cleanCandidate = QDir::cleanPath(candidate);
        if (!cleanCandidate.startsWith(rootPrefix)) {
            if (outError) *outError = QStringLiteral("Path escapes the selected home folder.");
            return false;
        }
        checkPath = cleanCandidate;
    }

    if (outAbsolutePath) *outAbsolutePath = checkPath;
    if (outNormalizedRel) *outNormalizedRel = normalized;
    return true;
}

QVariantMap NativeFilesystemBridge::getHomeInfo() const {
    const QString root = canonicalHomeRoot();
    const bool exists = !root.isEmpty();
    const bool writable = exists && QFileInfo(root).isWritable();
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("homePath"), exists ? root : homePath_},
        {QStringLiteral("configured"), !homePath_.isEmpty()},
        {QStringLiteral("exists"), exists},
        {QStringLiteral("writable"), writable}
    };
}

QVariantMap NativeFilesystemBridge::chooseHomeFolder() {
    const QString startDir = !canonicalHomeRoot().isEmpty()
        ? canonicalHomeRoot()
        : QDir::homePath();
    const QString chosen = QFileDialog::getExistingDirectory(
        dialogParent_,
        QStringLiteral("Choose NeuroNet's home folder"),
        startDir,
        QFileDialog::ShowDirsOnly | QFileDialog::DontResolveSymlinks
    );
    if (chosen.isEmpty()) {
        return {
            {QStringLiteral("ok"), true},
            {QStringLiteral("cancelled"), true},
            {QStringLiteral("homePath"), canonicalHomeRoot()}
        };
    }

    const QString canonical = QDir(chosen).canonicalPath();
    if (canonical.isEmpty()) {
        return makeError(QStringLiteral("Selected folder is not accessible."));
    }

    homePath_ = canonical;
    QSettings settings;
    settings.setValue(QString::fromLatin1(kHomeFolderSettingKey), homePath_);
    emit homeFolderChanged(homePath_);

    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("cancelled"), false},
        {QStringLiteral("homePath"), homePath_},
        {QStringLiteral("writable"), QFileInfo(homePath_).isWritable()}
    };
}

QVariantMap NativeFilesystemBridge::clearHomeFolder() {
    homePath_.clear();
    QSettings settings;
    settings.remove(QString::fromLatin1(kHomeFolderSettingKey));
    emit homeFolderChanged(QString());
    return {{QStringLiteral("ok"), true}};
}

QVariantMap NativeFilesystemBridge::listMarkdownFiles() const {
    const QString root = canonicalHomeRoot();
    if (root.isEmpty()) {
        return makeError(QStringLiteral("No accessible home folder is selected."));
    }

    const QDir rootDir(root);
    const QString rootPrefix = root + QDir::separator();
    QVariantList files;
    QDirIterator it(root, QDir::Files | QDir::NoDotAndDotDot, QDirIterator::Subdirectories);
    bool truncated = false;

    while (it.hasNext()) {
        it.next();
        const QFileInfo info = it.fileInfo();
        if (info.isSymLink()) continue;
        if (info.suffix().compare(QStringLiteral("md"), Qt::CaseInsensitive) != 0) continue;

        const QString canonical = info.canonicalFilePath();
        if (canonical.isEmpty() || !canonical.startsWith(rootPrefix)) continue;

        const QString rel = QDir::fromNativeSeparators(rootDir.relativeFilePath(canonical));
        if (normalizeRelPath(rel).isEmpty()) continue;

        if (files.size() >= kMaxListedEntries) {
            truncated = true;
            break;
        }
        files.append(QVariantMap{
            {QStringLiteral("path"), rel},
            {QStringLiteral("size"), info.size()},
            {QStringLiteral("mtimeMs"), info.lastModified().toMSecsSinceEpoch()}
        });
    }

    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("files"), files},
        {QStringLiteral("truncated"), truncated}
    };
}

QVariantMap NativeFilesystemBridge::listFolders() const {
    const QString root = canonicalHomeRoot();
    if (root.isEmpty()) {
        return makeError(QStringLiteral("No accessible home folder is selected."));
    }

    const QDir rootDir(root);
    const QString rootPrefix = root + QDir::separator();
    QVariantList folders;
    QDirIterator it(root, QDir::Dirs | QDir::NoDotAndDotDot, QDirIterator::Subdirectories);
    bool truncated = false;

    while (it.hasNext()) {
        it.next();
        const QFileInfo info = it.fileInfo();
        if (info.isSymLink()) continue;

        const QString canonical = info.canonicalFilePath();
        if (canonical.isEmpty() || !canonical.startsWith(rootPrefix)) continue;

        const QString rel = QDir::fromNativeSeparators(rootDir.relativeFilePath(canonical));
        if (normalizeRelPath(rel).isEmpty()) continue;

        if (folders.size() >= kMaxListedEntries) {
            truncated = true;
            break;
        }
        folders.append(rel);
    }

    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("folders"), folders},
        {QStringLiteral("truncated"), truncated}
    };
}

QVariantMap NativeFilesystemBridge::readFile(const QString &relPath) const {
    QString absPath;
    QString normRel;
    QString error;
    if (!resolveConfinedPath(relPath, &absPath, &normRel, &error, true)) {
        return makeError(error);
    }

    if (!isMarkdownPath(normRel)) {
        return makeError(QStringLiteral("Only Markdown (.md) files can be read through the journal bridge."));
    }
    const QFileInfo info(absPath);
    if (!info.isFile()) {
        return makeError(QStringLiteral("Target path is not a regular file."));
    }
    if (info.size() > kMaxTextFileBytes) {
        return makeError(QStringLiteral("File exceeds the 8 MiB text safety limit."));
    }

    QFile file(absPath);
    if (!file.open(QIODevice::ReadOnly)) {
        return makeError(QStringLiteral("Could not open file for reading."));
    }
    const QByteArray bytes = file.readAll();
    if (file.error() != QFileDevice::NoError) {
        return makeError(QStringLiteral("Failed to read file contents."));
    }

    auto decoder = QStringDecoder(QStringDecoder::Utf8, QStringDecoder::Flag::Stateless);
    const QString content = decoder.decode(bytes);
    if (decoder.hasError()) {
        return makeError(QStringLiteral("File is not valid UTF-8 text."));
    }

    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("path"), normRel},
        {QStringLiteral("content"), content},
        {QStringLiteral("size"), bytes.size()},
        {QStringLiteral("mtimeMs"), info.lastModified().toMSecsSinceEpoch()},
        {QStringLiteral("hash"), computeSha256Hex(bytes)}
    };
}

QVariantMap NativeFilesystemBridge::writeFileAtomic(const QString &relPath,
                                                    const QString &content,
                                                    const QString &expectedHash,
                                                    bool mustNotExist) {
    QString absPath;
    QString normRel;
    QString error;
    if (!resolveConfinedPath(relPath, &absPath, &normRel, &error, false)) {
        return makeError(error);
    }
    if (!isMarkdownPath(normRel)) {
        return makeError(QStringLiteral("Only Markdown (.md) files can be written through the journal bridge."));
    }

    const QByteArray bytes = content.toUtf8();
    if (bytes.size() > kMaxTextFileBytes) {
        return makeError(QStringLiteral("Content exceeds the 8 MiB text safety limit."));
    }

    const QFileInfo existingInfo(absPath);
    const QDir parentDir = existingInfo.dir();
    if (!parentDir.exists() && !QDir().mkpath(parentDir.absolutePath())) {
        return makeError(QStringLiteral("Could not create parent directory."));
    }

    if (mustNotExist) {
        QFile exclusiveFile(absPath);
        if (!exclusiveFile.open(QIODevice::WriteOnly | QIODevice::NewOnly)) {
            if (QFileInfo::exists(absPath)) {
                return makeError(QStringLiteral("File already exists."), {{QStringLiteral("exists"), true}});
            }
            return makeError(QStringLiteral("Could not create new file."));
        }
        if (exclusiveFile.write(bytes) != bytes.size() || !exclusiveFile.flush()) {
            exclusiveFile.close();
            QFile::remove(absPath);
            return makeError(QStringLiteral("Could not write full file contents."));
        }
        exclusiveFile.close();
        const QFileInfo createdInfo(absPath);
        return {
            {QStringLiteral("ok"), true},
            {QStringLiteral("path"), normRel},
            {QStringLiteral("size"), bytes.size()},
            {QStringLiteral("mtimeMs"), createdInfo.lastModified().toMSecsSinceEpoch()},
            {QStringLiteral("hash"), computeSha256Hex(bytes)}
        };
    }

    if (existingInfo.exists() && existingInfo.isFile()) {
        if (expectedHash.isEmpty()) {
            return makeError(
                QStringLiteral("Refusing to overwrite an existing file without a matching baseline hash."),
                {{QStringLiteral("conflict"), true}}
            );
        }
        QFile existing(absPath);
        if (!existing.open(QIODevice::ReadOnly)) {
            return makeError(QStringLiteral("Could not verify existing file before writing."));
        }
        const QByteArray currentBytes = existing.readAll();
        const QString currentHash = computeSha256Hex(currentBytes);
        if (currentHash != expectedHash) {
            return makeError(
                QStringLiteral("This file changed outside NeuroNet since it was opened."),
                {
                    {QStringLiteral("conflict"), true},
                    {QStringLiteral("currentHash"), currentHash},
                    {QStringLiteral("currentSize"), currentBytes.size()},
                    {QStringLiteral("currentMtimeMs"), existingInfo.lastModified().toMSecsSinceEpoch()}
                }
            );
        }
    }

    QSaveFile saveFile(absPath);
    if (!saveFile.open(QIODevice::WriteOnly)) {
        return makeError(QStringLiteral("Could not open file for atomic write."));
    }
    if (saveFile.write(bytes) != bytes.size()) {
        saveFile.cancelWriting();
        return makeError(QStringLiteral("Could not write full file contents."));
    }

    // Re-check hash immediately before atomic rename to narrow the conflict window.
    if (!expectedHash.isEmpty() && QFileInfo::exists(absPath)) {
        QFile recheck(absPath);
        if (recheck.open(QIODevice::ReadOnly)) {
            const QString latestHash = computeSha256Hex(recheck.readAll());
            if (latestHash != expectedHash) {
                saveFile.cancelWriting();
                return makeError(
                    QStringLiteral("This file changed outside NeuroNet while saving."),
                    {
                        {QStringLiteral("conflict"), true},
                        {QStringLiteral("currentHash"), latestHash}
                    }
                );
            }
        }
    }

    if (!saveFile.commit()) {
        return makeError(QStringLiteral("Atomic save failed; original file was preserved."));
    }

    const QFileInfo updatedInfo(absPath);
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("path"), normRel},
        {QStringLiteral("size"), bytes.size()},
        {QStringLiteral("mtimeMs"), updatedInfo.lastModified().toMSecsSinceEpoch()},
        {QStringLiteral("hash"), computeSha256Hex(bytes)}
    };
}

QVariantMap NativeFilesystemBridge::createFolder(const QString &relPath) {
    QString absPath;
    QString normRel;
    QString error;
    if (!resolveConfinedPath(relPath, &absPath, &normRel, &error, false)) {
        return makeError(error);
    }

    const QFileInfo info(absPath);
    if (info.exists() && !info.isDir()) {
        return makeError(QStringLiteral("A file already exists at that path."));
    }
    if (!info.exists() && !QDir().mkpath(absPath)) {
        return makeError(QStringLiteral("Could not create folder."));
    }
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("path"), normRel}
    };
}

QVariantMap NativeFilesystemBridge::renameEntry(const QString &oldRelPath,
                                                const QString &newRelPath) {
    QString oldAbs;
    QString oldNorm;
    QString error;
    if (!resolveConfinedPath(oldRelPath, &oldAbs, &oldNorm, &error, true)) {
        return makeError(error);
    }

    QString newAbs;
    QString newNorm;
    if (!resolveConfinedPath(newRelPath, &newAbs, &newNorm, &error, false)) {
        return makeError(error);
    }

    if (oldAbs == newAbs) {
        return {
            {QStringLiteral("ok"), true},
            {QStringLiteral("oldPath"), oldNorm},
            {QStringLiteral("newPath"), newNorm}
        };
    }

    if (QFileInfo::exists(newAbs)) {
        return makeError(QStringLiteral("A file or folder already exists at the destination."));
    }

    if (QFileInfo(oldAbs).isFile() && (!isMarkdownPath(oldNorm) || !isMarkdownPath(newNorm))) {
        return makeError(QStringLiteral("Only Markdown (.md) files can be renamed through the journal bridge."));
    }

    const QDir newParent = QFileInfo(newAbs).dir();
    const bool createdParent = !newParent.exists();
    if (createdParent && !QDir().mkpath(newParent.absolutePath())) {
        return makeError(QStringLiteral("Could not create destination parent folder."));
    }

    if (!QFile::rename(oldAbs, newAbs)) {
        if (createdParent) {
            QDir().rmdir(newParent.absolutePath());
        }
        return makeError(QStringLiteral("Could not rename the selected entry."));
    }
    return {
        {QStringLiteral("ok"), true},
        {QStringLiteral("oldPath"), oldNorm},
        {QStringLiteral("newPath"), newNorm}
    };
}

QVariantMap NativeFilesystemBridge::createQuickCapture(const QString &title,
                                                       const QString &body,
                                                       const QString &isoDate) {
    QDate date = QDate::fromString(isoDate, Qt::ISODate);
    if (!date.isValid()) {
        date = QDate::currentDate();
    }
    const QString dateDir = QStringLiteral("inbox/%1/%2/%3")
        .arg(date.year(), 4, 10, QLatin1Char('0'))
        .arg(date.month(), 2, 10, QLatin1Char('0'))
        .arg(date.day(), 2, 10, QLatin1Char('0'));
    const QString stamp = QDateTime::currentDateTime().toString(QStringLiteral("HHmmss"));
    const QString slug = slugifyTitle(title);

    QString markdown;
    if (!title.trimmed().isEmpty()) {
        markdown = QStringLiteral("# %1\n\n%2").arg(title.trimmed(), body);
    } else {
        markdown = body;
    }

    // Use exclusive creation (mustNotExist = true) so simultaneous captures
    // cannot race and overwrite each other.
    QString relPath = QStringLiteral("%1/%2-%3-%4.md")
        .arg(dateDir, date.toString(Qt::ISODate), stamp, slug);
    for (int i = 0; i <= 99; ++i) {
        const QVariantMap res = writeFileAtomic(relPath, markdown, QString(), true);
        if (res.value(QStringLiteral("ok")).toBool()) {
            return res;
        }
        if (!res.value(QStringLiteral("exists")).toBool()) {
            return res;
        }
        relPath = QStringLiteral("%1/%2-%3-%4-%5.md")
            .arg(dateDir, date.toString(Qt::ISODate), stamp, slug)
            .arg(i + 1);
    }
    return makeError(QStringLiteral("Could not find a unique filename for quick capture."));
}
