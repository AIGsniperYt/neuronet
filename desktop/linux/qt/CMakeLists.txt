cmake_minimum_required(VERSION 3.21)
project(neuronet_desktop_qt VERSION 0.1.3 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

include(GNUInstallDirs)

find_package(Qt6 6.4 REQUIRED COMPONENTS Widgets Network WebChannel WebEngineCore WebEngineWidgets)

get_filename_component(
    NEURONET_REPO_ROOT
    "${CMAKE_CURRENT_SOURCE_DIR}/../../.."
    ABSOLUTE
)
set(NEURONET_REPO_ROOT "${NEURONET_REPO_ROOT}" CACHE PATH
    "NeuroNet repository root containing index.html, src/ and tools/")

file(TO_CMAKE_PATH
    "${CMAKE_CURRENT_SOURCE_DIR}/packaging/neuronet.png"
    NEURONET_SOURCE_ICON_PATH
)
configure_file(config.h.in "${CMAKE_CURRENT_BINARY_DIR}/config.h" @ONLY)

add_executable(neuronet-desktop
    main.cpp
    nativeAuthBridge.cpp
    nativeAuthBridge.h
    nativeFilesystemBridge.cpp
    nativeFilesystemBridge.h
)

target_include_directories(neuronet-desktop PRIVATE
    "${CMAKE_CURRENT_BINARY_DIR}"
)

target_link_libraries(neuronet-desktop PRIVATE
    Qt6::Widgets
    Qt6::Network
    Qt6::WebChannel
    Qt6::WebEngineCore
    Qt6::WebEngineWidgets
)

install(TARGETS neuronet-desktop
    RUNTIME DESTINATION "${CMAKE_INSTALL_BINDIR}"
)

install(FILES "${NEURONET_REPO_ROOT}/index.html"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/neuronet/frontend"
)

install(DIRECTORY
    "${NEURONET_REPO_ROOT}/src"
    "${NEURONET_REPO_ROOT}/tools"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/neuronet/frontend"
)

# A system package installs the native host and the frontend snapshot used
# to build it. Frontend-only releases can reuse the native build.
install(FILES packaging/neuronet.desktop
    DESTINATION "${CMAKE_INSTALL_DATADIR}/applications"
)
install(FILES packaging/neuronet.png
    DESTINATION "${CMAKE_INSTALL_DATADIR}/icons/hicolor/512x512/apps"
)

include(CTest)
if(BUILD_TESTING)
    add_executable(test_native_fs_bridge
        test_native_fs_bridge.cpp
        nativeFilesystemBridge.cpp
        nativeFilesystemBridge.h
    )
    target_link_libraries(test_native_fs_bridge PRIVATE
        Qt6::Widgets
        Qt6::Core
    )
    add_test(NAME test_native_fs_bridge COMMAND test_native_fs_bridge)
    set_tests_properties(test_native_fs_bridge PROPERTIES ENVIRONMENT "QT_QPA_PLATFORM=offscreen")
endif()

# Kubuntu / Ubuntu DEB package. Runtime library dependencies are discovered
# from the executable; WebEngine's helper process is an explicit dependency
# because Qt launches it separately from the main executable.
set(CPACK_GENERATOR "DEB")
set(CPACK_PACKAGE_NAME "neuronet-desktop")
set(CPACK_PACKAGE_VENDOR "AIGsniperYt")
set(CPACK_PACKAGE_CONTACT "AIGsniperYt")
set(CPACK_PACKAGE_DESCRIPTION_SUMMARY "NeuroNet native desktop application")
set(CPACK_PACKAGE_VERSION "${PROJECT_VERSION}")
set(CPACK_PACKAGE_DESCRIPTION
    "Native Qt desktop host for NeuroNet, including the web frontend.")
set(CPACK_PACKAGING_INSTALL_PREFIX "/usr")
set(CPACK_DEBIAN_PACKAGE_MAINTAINER "AIGsniperYt")
set(CPACK_DEBIAN_PACKAGE_SECTION "education")
set(CPACK_DEBIAN_PACKAGE_PRIORITY "optional")
set(CPACK_DEBIAN_PACKAGE_SHLIBDEPS ON)
set(CPACK_DEBIAN_PACKAGE_DEPENDS "libqt6webenginecore6-bin")
set(CPACK_DEBIAN_PACKAGE_CONTROL_STRICT_PERMISSION TRUE)
set(CPACK_DEBIAN_FILE_NAME DEB-DEFAULT)
include(CPack)
