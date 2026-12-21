// Keep the SDK's existing key names for devices that are already signed in.
export function loginStorage(env) {
  const flag = "reader-tab-only:" + env;
  let tabOnly = sessionStorage.getItem(flag) === "1";
  const store = () => tabOnly ? sessionStorage : localStorage;
  return {
    get remember() { return !tabOnly; },
    choose(remember) {
      tabOnly = !remember;
      if (tabOnly) sessionStorage.setItem(flag, "1");
      else sessionStorage.removeItem(flag);
    },
    getItemSync: key => store().getItem(key),
    setItemSync: (key, value) => store().setItem(key, value),
    removeItemSync: key => store().removeItem(key),
    getItem: async key => store().getItem(key),
    setItem: async (key, value) => store().setItem(key, value),
    removeItem: async key => store().removeItem(key),
  };
}
