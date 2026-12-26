// Settings, mục AI: nối AI bằng tài khoản, thứ tự hỏi, và phần nâng cao (key Claude, model tự gắn).

import { useState } from "react";
import Connections from "../../core/ui/Connections";
import { Message } from "../../core/ui/Form";
import Icon from "../../core/ui/Icon";
import { providerOrder } from "../../core/connections";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import ClaudeKey from "./ClaudeKey";
import CustomModels from "./CustomModels";
import Section from "./Section";
import { useChange } from "./useChange";

export default function AiSection() {
  const { settings, hasKey } = useStore();
  // Đang dùng key hay model tự gắn thì mở sẵn phần nâng cao, để người dùng cũ không phải đi tìm.
  const [advanced] = useState(() => !!hasKey["claude"] || settings.models.length > 0);

  return (
    <>
      <Section title={t("Nối AI")} about={t("Nối tài khoản AI bạn đang có. AI đọc link, tóm tắt và chọn chỗ cho từng mục. Câu hỏi đi thẳng từ máy bạn tới hãng AI, không qua máy chủ nào khác. Lúc xếp chỗ thì gửi kèm tên các nhánh và project. Lúc hỏi bộ não thì gửi các mục hợp với câu hỏi (task, ghi chú nháp, News, paper), không có mục nào khớp rõ thì gửi thêm danh sách task và News.")}>
        <Connections />
      </Section>
      <AskOrder />
      <details className="set-more" open={advanced}>
        <summary><Icon name="chevronRight" />{t("Nâng cao: dùng key riêng và model tự gắn")}</summary>
        <ClaudeKey />
        <CustomModels />
      </details>
    </>
  );
}

/** Cùng thứ tự với lúc app hỏi AI, cuối cùng luôn là từ khoá. */
function AskOrder() {
  const { hasKey } = useStore();
  const { settings, note, change } = useChange();
  const order = [...providerOrder(settings, hasKey), { id: "words", name: t("Từ khoá"), detail: t("luôn chạy được") }];
  const orderWord = (i: number) => (order.length === 1 ? t("đang dùng") : i === 0 ? t("hỏi trước") : i === order.length - 1 ? t("cuối cùng") : t("nếu lỗi thì"));

  return (
    <Section title={t("Thứ tự hỏi")} about={t("App đi từ trên xuống, AI nào trả lời được thì dừng ở đó.")}>
      <ol className="set-order">
        {order.map((o, i) => (
          <li key={o.id}>
            <span className={"set-when" + (i === 0 ? " is-first" : "")}>{orderWord(i)}</span>
            <span className="set-name">{o.name}</span>
            <span className="set-detail">{o.detail}</span>
            {i > 0 && o.id !== "words" && <button type="button" className="ghost" onClick={() => change({ aiFirst: o.id })} aria-label={t("Hỏi {0} trước", o.name)}>{t("Hỏi trước")}</button>}
          </li>
        ))}
      </ol>
      <Message note={note} />
    </Section>
  );
}
