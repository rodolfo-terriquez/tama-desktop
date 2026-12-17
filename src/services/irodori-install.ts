import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useSyncExternalStore } from "react";
import { getEngine, setStoredEngineType } from "./tts";
import { chooseIrodoriFolder } from "./tts-irodori";

type Progress = {
  phase: "runtime" | "model" | "verify" | "test";
  received: number;
  total: number;
};

type State = {
  available?: boolean;
  supported?: boolean;
  progress?: Progress;
  cancelling?: boolean;
  choosing?: boolean;
  error?: string;
  cancelled?: boolean;
};

// A transfer belongs to the app, even if the initiating screen unmounts.
let state: State = {};
let transfer = 0;
const listeners = new Set<() => void>();
function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((notify) => notify());
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}

export function useIrodoriInstall() {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    const initial = state;
    if (initial.progress || initial.choosing) return;
    void Promise.all([
      getEngine("irodori").checkStatus(),
      invoke<boolean>("irodori_install_supported").catch(() => false),
    ]).then(([available, supported]) => {
      if (state === initial) update({ available, supported });
    });
  }, []);
  return snapshot;
}

function activate() {
  setStoredEngineType("irodori");
  update({ available: true, error: undefined, cancelled: false });
}

export async function selectLocalFolder() {
  if (state.progress || state.choosing) return;
  update({ choosing: true, error: undefined, cancelled: false });
  try {
    if (await chooseIrodoriFolder()) activate();
  } catch (error) {
    update({ error: String(error) });
  } finally {
    update({ choosing: false });
  }
}

export async function installIrodori() {
  if (state.progress || state.choosing || !state.supported) return;
  const id = ++transfer;
  update({ progress: { phase: "runtime", received: 0, total: 0 }, error: undefined, cancelled: false });
  let unlisten: (() => void) | undefined;
  try {
    unlisten = await listen<Progress>("irodori-install", ({ payload }) => {
      if (id === transfer && state.progress) update({ progress: payload });
    });
    if (state.cancelling) {
      update({ cancelled: true });
      return;
    }
    await invoke("install_irodori");
    activate();
  } catch (error) {
    if (String(error) === "Installation cancelled.") update({ cancelled: true, error: undefined });
    else update({ error: String(error) });
  } finally {
    unlisten?.();
    update({ progress: undefined, cancelling: false });
  }
}

export async function cancelIrodoriInstall() {
  if (!state.progress || state.cancelling) return;
  const id = transfer;
  update({ cancelling: true });
  try {
    await invoke("cancel_irodori_install");
  } catch (error) {
    if (id === transfer && state.progress) update({ cancelling: false, error: String(error) });
  }
}
