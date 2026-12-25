// Một paper trong bảng tin: tên (bấm để mở bản gốc trên arXiv), tác giả, tóm tắt, tag, số upvote
// và nút lưu vào bài cần đọc. Dùng memo vì lúc AI đang tóm tắt, danh sách đổi liên tục nhưng mỗi lần chỉ vài paper đổi.

import { memo } from "react";
import Icon from "../../core/ui/Icon";
import { openExternal } from "../../core/backend";
import type { Paper } from "../../core/types";
import { arxivUrl, authorLine, shortDate, summaryOf, tagsOf, venueOf } from "./papers";

interface Props {
  paper: Paper;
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
          <button type="button" className="nw-name" title="Mở bản gốc trên arXiv" aria-label={`${paper.title}, mở bản gốc trên arXiv`} onClick={(e) => { if (e.detail < 2) open(arxivUrl(paper.id)); }}>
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
            {!sum.vi && <span className="nw-lang" title="Tóm tắt tiếng Anh của nguồn, chưa có bản tiếng Việt">EN</span>}
            {sum.text}
          </p>
        )}
        {showWhy && paper.why && <p className="nw-why"><span>Hợp với bạn</span>{paper.why}</p>}
        {tags.length > 0 && (
          <ul className="nw-tags" aria-label="Tag">
            {tags.slice(0, MAX_TAGS).map((t, i) => <li key={t + i} className={"tag" + (hasVenue && i === 0 ? " is-venue" : "")}>{t}</li>)}
            {tags.length > MAX_TAGS && <li className="tag is-more">+{tags.length - MAX_TAGS}</li>}
          </ul>
        )}
      </div>
      <div className="nw-paper-side">
        {paper.upvotes > 0 && (
          <p className="nw-votes" aria-label={`${paper.upvotes} upvote trên Hugging Face`}>
            <Icon name="arrowUp" /><b>{paper.upvotes}</b><span>upvote</span>
          </p>
        )}
        {/* Hai nút đứng cùng một chỗ: cú thứ hai của một lần bấm đúp vào "Lưu để đọc" không được mở luôn ngăn đọc. */}
        {savedId ? (
          <button type="button" className="ghost" aria-label={"Đã lưu, mở bài: " + paper.title} onClick={(e) => { if (e.detail < 2) onOpenItem(savedId); }}><Icon name="check" />Đã lưu</button>
        ) : (
          <button type="button" aria-label={"Lưu để đọc: " + paper.title} onClick={() => onSave(paper)}><Icon name="plus" />Lưu để đọc</button>
        )}
        {paper.github && <button type="button" className="ghost" aria-label={"Mở code của paper: " + paper.title} onClick={() => open(paper.github)}><Icon name="external" />Code</button>}
      </div>
    </article>
  );
}

export default memo(PaperRow);
