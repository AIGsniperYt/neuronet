cmake_minimum_required(VERSION 3.21)
project(neuronet_desktop_qt VERSION 0.1.0 LANGUAGES CXX)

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

configure_file(config.h.in "${CMAKE_CURRENT_BINARY_DIR}/config.h" @ONLY)

add_executable(neuronet-desktop
    main.cpp
    nativeAuthBridge.cpp
    nativeAuthBridge.h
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