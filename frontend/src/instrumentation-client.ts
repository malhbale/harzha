// Without Navigation.currentEntry.index, popstate does not tell Back from
// Forward. Number this document's entries before App Router starts using them.
if (!(window as Window & { navigation?: unknown }).navigation) {
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);
  const index = () => window.history.state?.harzhaIndex ?? 0;
  const tagged = (state: unknown, position: number) =>
    state == null || Object.getPrototypeOf(state) === Object.prototype
      ? { ...(state as object), harzhaIndex: position }
      : state;
  window.history.pushState = (state, title, url) => push(tagged(state, index() + 1), title, url);
  window.history.replaceState = (state, title, url) => replace(tagged(state, index()), title, url);
}

// Register before the App Router so a cancelled traversal never unmounts forms.
window.addEventListener("popstate", event => {
  if (!window.dispatchEvent(new Event("harzha:history", { cancelable: true }))) {
    event.stopImmediatePropagation();
  }
});
