// Lịch tự cập nhật paper. App.tsx gắn nó một lần, nên lịch chạy ở mọi trang chứ không chỉ khi đang mở News.
// Mỗi phút xem một lần: tới giờ thì lấy paper mới, chưa tới giờ mà còn paper chưa có tóm tắt tiếng Việt thì tóm tắt tiếp một lượt.
// Không hẹn giờ dài, vì máy ngủ rồi thức dậy thì hẹn giờ dài bị lệch.

import { useEffect, useRef } from "react";
import { isTauri } from "../../core/backend";
import { useStore } from "../../core/store";
import { digestMore, getFeed, isDue, loadFeed, refreshFeed, type FeedContext } from "./feed";
import { paperPrefs } from "./papers";
import "./en";

const START_DELAY = 8000; // để app mở xong và bản đồ chạy đoạn mở đầu đã, rồi mới gọi mạng
const CHECK_EVERY = 60 * 1000;

export default function PaperClock() {
  const { settings, hasKey, brain } = useStore();
  // Một object sống suốt đời app, mỗi lần vẽ chỉ thay ruột. Lần cập nhật đang chạy dở nhờ vậy thấy cài đặt mới nhất:
  // người dùng bỏ chọn tự tóm tắt trong lúc app đang lấy paper thì lượt tóm tắt sau đó không chạy.
  const ctx = useRef<FeedContext>({ settings, hasKey, brain });
  Object.assign(ctx.current, { settings, hasKey, brain });
  const auto = paperPrefs(settings).auto;

  // Lịch tắt thì vẫn đọc các paper đã lưu, để trang News có ngay khi mở.
  useEffect(() => {
    void loadFeed();
  }, []);

  // Lấy paper và gọi AI đều nằm trong lõi Rust, nên bản trình duyệt không có lịch.
  // Tắt tự cập nhật thì đồng hồ vẫn chạy để tóm tắt nốt paper đã lấy. digestMore tự xét người dùng có tắt tự tóm tắt không.
  useEffect(() => {
    if (!isTauri()) return;
    const check = () => void loadFeed().then(() => {
      if (auto && isDue(getFeed(), Date.now())) void refreshFeed(ctx.current);
      else void digestMore(ctx.current);
    });
    const first = setTimeout(check, START_DELAY);
    const timer = setInterval(check, CHECK_EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [auto]);

  return null;
}
