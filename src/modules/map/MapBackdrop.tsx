// Bản đồ 3D làm hình cho trang giới thiệu: xoay ngắm được, không có thanh hỏi hay chú thích.
// Hình luôn là một bộ não mẫu dựng mới, chữ tiếng Anh, không bao giờ là dữ liệu trong máy.
// App.tsx đưa nó vào trang giới thiệu, vì hai module không được dùng thẳng của nhau.

import { useEffect, useRef, useState } from "react";
import { BrainScene } from "./scene/BrainScene";
import { buildGraph, MAP_LAYERS } from "./scene/graph";
import { english } from "../../core/i18n";
import { buildSeedItems } from "../../core/seed";
import { splitItems } from "../../core/store";
import "./map.css";
import "./en";

const nothing = () => {};

export default function MapBackdrop({ name }: { name: string }) {
  const [graph] = useState(() => buildGraph(splitItems(buildSeedItems()), MAP_LAYERS, ["Not connected"], english));
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BrainScene | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    try {
      const scene = new BrainScene(hostRef.current, { onFocus: nothing, onGroup: nothing, onOpen: nothing, onOpenAi: nothing });
      scene.setInsets(60, 40, 40);
      scene.setGraph(graph);
      sceneRef.current = scene;
      return () => {
        scene.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      console.warn("[map] không vẽ được hình nền 3D:", err); // chỉ là hình trang trí, trang vẫn dùng được
    }
  }, [graph]);

  useEffect(() => sceneRef.current?.setName(name), [name]);

  return <div className="map-scene" ref={hostRef} aria-hidden="true" />;
}
