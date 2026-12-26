// Bộ não mẫu cho người mới: tên chung chung bằng tiếng Anh, mỗi lần dựng một bộ khác.
// Mục mẫu mang dấu `sample`. Sửa mục nào thì dấu của nó mất (store.tsx), "Xoá mẫu" chỉ xoá mục còn dấu.

import { addDays } from "./dates";
import { BRANCH_SHAPES, type BrainNode, type Item, type NodeStatus, type Settings, type Topic } from "./types";

/** Từ khoá có cả tiếng Việt và tiếng Anh, để đoán chỗ chạy được với cả hai. */
interface Words {
  name: string;
  keywords: string[];
}
const CATALOG: (Words & { projects: (Words & { tasks: string[] })[] })[] = [
  { name: "Work", keywords: ["work", "office", "công việc", "công ty", "sếp"], projects: [
    { name: "Meetings", keywords: ["meeting", "agenda", "họp"], tasks: ["Prepare the weekly agenda", "Send the meeting notes", "Book a room for the review", "Move the Monday call"] },
    { name: "Reports", keywords: ["report", "slides", "báo cáo"], tasks: ["Draft the monthly report", "Check the numbers twice", "Add a chart to the summary", "Share the final version"] },
    { name: "Clients", keywords: ["client", "customer", "khách hàng"], tasks: ["Reply to the new client", "Update the contact list", "Ask for feedback", "Send the quote"] },
    { name: "Planning", keywords: ["plan", "roadmap", "kế hoạch"], tasks: ["Set goals for next month", "Break the big task down", "Review last week", "List what can wait"] },
  ] },
  { name: "Study", keywords: ["study", "learn", "học", "bài tập"], projects: [
    { name: "Courses", keywords: ["course", "lesson", "khóa học", "khoá học"], tasks: ["Finish lesson three", "Take notes on the lecture", "Hand in the assignment", "Pick the next course"] },
    { name: "Reading", keywords: ["read", "book", "sách"], tasks: ["Read one chapter", "Write a short summary", "Return the library book", "Choose the next book"] },
    { name: "Languages", keywords: ["language", "vocabulary", "ngoại ngữ", "từ vựng"], tasks: ["Learn ten new words", "Practice speaking", "Watch a film without subtitles", "Write a short diary"] },
    { name: "Exams", keywords: ["exam", "test", "kỳ thi", "ôn thi"], tasks: ["Do a practice test", "Review the hard topics", "Register for the exam", "Make a revision plan"] },
  ] },
  { name: "Health", keywords: ["health", "doctor", "sức khoẻ", "sức khỏe", "bác sĩ"], projects: [
    { name: "Workout", keywords: ["gym", "run", "workout", "tập", "chạy bộ"], tasks: ["Run three kilometres", "Stretch for ten minutes", "Try a new exercise", "Buy running shoes"] },
    { name: "Meals", keywords: ["meal", "cook", "nấu", "bữa ăn"], tasks: ["Plan meals for the week", "Cook something green", "Drink more water", "Try a new recipe"] },
    { name: "Sleep", keywords: ["sleep", "ngủ"], tasks: ["Go to bed before eleven", "Put the phone away earlier", "Change the pillow", "Track sleep for a week"] },
  ] },
  { name: "Finance", keywords: ["money", "bank", "tiền", "ngân hàng"], projects: [
    { name: "Budget", keywords: ["budget", "spending", "chi tiêu"], tasks: ["Write down this week's spending", "Set a monthly limit", "Cancel unused subscriptions", "Compare with last month"] },
    { name: "Savings", keywords: ["saving", "tiết kiệm"], tasks: ["Move money to savings", "Pick a savings goal", "Check the interest rate", "Start an emergency fund"] },
    { name: "Bills", keywords: ["bill", "invoice", "hoá đơn", "hóa đơn"], tasks: ["Pay the electricity bill", "Pay the internet bill", "File the receipts", "Set up automatic payment"] },
  ] },
  { name: "Ideas", keywords: ["idea", "ý tưởng"], projects: [
    { name: "Writing", keywords: ["write", "blog", "bài viết"], tasks: ["Outline a short story", "Write the first page", "Collect good quotes", "Edit an old draft"] },
    { name: "Side projects", keywords: ["project", "app", "dự án"], tasks: ["Sketch the first version", "Find a good name", "Show it to a friend", "Write down what to skip"] },
    { name: "Sketches", keywords: ["draw", "design", "vẽ", "thiết kế"], tasks: ["Draw one page a day", "Try a new pen", "Scan old drawings", "Make a poster"] },
  ] },
  { name: "Travel", keywords: ["travel", "du lịch"], projects: [
    { name: "Trips", keywords: ["trip", "chuyến đi"], tasks: ["Choose a weekend destination", "Make a list of places", "Ask who wants to come", "Download offline maps"] },
    { name: "Bookings", keywords: ["ticket", "hotel", "vé", "khách sạn"], tasks: ["Compare hotel prices", "Check the train times", "Save the booking codes", "Reserve a table"] },
    { name: "Packing", keywords: ["pack", "luggage", "hành lý"], tasks: ["Write a packing list", "Charge the camera", "Find the travel adapter", "Weigh the bag"] },
  ] },
  { name: "Home", keywords: ["home", "house", "nhà"], projects: [
    { name: "Repairs", keywords: ["repair", "fix", "sửa"], tasks: ["Fix the kitchen light", "Call the plumber", "Paint the small wall", "Oil the door"] },
    { name: "Groceries", keywords: ["grocery", "shopping", "đi chợ", "mua đồ"], tasks: ["Buy fruit and rice", "Restock coffee", "Check the fridge first", "Try the new market"] },
    { name: "Garden", keywords: ["garden", "plant", "cây", "vườn"], tasks: ["Water the plants", "Plant some herbs", "Trim the hedge", "Repot the big one"] },
  ] },
  { name: "Hobbies", keywords: ["hobby", "sở thích"], projects: [
    { name: "Music", keywords: ["music", "guitar", "nhạc", "đàn"], tasks: ["Practice for twenty minutes", "Learn a new song", "Tune the guitar", "Make a playlist"] },
    { name: "Photography", keywords: ["photo", "camera", "chụp ảnh"], tasks: ["Take a photo at sunrise", "Sort last month's photos", "Print the best three", "Clean the lens"] },
    { name: "Games", keywords: ["game", "board game", "trò chơi"], tasks: ["Finish the current level", "Host a board game night", "Try a puzzle game", "Teach a friend chess"] },
  ] },
  { name: "People", keywords: ["people", "mọi người"], projects: [
    { name: "Family", keywords: ["family", "parents", "gia đình", "bố mẹ"], tasks: ["Call home", "Plan Sunday lunch", "Print a family photo", "Help with the move"] },
    { name: "Friends", keywords: ["friend", "bạn bè"], tasks: ["Catch up over coffee", "Return the borrowed book", "Write a thank-you note", "Plan a weekend together"] },
    { name: "Events", keywords: ["birthday", "party", "sinh nhật", "tiệc"], tasks: ["Buy a birthday present", "Send the invitations", "Reply to the wedding invite", "Order a cake"] },
  ] },
];

