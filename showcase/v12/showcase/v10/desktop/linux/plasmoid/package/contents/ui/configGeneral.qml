import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Dialogs as QQD
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

KCM.SimpleKCM {
    id: page

    property string currentPath: String(Plasmoid.configuration.dataRoot || "")

    function localPathFromUrl(value) {
        const url = String(value)
        if (url.startsWith("file://")) {
            return decodeURIComponent(url.replace(/^file:\/\/+/,"/"))
        }
        return url
    }

    function refreshFromConfiguration() {
        const savedPath = String(Plasmoid.configuration.dataRoot || "")
        page.currentPath = savedPath
        repositoryPath.text = savedPath
    }

    function setRepositoryPath(value) {
        const chosenPath = String(value).trim()
        page.currentPath = chosenPath
        repositoryPath.text = chosenPath
        Plasmoid.configuration.dataRoot = chosenPath
    }

    // The Plasma configuration host can instantiate the page before its
    // applet configuration map has completed the first binding pass.
    Component.onCompleted: Qt.callLater(page.refreshFromConfiguration)

    // Plasma 6 requires configuration pages to use a KCM root component.
    // SimpleKCM supplies the correct ScrollablePage sizing, content width and
    // margins, preventing the first-open layout collapse seen with a plain Item.
    Kirigami.FormLayout {
        id: form

        Kirigami.Heading {
            text: i18n("Markdown repository")
            level: 2
            Layout.fillWidth: true
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            text: i18n("Choose the local folder where NeuroNet should keep captures, tasks, journal material and other Markdown records. Select the root of your cloned repository, not its .git folder.")
        }

        RowLayout {
            Kirigami.FormData.label: i18n("Repository folder:")

            QQC2.TextField {
                id: repositoryPath
                Layout.fillWidth: true
                Layout.minimumWidth: 180
                text: page.currentPath
                placeholderText: i18n("Default: ~/NeuroNet")
                selectByMouse: true
                onTextEdited: page.currentPath = text
                onEditingFinished: page.setRepositoryPath(text)
            }

            QQC2.Button {
                Layout.minimumWidth: 112
                text: i18n("Browse…")
                icon.name: "folder-open"
                onClicked: folderDialogLoader.active = true
            }
        }

        QQC2.Label {
            Kirigami.FormData.label: i18n("Capture location:")
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            text: page.currentPath.length > 0
                ? i18n("%1/inbox/YYYY/MM/DD", page.currentPath)
                : i18n("~/NeuroNet/inbox/YYYY/MM/DD (default)")
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            color: Kirigami.Theme.disabledTextColor
            text: i18n("NeuroNet creates its own inbox folder inside this repository. Existing journal entries, tasklist.md and todo.md files are not moved or overwritten.")
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            color: Kirigami.Theme.disabledTextColor
            text: i18n("Changing this setting only changes where future captures are saved. It does not move previous captures.")
        }

        Loader {
            id: folderDialogLoader
            active: false

            sourceComponent: Component {
                QQD.FolderDialog {
                    title: i18n("Choose your Markdown repository")

                    onAccepted: {
                        page.setRepositoryPath(page.localPathFromUrl(selectedFolder))
                        folderDialogLoader.active = false
                    }

                    onRejected: folderDialogLoader.active = false

                    Component.onCompleted: open()
                }
            }
        }
    }
}
