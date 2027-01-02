cmake_minimum_required(VERSION 3.21)
project(neuronet_native_poc_qt LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets WebEngineWidgets)

add_executable(neuronet-native-poc-qt main.cpp)
target_link_libraries(neuronet-native-poc-qt PRIVATE
    Qt6::Widgets
    Qt6::WebEngineWidgets
)
