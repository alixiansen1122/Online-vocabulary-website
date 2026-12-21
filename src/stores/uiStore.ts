import { useState, type SetStateAction } from "react";
import { createStore, useStore } from "zustand";

type ReaderUI = {
  page: string;
  selectedId: string;
  detailId: string | null;
  detailTab: string;
  search: string;
  reviewScope: string;
  pendingScrollId: string | null;
};

export function useReaderUI(selectedId: string, detailTab: string) {
  const [store] = useState(() => createStore((set) => {
    function setter<K extends keyof ReaderUI>(key: K) {
      return (edit: SetStateAction<ReaderUI[K]>) => set((current: ReaderUI) => ({
        ...current, [key]: typeof edit === "function" ? edit(current[key]) : edit,
      }));
    }
    return {
      selectedId, detailTab, page: "words", search: "", reviewScope: "due",
      detailId: null as string | null, pendingScrollId: null as string | null,
      setSelectedId: setter("selectedId"), setPage: setter("page"), setSearch: setter("search"),
      setDetailTab: setter("detailTab"), setDetailId: setter("detailId"),
      setReviewScope: setter("reviewScope"), setPendingScrollId: setter("pendingScrollId"),
    };
  }));
  return useStore(store);
}
