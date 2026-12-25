// Ẩn cửa sổ dòng lệnh đen trên Windows khi chạy bản phát hành.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    kenyawashed_lib::run()
}
