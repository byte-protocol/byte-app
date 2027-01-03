// BYTE app · profiles: the settings, chats, contacts and lists of the interface are kept per profile.
// The shell tells which profile is open (window.BYTE_SHELL.profile). The first profile keeps its keys as they are, every
// other profile gets its own prefix, so two profiles never see each other's settings. Loaded before everything else.
(function () {
  const p = (window.BYTE_SHELL || {}).profile;
  const proto = Storage.prototype, get = proto.getItem, set = proto.setItem, del = proto.removeItem;
  const pre = (id) => (id === "main" ? "" : "profile." + id + ":");
  // a new profile takes over a few choices of the open one before it opens (ui/profiles.js, Add profile)
  window.ProfileStore = { set: (id, k, v) => set.call(localStorage, pre(id) + k, v) };
  if (!p || !p.id || p.id === "main") return;
  const prefix = pre(p.id);
  proto.getItem = function (k) { return get.call(this, prefix + k); };
  proto.setItem = function (k, v) { return set.call(this, prefix + k, v); };
  proto.removeItem = function (k) { return del.call(this, prefix + k); };
})();
