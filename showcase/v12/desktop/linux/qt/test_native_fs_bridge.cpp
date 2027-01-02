#include "nativeFilesystemBridge.h"

#include <QApplication>
#include <QDir>
#include <QFile>
#include <QTemporaryDir>

#include <cstdio>
#include <cstdlib>

namespace {
int g_passed = 0;
int g_failed = 0;

void check(const char *name, bool cond) {
    if (cond) {
        ++g_passed;
        std::printf("ok   %s\n", name);
    } else {
        ++g_failed;
        std::printf("FAIL %s\n", name);
    }
}
} // namespace

int main(int argc, char *argv[]) {
    QApplication app(argc, argv);

    QTemporaryDir homeDir;
    QTemporaryDir outsideDir;
    check("temp dirs valid", homeDir.isValid() && outsideDir.isValid());

    const QString outsideFile = QDir(outsideDir.path()).filePath(QStringLiteral("secret.md"));
    {
        QFile f(outsideFile);
        check("outside fixture created", f.open(QIODevice::WriteOnly));
        f.write("secret");
        f.close();
    }

    const QString linkPath = QDir(homeDir.path()).filePath(QStringLiteral("escape.md"));
    QFile::link(outsideFile, linkPath);

    NativeFilesystemBridge bridge;
    bridge.setHomeFolderForTesting(homeDir.path());

    // 1. Confinement & hidden/.git rejection
    check("rejects traversal", !bridge.readFile(QStringLiteral("../secret.md")).value(QStringLiteral("ok")).toBool());
    check("rejects .git path", !bridge.writeFileAtomic(QStringLiteral(".git/HEAD"), QStringLiteral("x"), QString(), true).value(QStringLiteral("ok")).toBool());
    check("rejects dotfile", !bridge.readFile(QStringLiteral(".journal-clerk-rules.md")).value(QStringLiteral("ok")).toBool());
    check("rejects symlink escape", !bridge.readFile(QStringLiteral("escape.md")).value(QStringLiteral("ok")).toBool());

    // 2. .md-only restriction
    check("rejects non-md write", !bridge.writeFileAtomic(QStringLiteral("notes/file.txt"), QStringLiteral("hi"), QString(), true).value(QStringLiteral("ok")).toBool());
    check("rejects non-md read", !bridge.readFile(QStringLiteral("notes/file.txt")).value(QStringLiteral("ok")).toBool());

    // 3. Exclusive create & empty-hash overwrite rejection
    const QString entryPath = QStringLiteral("entries/2027/01/2027-01-01.md");
    const QVariantMap created = bridge.writeFileAtomic(entryPath, QStringLiteral("first"), QString(), true);
    if (!created.value(QStringLiteral("ok")).toBool()) {
        std::printf("  DEBUG created error: %s\n", qPrintable(created.value(QStringLiteral("error")).toString()));
    }
    check("creates new md file exclusively", created.value(QStringLiteral("ok")).toBool());

    const QVariantMap dup = bridge.writeFileAtomic(entryPath, QStringLiteral("second"), QString(), true);
    check("mustNotExist refuses overwrite", !dup.value(QStringLiteral("ok")).toBool() && dup.value(QStringLiteral("exists")).toBool());

    const QVariantMap emptyHash = bridge.writeFileAtomic(entryPath, QStringLiteral("clobber"), QString(), false);
    check("empty hash refuses overwrite", !emptyHash.value(QStringLiteral("ok")).toBool() && emptyHash.value(QStringLiteral("conflict")).toBool());

    const QVariantMap badHash = bridge.writeFileAtomic(entryPath, QStringLiteral("clobber"), QStringLiteral("0000"), false);
    check("mismatched hash reports conflict", !badHash.value(QStringLiteral("ok")).toBool() && badHash.value(QStringLiteral("conflict")).toBool());

    const QString h1 = created.value(QStringLiteral("hash")).toString();
    const QVariantMap updated = bridge.writeFileAtomic(entryPath, QStringLiteral("updated"), h1, false);
    check("matching hash updates atomically", updated.value(QStringLiteral("ok")).toBool());

    const QVariantMap verify = bridge.readFile(entryPath);
    check("read returns exact updated content", verify.value(QStringLiteral("content")).toString() == QStringLiteral("updated"));

    // 4. Rename collisions & non-md rejection
    const QString secondPath = QStringLiteral("entries/2027/01/2027-01-02.md");
    bridge.writeFileAtomic(secondPath, QStringLiteral("day2"), QString(), true);
    check("rename refuses overwrite", !bridge.renameEntry(entryPath, secondPath).value(QStringLiteral("ok")).toBool());
    check("rename rejects non-md target", !bridge.renameEntry(entryPath, QStringLiteral("entries/2027/01/bad.txt")).value(QStringLiteral("ok")).toBool());

    // 5. Folder creation & listing (non-.md names must work)
    const QVariantMap mkFolder = bridge.createFolder(QStringLiteral("vms/cardiology"));
    check("createFolder allows normal folder name", mkFolder.value(QStringLiteral("ok")).toBool());
    check("createFolder rejects .git folder", !bridge.createFolder(QStringLiteral(".git/hooks")).value(QStringLiteral("ok")).toBool());
    const QVariantMap foldersRes = bridge.listFolders();
    const QStringList listedFolders = foldersRes.value(QStringLiteral("folders")).toStringList();
    check("listFolders includes created folder", foldersRes.value(QStringLiteral("ok")).toBool() && listedFolders.contains(QStringLiteral("vms/cardiology")));

    // 6. Quick capture uniqueness
    const QVariantMap c1 = bridge.createQuickCapture(QStringLiteral("Idea"), QStringLiteral("Body 1"), QStringLiteral("2027-01-01"));
    const QVariantMap c2 = bridge.createQuickCapture(QStringLiteral("Idea"), QStringLiteral("Body 2"), QStringLiteral("2027-01-01"));
    check("quick captures both succeed", c1.value(QStringLiteral("ok")).toBool() && c2.value(QStringLiteral("ok")).toBool());
    check("quick captures never collide", c1.value(QStringLiteral("path")).toString() != c2.value(QStringLiteral("path")).toString());

    std::printf("\n%d passed, %d failed\n", g_passed, g_failed);
    return g_failed ? 1 : 0;
}
