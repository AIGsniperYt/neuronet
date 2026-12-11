import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Dialogs as QQD
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid

Item {
    id: page
    anchors.fill: parent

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

    // The config dialog can construct its page before the applet's config
    // property map has finished its first binding pass. Refresh once the event
    // loop is running so the initial Storage tab is immediately usable.
    Component.onCompleted: Qt.callLater(page.refreshFromConfiguration)

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: Kirigami.Units.largeSpacing * 2
        spacing: Kirigami.Units.largeSpacing

        QQC2.Label {
            Layout.fillWidth: true
            text: i18n("Markdown repository")
            font.bold: true
            font.pixelSize: Kirigami.Theme.defaultFont.pixelSize * 1.15
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            color: Kirigami.Theme.disabledTextColor
            text: i18n("Choose the local folder where NeuroNet should keep captures, tasks, journal material and other Markdown records. Select the root of your cloned repository, not its .git folder.")
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: Kirigami.Units.smallSpacing

            QQC2.TextField {
                id: repositoryPath
                Layout.fillWidth: true
                Layout.minimumWidth: 0
                text: page.currentPath
                placeholderText: i18n("Default: ~/NeuroNet")
                selectByMouse: true
                onTextEdited: page.currentPath = text
                onEditingFinished: page.setRepositoryPath(text)
            }

            QQC2.Button {
                Layout.minimumWidth: 112
                Layout.alignment: Qt.AlignVCenter
                text: i18n("Browse…")
                icon.name: "folder-open"
                onClicked: folderDialogLoader.active = true
            }
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            color: Kirigami.Theme.disabledTextColor
            text: page.currentPath.length > 0
                ? i18n("Captures will be saved in: %1/inbox/YYYY/MM/DD", page.currentPath)
                : i18n("No custom folder selected. Captures will be saved in ~/NeuroNet/inbox/YYYY/MM/DD.")
        }

        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            color: Kirigami.Theme.disabledTextColor
            text: i18n("The folder is used as a local storage location. NeuroNet creates its own inbox folder inside it and does not move or overwrite your existing journal, tasklist or todo files.")
        }

        Item {
            Layout.fillHeight: true
        }
    }

    // Load the native dialog only on demand. KDE's widget documentation uses
    // this Loader pattern for file pickers; Component.onCompleted opens it
    // after its transient parent and native dialog platform integration exist.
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
