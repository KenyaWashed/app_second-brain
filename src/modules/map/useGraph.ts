// Bố cục bản đồ dựng từ dữ liệu đang có. Trang Bản đồ và hình nền trang giới thiệu dùng chung,
// để Trạm AI ở cả hai nơi luôn kể đúng những AI đang nối.

import { useMemo } from "react";
import { readyProviders } from "../../core/connections";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import { buildGraph, type Layers, type MapGraph } from "./scene/graph";

/** `layers` phải là cùng một object giữa các lần vẽ, nếu không bố cục dựng lại liên tục. */
export function useGraph(layers: Layers): MapGraph {
  const { brain, settings, hasKey } = useStore();
  return useMemo(() => {
    const names = readyProviders(settings, hasKey).map((p) => p.name);
    return buildGraph(brain, layers, names.length ? names : [t("Chưa nối AI")]);
  }, [brain, layers, settings, hasKey]);
}
