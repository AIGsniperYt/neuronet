import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Dialogs as QQD
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid

Item {
    id: page
    anchors.fill: parent

    // This page writes directly to the widget's KConfig-backed property.
    // That avoids depending on the dialog's deferred cfg_ / Apply copy step.
    property string currentPath: String(Plasmoid.configuration.dataRoot || "")

    function localPathFromUrl(value) {
        const url = String(value)
        if (url.startsWith("file://")) {
            return decodeURIComponent(url.replace(/^file:\/\/+/,"/"))
        }
        return url
    }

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
                onEditingFinished: {
                    page.currentPath = text.trim()
                    Plasmoid.configuration.dataRoot = page.currentPath
                }
            }

            QQC2.Button {
                    Layout.minimumWidth: 112
                Layout.alignment: Qt.AlignVCenter
                text: i18n("Browse…")
                icon.name: "folder-open"
                onClicked: folderDialog.open()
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

    QQD.FolderDialog {
        id: folderDialog
        title: i18n("Choose your Markdown repository")
        onAccepted: {
            const chosenPath = page.localPathFromUrl(selectedFolder)
            page.currentPath = chosenPath
            repositoryPath.text = chosenPath
            Plasmoid.configuration.dataRoot = chosenPath
        }
    }
}
