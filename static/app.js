(function () {
  "use strict";

  function el(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderList(items) {
    if (!items || !items.length) return "";
    return '<ul class="block-items">' + items.map(function (x) {
      return "<li>" + escapeHtml(x) + "</li>";
    }).join("") + "</ul>";
  }

  function renderPost(post, isLatest) {
    var parts = [];
    parts.push('<div class="post-date">' + escapeHtml(post.week_start) +
      (post.week_end && post.week_end !== post.week_start ? " — " + escapeHtml(post.week_end) : "") + "</div>");
    parts.push("<h3>" + escapeHtml(post.title) + "</h3>");
    if (post.summary) parts.push('<p class="summary">' + escapeHtml(post.summary) + "</p>");
    if (post.highlights && post.highlights.length) {
      parts.push('<div class="block-title">过程亮点</div>' + renderList(post.highlights));
    }
    if (post.deliverables && post.deliverables.length) {
      parts.push('<div class="block-title">成果产出</div>' + renderList(post.deliverables));
    }
    if (isLatest) {
      el("latest-title").textContent = post.title;
      el("latest-summary").textContent = post.summary || "";
      var bits = [post.week_start + (post.week_end && post.week_end !== post.week_start ? " — " + post.week_end : "")];
      if (post.source) bits.push("来源：" + post.source);
      el("latest-meta").textContent = bits.join(" · ");
      el("latest").hidden = false;
    }
    return parts.join("");
  }

  Promise.all([
    fetch("/api/posts").then(function (r) { return r.json(); }),
    fetch("/api/settings").then(function (r) { return r.json(); }),
  ]).then(function (results) {
    var posts = results[0] || [];
    var settings = results[1] || {};

    var siteName = settings.site_name || "成果档案";
    document.title = siteName;
    el("site-name").textContent = siteName;
    el("tagline").textContent = settings.tagline || "";

    if (!posts.length) {
      el("empty").hidden = false;
      el("post-count").textContent = "";
    } else {
      el("post-count").textContent = "共 " + posts.length + " 期";
      el("timeline").innerHTML = posts.map(function (p, i) { return renderPost(p, i === 0); }).join("");
      var latest = posts[0];
      el("updated-at").textContent = "最近更新 " + (latest.updated_at || latest.week_start);
    }
  }).catch(function (err) {
    el("empty").hidden = false;
    el("empty").innerHTML = "<p>加载失败，请稍后刷新。</p><p class='muted'>" + escapeHtml(err.message || err) + "</p>";
  });
})();
