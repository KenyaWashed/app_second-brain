// Gọi AI. Key và token nằm ở lõi Rust, giao diện chỉ gửi câu hỏi.
//   service.rs    - chọn đường đi cho câu hỏi, gọi Claude bằng key và các model kiểu OpenAI
//   connect.rs    - bốn cách nối bằng tài khoản: nối, ngắt, xem tình trạng, lấy danh sách model
//   chatgpt.rs    - đăng nhập và hỏi bằng gói ChatGPT
//   openrouter.rs - đăng nhập OpenRouter
//   cli.rs        - hỏi qua Claude Code hoặc Antigravity CLI đã cài trên máy
//   effort.rs     - mức suy nghĩ người dùng chọn cho từng AI
//   oauth.rs      - phần chung của đăng nhập qua trình duyệt

mod chatgpt;
mod cli;
pub mod commands;
mod connect;
mod effort;
#[cfg(test)]
mod fake_server;
mod oauth;
mod openrouter;
mod service;
