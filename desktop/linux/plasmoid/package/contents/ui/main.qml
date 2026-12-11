import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid
import org.kde.plasma.plasma5support as Plasma5Support

PlasmoidItem {
    id: root
    // Keep switchWidth/switchHeight unset: Plasma uses the preferred compact
    // representation for the panel icon, then opens fullRepresentation on activation.
    activationTogglesExpanded: true
    Plasmoid.preferredRepresentation: Plasmoid.compactRepresentation
    hideOnWindowDeactivate: !pinned

    property bool pinned: false
    property bool saving: false
    property string captureText: ""
    property string statusText: "Saved locally to ~/NeuroNet/inbox/"
    property color statusColor: Kirigami.Theme.disabledTextColor

    Plasmoid.title: "NeuroNet Quick Capture"
    Plasmoid.icon: "document-edit"
    toolTipMainText: "NeuroNet Quick Capture"
    toolTipSubText: "Click to capture. Configure a shortcut in widget settings."

    // Match the panel slot to the actual icon's hit area. Plasma bug 518024
    // documented that unconstrained compact-item size hints can leave the
    // visible icon outside the effective clickable area.
    compactRepresentation: Item {
        id: compactRoot
        implicitWidth: Kirigami.Units.iconSizes.medium
        implicitHeight: Kirigami.Units.iconSizes.medium

        Layout.fillWidth: false
        Layout.fillHeight: false
        Layout.minimumWidth: implicitWidth
        Layout.preferredWidth: implicitWidth
        Layout.maximumWidth: implicitWidth
        Layout.minimumHeight: implicitHeight
        Layout.preferredHeight: implicitHeight
        Layout.maximumHeight: implicitHeight

        Kirigami.Icon {
            id: compactIcon
            anchors.fill: parent
            source: "document-edit"
        }

        TapHandler {
            acceptedButtons: Qt.LeftButton
            onTapped: root.expanded = !root.expanded
        }
    }

    fullRepresentation: Item {
        Layout.minimumWidth: 420
        Layout.preferredWidth: 440
        Layout.minimumHeight: 300
        Layout.preferredHeight: 330

        Rectangle {
            anchors.fill: parent
            radius: 14
            color: Kirigami.Theme.backgroundColor
            border.color: Kirigami.Theme.alternateBackgroundColor
            border.width: 1
        }

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: 18
            spacing: 10

            Item {
                id: header
                Layout.fillWidth: true
                Layout.preferredHeight: 42

                Kirigami.Icon {
                    id: headerIcon
                    anchors.left: parent.left
                    anchors.verticalCenter: parent.verticalCenter
                    width: 26
                    height: 26
                    source: "document-edit"
                }

                ColumnLayout {
                    anchors.left: headerIcon.right
                    anchors.leftMargin: 9
                    anchors.right: pinButton.left
                    anchors.rightMargin: 4
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: 1

                    QQC2.Label {
                        text: "Quick capture"
                        font.bold: true
                        color: Kirigami.Theme.textColor
                    }
                    QQC2.Label {
                        text: "Get it out of your head. Organise it later."
                        color: Kirigami.Theme.disabledTextColor
                        font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                    }
                }

                QQC2.ToolButton {
                    id: closeButton
                    anchors.right: parent.right
                    anchors.top: parent.top
                    width: 36
                    height: 36
                    icon.name: "window-close"
                    display: QQC2.AbstractButton.IconOnly
                    onClicked: root.closePopup()
                }

                QQC2.ToolButton {
                    id: pinButton
                    anchors.right: closeButton.left
                    anchors.top: parent.top
                    width: 76
                    height: 36
                    text: root.pinned ? "Unpin" : "Pin"
                    icon.name: root.pinned ? "pin-down" : "pin"
                    onClicked: root.pinned = !root.pinned
                }
            }

            QQC2.TextArea {
                id: captureField
                text: root.captureText
                onTextChanged: root.captureText = text
                Layout.fillWidth: true
                Layout.fillHeight: true
                placeholderText: "An idea, reminder, task, question..."
                color: Kirigami.Theme.textColor
                wrapMode: QQC2.TextArea.Wrap
                selectByMouse: true
                enabled: !root.saving
                padding: 12
                background: Rectangle {
                    radius: 9
                    color: Kirigami.Theme.alternateBackgroundColor
                    border.width: captureField.activeFocus ? 2 : 1
                    border.color: captureField.activeFocus
                        ? Kirigami.Theme.highlightColor
                        : Kirigami.Theme.alternateBackgroundColor
                }
                Keys.priority: Keys.BeforeItem
                Keys.onPressed: function(event) {
                    const enter = event.key === Qt.Key_Return || event.key === Qt.Key_Enter
                    const shift = (event.modifiers & Qt.ShiftModifier) !== 0
                    if (enter && !shift) {
                        event.accepted = true
                        root.saveCapture()
                    }
                }
            }

            RowLayout {
                Layout.fillWidth: true
                QQC2.Label {
                    Layout.fillWidth: true
                    text: root.statusText
                    color: root.statusColor
                    elide: Text.ElideMiddle
                    font.pixelSize: Kirigami.Theme.smallFont.pixelSize
                }
                QQC2.Button {
                    text: root.saving ? "Saving…" : "Save capture"
                    icon.name: "document-save"
                    enabled: !root.saving && captureField.text.trim().length > 0
                    highlighted: true
                    onClicked: root.saveCapture()
                }
            }
            QQC2.Label {
                text: "Enter to save · Shift+Enter for a new line"
                color: Kirigami.Theme.disabledTextColor
                font.pixelSize: Kirigami.Theme.smallFont.pixelSize
            }
        }
    }

    Plasma5Support.DataSource {
        id: executableSource
        engine: "executable"
        connectedSources: []
        onNewData: (sourceName, data) => {
            const code = Number(data["exit code"])
            const output = String(data["stdout"] || "")
            const errorOutput = String(data["stderr"] || "")
            disconnectSource(sourceName)
            root.saving = false
            let result = null
            try { result = JSON.parse(output.trim()) } catch (error) {}
            if (code === 0 && result && result.ok) {
                root.statusText = "Saved · " + result.display_path
                root.statusColor = Kirigami.Theme.positiveTextColor
                root.captureText = ""
                closeTimer.start()
            } else {
                root.statusText = result && result.error
                    ? result.error
                    : (errorOutput.trim() || "Could not save capture.")
                root.statusColor = Kirigami.Theme.negativeTextColor
            }
        }
    }

    Timer {
        id: closeTimer
        interval: 650
        onTriggered: root.closePopup()
    }

    function closePopup() {
        root.pinned = false
        Plasmoid.expanded = false
    }

    function shellQuote(value) {
        return "'" + String(value).replace(/'/g, "'\\''") + "'"
    }

    function saveCapture() {
        if (root.saving) return
        const text = root.captureText
        if (!text || !text.trim()) {
            root.statusText = "Write something first."
            return
        }
        if (text.length > 40000) {
            root.statusText = "Capture exceeds the 40,000-character limit."
            root.statusColor = Kirigami.Theme.negativeTextColor
            return
        }
        const url = String(Qt.resolvedUrl("../code/save_capture.py"))
        const helper = decodeURIComponent(url.replace(/^file:\/\//, ""))
        const payload = Qt.btoa(unescape(encodeURIComponent(text)))
        const command = "python3 " + shellQuote(helper) + " --content-base64 " + payload
        root.saving = true
        root.statusText = "Saving to ~/NeuroNet/inbox/…"
        executableSource.connectSource(command)
    }
}