const NEWS: [title: string, source: string, topic: Topic, minutes: number][] = [
  ["How spaced repetition helps you remember", "Magazine", "Tin tức", 7],
  ["A simple way to plan your week", "Blog", "Tin tức", 5],
  ["Why short walks clear the mind", "Magazine", "Tin tức", 6],
  ["Note-taking methods compared", "Blog", "Tin tức", 9],
  ["Sleep and memory: a short review", "Journal", "Paper", 14],
  ["What makes habits stick", "Journal", "Paper", 12],
];

const DUE_IN = [0, 1, 3, 6]; // để trợ lý có gì mà nhắc ở lần mở đầu

/** Dựng một bộ não mẫu. Có `today` thì vài task có deadline quanh ngày đó. */
export function buildSeedItems(today?: string, random: () => number = Math.random): Item[] {
  const between = (least: number, most: number) => least + Math.floor(random() * (most - least + 1));
  const some = <T,>(list: T[], count: number): T[] => {
    const left = [...list];
    return Array.from({ length: count }, () => left.splice(between(0, left.length - 1), 1)[0]);
  };
  // Đoạn ngẫu nhiên trong id: hai máy cùng nạp mẫu rồi đồng bộ thì không đè lên nhau.
  const tag = Array.from({ length: 10 }, () => between(0, 35).toString(36)).join("");
  let count = 0;
  const mark = (kind: string) => ({ id: `${kind}-sample-${tag}-${++count}`, sample: true as const });

  const items: Item[] = [];
  const leads: BrainNode[] = []; // task đầu của mỗi project, luôn chưa xong để project không tự đóng
  const shapes = some(BRANCH_SHAPES.map((_, i) => i), BRANCH_SHAPES.length);
  some(CATALOG, between(4, 7)).forEach((b, order) => {
    const branch = mark("b");
    items.push({ ...branch, kind: "branch", name: b.name, meaning: "", color: shapes[order], keywords: b.keywords, order });
    for (const p of some(b.projects, between(2, 3))) {
      const project = mark("g");
      items.push({ ...project, kind: "group", branchId: branch.id, name: p.name, keywords: p.keywords, deploy: null });
      some(p.tasks, between(1, 4)).forEach((text, i) => {
        const node: BrainNode = { ...mark("n"), kind: "node", branchId: branch.id, groupId: project.id, text, type: i > 0 && random() < 0.25 ? "Ý tưởng" : "Việc", status: between(0, i > 0 ? 2 : 1) as NodeStatus };
        items.push(node);
        if (i === 0) leads.push(node);
      });
    }
  });

  const picked = some(leads, DUE_IN.length);
  picked[0].status = 1;
  if (today) picked.forEach((node, i) => { node.due = addDays(today, DUE_IN[i]); });

  for (const [title, source, topic, minutes] of some(NEWS, between(3, 5))) items.push({ ...mark("news"), kind: "news", title, source, topic, minutes, read: false });
  return items;
}

/** Chỉ tự nạp mẫu ở máy mới. Kho trống ở máy đã dùng là do người dùng xoá, nạp lại thì mẫu cứ quay về mãi. */
export function shouldSeed(stored: Item[] | null, settings: Pick<Settings, "seeded" | "welcomed">): boolean {
  return stored === null && !settings.seeded && !settings.welcomed;
}

/** Bỏ dấu mẫu: từ giờ đây là mục của người dùng. */
export function ownItems(items: Item[]): Item[] {
  return items.map((it) => {
    if (!it.sample) return it;
    const { sample: _, ...own } = it;
    return own;
  });
}

/** Kho sau khi xoá mẫu. Nhánh và project mẫu đang chứa mục của người dùng thì ở lại và thành của họ. */
export function clearSamples(items: Item[]): Item[] {
  const keep = new Set<string | null>();
  // Đi từ lá lên gốc: task giữ project, rồi task và project giữ nhánh.
  for (const it of items) if (it.kind === "node" && !it.sample) keep.add(it.groupId).add(it.branchId);
  for (const it of items) if (it.kind === "group" && (!it.sample || keep.has(it.id))) keep.add(it.branchId);
  return ownItems(items.filter((it) => !it.sample || keep.has(it.id)));
}
