(function () {
  "use strict";

  function el(id) { return document.getElementById(id); }
  var token = sessionStorage.getItem("site_admin_token") || "";
  var posts = [];

  function api(path, options) {
    options = options || {};
    options.headers = Object.assign({}, options.headers || {}, { "X-Admin-Token": token });
    if (options.json !== undefined) {
      options.body = JSON.stringify(options.json);
      options.headers["Content-Type"] = "application/json";
      delete options.json;
    }
    return fetch(path, options).then(function (r) {
      if (r.status === 401) throw new Error("unauthorized");
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function lines(id) {
    return el(id).value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function load() {
    return Promise.all([api("/api/posts"), api("/api/settings")]).then(function (r) {
      posts = r[0];
      el("setting-name").value = r[1].site_name || "";
      el("setting-tagline").value = r[1].tagline || "";
      render();
    });
  }

  function render() {
    if (!posts.length) {
      el("admin-list").innerHTML = '<p class="muted">暂无记录，点击「新增」创建第一条。</p>';
      return;
    }
    el("admin-list").innerHTML = posts.map(function (p) {
      return '<div class="item"><div><strong>' + esc(p.week_start) + ' — ' + esc(p.week_end) + '</strong>' +
        '<div>' + esc(p.title) + '</div>' +
        '<p>' + esc((p.summary || "").slice(0, 90)) + '</p></div>' +
        '<div class="actions"><button class="btn" data-edit="' + p.id + '">编辑</button>' +
        '<button class="btn danger" data-del="' + p.id + '">删除</button></div></div>';
    }).join("");

    el("admin-list").querySelectorAll("[data-edit]").forEach(function (b) {
      b.addEventListener("click", function () { openEditor(posts.find(function (p) { return p.id == b.dataset.edit; })); });
    });
    el("admin-list").querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!confirm("确定删除这条周报？")) return;
        api("/api/posts/" + b.dataset.del, { method: "DELETE" }).then(function () { load(); });
      });
    });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function openEditor(post) {
    el("editor").hidden = false;
    el("edit-id").value = post ? post.id : "";
    el("editor-title").textContent = post ? "编辑周报" : "新增周报";
    el("edit-week-start").value = post ? post.week_start : "";
    el("edit-week-end").value = post ? post.week_end : "";
    el("edit-title").value = post ? post.title : "";
    el("edit-summary").value = post ? post.summary : "";
    el("edit-highlights").value = post ? (post.highlights || []).join("\n") : "";
    el("edit-deliverables").value = post ? (post.deliverables || []).join("\n") : "";
    el("edit-source").value = post ? (post.source || "") : "";
    el("editor").scrollIntoView({ behavior: "smooth" });
  }

  function enterAdmin() {
    el("login-panel").hidden = true;
    el("admin-content").hidden = false;
    load().catch(function () {
      sessionStorage.removeItem("site_admin_token");
      token = "";
      el("login-panel").hidden = false;
      el("admin-content").hidden = true;
      el("login-error").hidden = false;
    });
  }

  el("login-btn").addEventListener("click", function () {
    token = el("token-input").value.trim();
    if (!token) return;
    sessionStorage.setItem("site_admin_token", token);
    enterAdmin();
  });
  el("token-input").addEventListener("keydown", function (e) { if (e.key === "Enter") el("login-btn").click(); });

  el("save-settings").addEventListener("click", function () {
    api("/api/settings", {
      method: "POST",
      json: { site_name: el("setting-name").value, tagline: el("setting-tagline").value }
    }).then(function () {
      var msg = document.createElement("span");
      msg.className = "ok-msg";
      msg.textContent = "已保存";
      el("save-settings").parentNode.appendChild(msg);
      setTimeout(function () { msg.remove(); }, 2000);
    });
  });

  el("new-post").addEventListener("click", function () { openEditor(null); });
  el("cancel-edit").addEventListener("click", function () { el("editor").hidden = true; });

  el("save-post").addEventListener("click", function () {
    var weekStart = el("edit-week-start").value;
    if (!weekStart) { alert("请填写周起始日"); return; }
    api("/api/posts", {
      method: "POST",
      json: {
        week_start: weekStart,
        week_end: el("edit-week-end").value,
        title: el("edit-title").value,
        summary: el("edit-summary").value,
        highlights: lines("edit-highlights"),
        deliverables: lines("edit-deliverables"),
        source: el("edit-source").value
      }
    }).then(function () {
      el("editor").hidden = true;
      return load();
    });
  });

  if (token) enterAdmin();
})();
