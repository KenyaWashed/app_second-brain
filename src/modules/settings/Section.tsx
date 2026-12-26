// Một mục của trang Settings: tên và lời giải thích ở cột trái, các ô ở cột phải.

import { useId, type ReactNode } from "react";

export default function Section({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className="set-sec" aria-labelledby={id}>
      <div className="set-about">
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </div>
      <div className="set-body">{children}</div>
    </section>
  );
}
