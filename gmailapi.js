// "Connect Gmail": reads bank alert emails straight from Gmail, here in the browser. Read-only (gmail.readonly).
// No server ever gets the mail or the token: the token lives in memory for about an hour and is never saved.
// Uses the same parser as the Apps Script and the forwarding Worker (gmail.gen.js, made from gmail/Code.gs).
(function (root) {
  const API = "https://gmail.googleapis.com/gmail/v1/users/me/";

  // Gmail sends bodies as base64url UTF-8
  function b64(s) {
    const bin = atob(String(s).replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }
  // first text/html and text/plain bodies anywhere in the MIME tree
  function bodies(p, out) {
    if (!p) return out;
    const t = String(p.mimeType || "").toLowerCase();
    if (p.body && p.body.data) {
      if (t === "text/html" && !out.html) out.html = b64(p.body.data);
      else if (t === "text/plain" && !out.plain) out.plain = b64(p.body.data);
    }
    (p.parts || []).forEach(x => bodies(x, out));
    return out;
  }
  const header = (m, name) => (((m.payload || {}).headers || []).find(h => h.name.toLowerCase() === name) || {}).value || "";

  // one Gmail message (format=full) → one Review item, or null. Same id and shape as the Apps Script (gmail/Code.gs readSince).
  function itemFrom(m) {
    const M = root.PeraMail, from = header(m, "from"), subj = header(m, "subject"), b = bodies(m.payload, {});
    const text = b.html ? M.toText(b.html) : String(b.plain || "");
    const it = M.parseMessage(from, subj, text);
    return it ? Object.assign({ id: m.id, t: +m.internalDate || Date.now(), subj: subj.slice(0, 140) }, it) : null;
  }
  const query = since => "from:(" + root.PeraMail.SENDERS.join(" OR ") + ") after:" + Math.floor(since / 1000);

  async function call(token, path) {
    const r = await fetch(API + path, { headers: { Authorization: "Bearer " + token } });
    if (r.status === 401) throw Object.assign(new Error("Google sign-in expired"), { auth: true });
    if (!r.ok) throw new Error("Gmail " + r.status);
    return r.json();
  }
  const profile = token => call(token, "profile");

  // bank emails since `since` (ms), skipping ids Pera already has
  async function read(token, since, known) {
    const list = await call(token, "messages?maxResults=100&q=" + encodeURIComponent(query(since)));
    const out = [];
    for (const { id } of list.messages || []) {
      if (known && known.has(id)) continue;
      try { const it = itemFrom(await call(token, "messages/" + id + "?format=full")); if (it) out.push(it); }
      catch (e) { if (e.auth) throw e; } // one odd email shouldn't stop the rest
    }
    return out;
  }

  root.PeraGmail = { b64, bodies, itemFrom, query, read, profile };
})(typeof window !== "undefined" ? window : globalThis);
