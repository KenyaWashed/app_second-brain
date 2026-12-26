// Một paper trong bảng tin: tên (bấm để mở bản gốc trên arXiv), tác giả, tóm tắt, tag, số upvote
// và nút lưu vào bài cần đọc. Dùng memo vì lúc AI đang tóm tắt, danh sách đổi liên tục nhưng mỗi lần chỉ vài paper đổi.

import { memo } from "react";
import Icon from "../../core/ui/Icon";
import { openExternal } from "../../core/backend";
import { t } from "../../core/i18n";
import { arxivUrl } from "../../core/paper";
import type { Paper } from "../../core/types";
import { authorLine, shortDate, summaryOf, tagsOf, venueOf } from "./papers";

interface Props {
  paper: Paper;
  lang: string; // không đọc tới, chỉ để memo vẽ lại dòng khi đổi ngôn ngữ
  savedId: string | null; // id của bài đã lưu từ paper này, null là chưa lưu
  showWhy: boolean; // hiện dòng "vì sao hợp với bạn"
  onSave: (paper: Paper) => void;
  onOpenItem: (id: string) => void;
}

const MAX_TAGS = 8;

const open = (url: string) => void openExternal(url).catch((err) => console.warn("[news] không mở được link:", err));

function PaperRow({ paper, savedId, showWhy, onSave, onOpenItem }: Props) {
  const sum = summaryOf(paper), tags = tagsOf(paper), hasVenue = !!venueOf(paper.note);
  const authors = authorLine(paper);
  return (
    <article className="nw-paper">
      <div className="nw-paper-main">
        <h3>
          {/* Bấm đúp "Hiện thêm" thì cú thứ hai rơi vào tên paper vừa hiện ra đúng chỗ đó, nên cú thứ hai không được mở link. */}
          <button type="button" className="nw-name" title={t("Mở bản gốc trên arXiv")} aria-label={t("{0}, mở bản gốc trên arXiv", paper.title)} onClick={(e) => { if (e.detail < 2) open(arxivUrl(paper.id)); }}>
            {paper.title}
          </button>
        </h3>
        <p className="nw-meta">
          {authors && <span>{authors}</span>}
          <span>{shortDate(paper.published)}</span>
          {paper.org && <span>{paper.org}</span>}
        </p>
        {sum.text && (
          <p className="nw-sum" lang={sum.vi ? "vi" : "en"}>
            {!sum.vi && <span className="nw-lang" title={t("Tóm tắt tiếng Anh của nguồn, chưa có bản tiếng Việt")}>EN</span>}
            {sum.text}
          </p>
        )}
        {showWhy && paper.why && <p className="nw-why"><span>{t("Hợp với bạn")}</span>{paper.why}</p>}
        {tags.length > 0 && (
          <ul className="nw-tags" aria-label="Tag">
            {tags.slice(0, MAX_TAGS).map((tag, i) => <li key={tag + i} className={"tag" + (hasVenue && i === 0 ? " is-venue" : "")}>{tag}</li>)}
            {tags.length > MAX_TAGS && <li className="tag is-more">+{tags.length - MAX_TAGS}</li>}
          </ul>
        )}
      </div>
      <div className="nw-paper-side">
        {paper.upvotes > 0 && (
          <p className="nw-votes" aria-label={t("{0} upvote trên Hugging Face", paper.upvotes)}>
            <Icon name="arrowUp" /><b>{paper.upvotes}</b><span>upvote</span>
          </p>
        )}
        {/* Hai nút đứng cùng một chỗ: cú thứ hai của một lần bấm đúp vào "Lưu để đọc" không được mở luôn ngăn đọc. */}
        {savedId ? (
          <button type="button" className="ghost" aria-label={t("Đã lưu, mở bài: {0}", paper.title)} onClick={(e) => { if (e.detail < 2) onOpenItem(savedId); }}><Icon name="check" />{t("Đã lưu")}</button>
        ) : (
          <button type="button" aria-label={t("Lưu để đọc: {0}", paper.title)} onClick={() => onSave(paper)}><Icon name="plus" />{t("Lưu để đọc")}</button>
        )}
        {paper.github && <button type="button" className="ghost" aria-label={t("Mở code của paper: {0}", paper.title)} onClick={() => open(paper.github)}><Icon name="external" />Code</button>}
      </div>
    </article>
  );
}

export default memo(PaperRow);
