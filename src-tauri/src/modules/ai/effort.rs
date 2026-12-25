// Mức suy nghĩ người dùng chọn cho từng AI ở trang AI. Nghĩ kỹ hơn thì chậm hơn và tốn token hơn.
// Chỉ có ba mức, vì đó là các mức mọi hãng đều có. Chưa chọn thì là Medium.

use std::sync::Mutex;

#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub enum Effort {
    Low,
    #[default]
    Medium,
    High,
}

impl Effort {
    pub fn read(saved: Option<&String>) -> Self {
        match saved.map(String::as_str) {
            Some("low") => Effort::Low,
            Some("high") => Effort::High,
            _ => Effort::Medium,
        }
    }

    /// Tên gửi cho các hãng, hãng nào cũng dùng đúng ba chữ này.
    pub fn name(self) -> &'static str {
        match self {
            Effort::Low => "low",
            Effort::Medium => "medium",
            Effort::High => "high",
        }
    }

    /// Trần token gửi đi. Phần suy nghĩ và câu trả lời dùng chung một trần, nên phải chừa thêm chỗ,
    /// nếu không model nghĩ hết phần của mình rồi trả lời trống. Đây chỉ là trần, model không dùng hết thì không mất tiền.
    /// Không bao giờ quá 8192, vì nhiều model chỉ cho ra tối đa chừng đó và từ chối cả câu hỏi khi trần cao hơn.
    pub fn ceiling(self, answer: u32) -> u32 {
        let extra = match self {
            Effort::Low => 1500,
            Effort::Medium => 4000,
            Effort::High => 7500,
        };
        (answer + extra).min(8192)
    }
}

/// Các cách gửi một câu hỏi, đủ nhất đứng đầu. Bị từ chối thì thử cách kế tiếp.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Way {
    /// Kèm mức suy nghĩ, chừa chỗ cho phần suy nghĩ.
    Full,
    /// Không kèm mức suy nghĩ. Model vẫn có thể tự suy nghĩ nên vẫn chừa chỗ.
    NoEffort,
    /// Không kèm mức suy nghĩ, trần token thấp như người dùng đặt.
    Plain,
}

impl Way {
    pub fn next(self) -> Option<Way> {
        match self {
            Way::Full => Some(Way::NoEffort),
            Way::NoEffort => Some(Way::Plain),
            Way::Plain => None,
        }
    }
}

/// Cách gửi đã chạy được ở những nơi từng từ chối, và câu hỏi dài từ chừng nào thì phải gửi như vậy.
/// Nhớ tới khi tắt app để khỏi gửi hụt lần nữa.
static KNOWN: Mutex<Vec<(String, Way, usize)>> = Mutex::new(Vec::new());

/// Nên bắt đầu bằng cách nào. `place` là địa chỉ, model và mức suy nghĩ: một nơi có thể nhận mức này mà không nhận mức kia.
/// `size` là độ dài câu hỏi.
pub fn first_way(place: &str, size: usize) -> Way {
    KNOWN.lock().ok().and_then(|list| list.iter().filter(|(p, _, from)| p == place && size >= *from).map(|(_, way, _)| *way).max()).unwrap_or(Way::Full)
}

/// `Plain` chỉ khác `NoEffort` ở trần token, nên phải lùi tới đó là do câu hỏi và trần cộng lại quá dài.
/// Câu ngắn hơn vẫn có thể gửi đủ, nên chỉ nhớ cho câu dài từ chừng này trở lên.
pub fn remember(place: &str, way: Way, size: usize) {
    if let Ok(mut list) = KNOWN.lock() {
        list.retain(|(p, w, _)| p != place || *w != way);
        list.push((place.into(), way, if way == Way::Plain { size } else { 0 }));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn anything_unknown_is_medium() {
        let read = |text: &str| Effort::read(Some(&text.to_string()));
        assert_eq!([read("low"), read("medium"), read("high")], [Effort::Low, Effort::Medium, Effort::High]);
        assert_eq!([read("max"), read(""), Effort::read(None)], [Effort::Medium; 3]);
    }

    #[test]
    fn the_ceiling_leaves_room_but_never_passes_what_most_models_allow() {
        assert_eq!([Effort::Low.ceiling(600), Effort::Medium.ceiling(600), Effort::High.ceiling(600)], [2100, 4600, 8100]);
        assert_eq!([Effort::High.ceiling(1000), Effort::High.ceiling(4000)], [8192; 2]);
    }

    #[test]
    fn a_long_question_does_not_take_effort_away_from_short_ones() {
        remember("nơi thử", Way::Plain, 5000);
        assert_eq!([first_way("nơi thử", 5000), first_way("nơi thử", 9000)], [Way::Plain; 2]);
        assert_eq!(first_way("nơi thử", 200), Way::Full);
        remember("nơi thử", Way::NoEffort, 200);
        assert_eq!([first_way("nơi thử", 10), first_way("nơi thử", 9000)], [Way::NoEffort, Way::Plain]);
    }
}
