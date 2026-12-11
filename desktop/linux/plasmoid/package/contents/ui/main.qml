import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.plasmoid
import org.kde.plasma.plasma5support as Plasma5Support

PlasmoidItem {
    id: root
    width: 440
    height: 330
    switchWidth: 120
    switchHeight: 44
    activationTogglesExpanded: true
    hideOnWindowDeactivate: !pinned

    property bool pinned: false
    property bool saving: false
    property string statusText: "Saved locally to ~/NeuroNet/inbox/"
    property color statusColor: Kirigami.Theme.disabledTextColor

    Plasmoid.title: "NeuroNet Quick Capture"
    Plasmoid.icon: "document-edit"
    toolTipMainText: "NeuroNet Quick Capture"
    toolTipSubText: "Meta+Shift+N to capture a thought"
    Plasmoid.globalShortcut: Plasmoid.configuration.globalShortcut

    compactRepresentation: Item {
        implicitWidth: Kirigami.Units.iconSizes.medium
        implicitHeight: Kirigami.Units.iconSizes.medium
        Kirigami.Icon {
            anchors.fill: parent
            source: "document-edit"
            active: mouse.containsMouse
        }
        MouseArea {
            id: mouse
            anchors.fill: parent
            hoverEnabled: true
            onClicked: Plasmoid.expanded = !Plasmoid.expanded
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

            RowLayout {
                Layout.fillWidth: true
                Kirigami.Icon {
                    source: "document-edit"
                    Layout.preferredWidth: 26
                    Layout.preferredHeight: 26
                }
                ColumnLayout {
                    Layout.fillWidth: true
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
                    text: root.pinned ? "Unpin" : "Pin"
                    icon.name: root.pinned ? "pin-down" : "pin"
                    onClicked: root.pinned = !root.pinned
                }
                QQC2.ToolButton {
                    icon.name: "window-close"
                    onClicked: Plasmoid.expanded = false
                }
            }

            QQC2.TextArea {
                id: captureField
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
                captureField.text = ""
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
        onTriggered: {
            root.pinned = false
            Plasmoid.expanded = false
        }
    }

    Connections {
        target: Plasmoid
        function onExpandedChanged() {
            if (Plasmoid.expanded)
                Qt.callLater(() => captureField.forceActiveFocus())
        }
    }

    function shellQuote(value) {
        return "'" + String(value).replace(/'/g, "'\\''") + "'"
    }

    function saveCapture() {
        if (root.saving) return
        const text = captureField.text
        if (!text || !text.trim()) {
            root.statusText = "Write something first."
            captureField.forceActiveFocus()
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
