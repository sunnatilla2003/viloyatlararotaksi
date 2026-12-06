/* API mijozi: JWT tokenni saqlaydi va so'rovlarni yuboradi */
const API = (() => {
  const TOKEN_KEY = "vt_token";
  let token = localStorage.getItem(TOKEN_KEY);

  async function request(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
      res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error("Server bilan aloqa yo'q. Internetni tekshiring.");
    }
    let data = null;
    try { data = await res.json(); } catch (_) { /* bo'sh javob */ }
    if (!res.ok) {
      if (res.status === 401 && path !== "/auth/login") { setToken(null); }
      let msg = data && data.detail;
      if (Array.isArray(msg)) msg = msg.map(d => d.msg.replace(/^Value error, /, "")).join("; ");
      const err = new Error(msg || `Xatolik (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setToken(t) {
    token = t;
    if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY);
  }

  function deviceId() {
    let id = localStorage.getItem("vt_device");
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, "");
      localStorage.setItem("vt_device", id);
    }
    return id;
  }

  return {
    get token() { return token; },
    setToken, deviceId,
    get: (p) => request("GET", p),
    post: (p, b) => request("POST", p, b || {}),
    patch: (p, b) => request("PATCH", p, b || {}),
    put: (p, b) => request("PUT", p, b || {}),
    del: (p) => request("DELETE", p),
  };
})();
