import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Dialogs as QQD
import QtQuick.Layouts
import org.kde.kirigami as Kirigami

Kirigami.FormLayout {
    id: page

    // Plasma's configuration dialog maps cfg_* properties to KConfig values.
    property alias cfg_dataRoot: repositoryPath.text

    RowLayout {
        Kirigami.FormData.label: i18n("Repository folder:")

        QQC2.TextField {
            id: repositoryPath
            Layout.fillWidth: true
            placeholderText: i18n("Default: ~/NeuroNet")
            selectByMouse: true
        }

        QQC2.Button {
            text: i18n("Browse…")
            icon.name: "folder-open"
            onClicked: folderDialog.open()
        }
    }

    QQC2.Label {
        Layout.fillWidth: true
        wrapMode: Text.WordWrap
        color: Kirigami.Theme.disabledTextColor
        text: i18n("Choose the root folder of a local Markdown repository. For example, select your journal repository clone. NeuroNet will create and write captures into its inbox/YYYY/MM/DD folder. Existing files will not be moved or changed.")
    }

    QQC2.Label {
        Layout.fillWidth: true
        wrapMode: Text.WordWrap
        color: Kirigami.Theme.disabledTextColor
        text: i18n("Changing this setting only changes where future captures are saved. It does not move previous captures.")
    }

    QQD.FolderDialog {
        id: folderDialog
        title: i18n("Choose your Markdown repository")
        onAccepted: {
            const url = String(selectedFolder)
            repositoryPath.text = decodeURIComponent(url.replace(/^file:\/\//, ""))
        }
    }
}
