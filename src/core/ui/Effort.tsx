// Ô chọn mức suy nghĩ của một AI. Dùng ở từng cách nối, ở key Claude và ở model tự gắn.

import { EFFORTS, effortOf } from "../connections";
import { useStore } from "../store";
import type { Effort } from "../types";

/** `provider` là tên cách nối, "claude", hoặc id của model tự gắn. */
export default function EffortSelect({ provider, name, onError }: { provider: string; name: string; onError: (err: unknown) => void }) {
  const { settings, updateSettings } = useStore();
  const choose = (effort: Effort) => updateSettings({ ...settings, efforts: { ...settings.efforts, [provider]: effort } }).catch(onError);
  return (
    <select className="field" value={effortOf(settings, provider)} onChange={(e) => choose(e.target.value as Effort)} aria-label={"Mức suy nghĩ của " + name}>
      {EFFORTS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
    </select>
  );
}
