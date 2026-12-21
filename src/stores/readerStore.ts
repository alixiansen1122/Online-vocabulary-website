import { createStore } from "zustand/vanilla";
import type { ReaderState, Settings } from "../core/model.ts";

export type Learning = Omit<ReaderState, keyof Settings>;
type Edit = ReaderState | ((previous: ReaderState) => ReaderState);
type Subscriber = (next: ReaderState, previous: ReaderState) => void;

export function splitState(state: ReaderState) {
  const { favorites, viewed, spellingRecords, notes, noteConflicts, imageries, customBooks, familyWords, ...settings } = state;
  return { learning: { favorites, viewed, spellingRecords, notes, noteConflicts, imageries, customBooks, familyWords }, settings };
}

// Each mounted reader gets its own store. Server rendering never shares user data.
export function createReaderStore(initial: ReaderState) {
  const store = createStore(() => splitState(initial));
  const snapshot = (): ReaderState => {
    const { learning, settings } = store.getState();
    return { ...settings, ...learning };
  };
  function hydrate(next: ReaderState) {
    const { learning, settings } = splitState(next);
    const previous = store.getState();
    store.setState({
      learning: shallowEqual(previous.learning, learning) ? previous.learning : learning,
      settings: shallowEqual(previous.settings, settings) ? previous.settings : settings,
    });
  }
  const subscribers = new Set<Subscriber>();
  function update(edit: Edit) {
    const previous = snapshot();
    const next = typeof edit === "function" ? edit(previous) : edit;
    if (next === previous) return;
    hydrate(next);
    for (const listener of subscribers) listener(next, previous);
  }
  function subscribeEdits(listener: Subscriber) {
    subscribers.add(listener);
    return () => { subscribers.delete(listener); };
  }
  return { store, snapshot, hydrate, update, subscribeEdits };
}

function shallowEqual<T extends object>(a: T, b: T) {
  return (Object.keys(a) as (keyof T)[]).every(key => a[key] === b[key]);
}
