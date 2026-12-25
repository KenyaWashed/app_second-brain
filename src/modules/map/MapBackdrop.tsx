// Bản đồ 3D làm hình cho trang giới thiệu: xoay ngắm được, không có ô ghi hay chú thích.
// App.tsx đưa nó vào trang giới thiệu, vì hai module không được dùng thẳng của nhau.

import { useEffect, useRef } from "react";
import { BrainScene } from "./scene/BrainScene";
import { MAP_LAYERS } from "./scene/graph";
import { useGraph } from "./useGraph";
import "./map.css";

const nothing = () => {};

export default function MapBackdrop() {
  const graph = useGraph(MAP_LAYERS);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BrainScene | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    try {
      const scene = new BrainScene(hostRef.current, { onFocus: nothing, onGroup: nothing, onOpen: nothing, onOpenAi: nothing });
      scene.setInsets(60, 40, 40);
      sceneRef.current = scene;
      return () => {
        scene.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      console.warn("[map] không vẽ được hình nền 3D:", err); // chỉ là hình trang trí, trang vẫn dùng được
    }
  }, []);

  useEffect(() => sceneRef.current?.setGraph(graph), [graph]);

  return <div className="map-scene" ref={hostRef} aria-hidden="true" />;
}
