/* Hapcent Studios — Admin Panel Client Logic
   Session token is kept strictly in memory (never localStorage/sessionStorage). */
(function () {
  "use strict";

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var WORK_LABELS = {
    marketing: "Digital Marketing",
    brand: "Brand & Design",
    motion: "Motion & Video",
    photo: "Photography",
    web: "Web & Technology"
  };

  var VIEW_META = {
    overview: ["Overview", "Manage your website projects, articles, and contact messages."],
    projects: ["Projects", "Add, edit, and remove portfolio case studies."],
    insights: ["Articles", "Write and manage articles shown on the Insights page."],
    enquiries: ["Enquiries", "Messages and project briefs sent from the Contact page."],
    settings: ["Site Settings", "Update studio contact details, WhatsApp, and social links."],
    security: ["Password & Access", "Change your admin username or password."]
  };

  // In-memory auth session token (never persisted to browser storage)
  var authToken = null;
  var savedRange = null;
  var state = {
    admin: { username: "Hapcentstudios", updatedAt: "", envManaged: false },
    projects: [],
    insights: [],
    enquiries: [],
    config: { email: "", whatsapp: "", social: {} },
    enqFilter: "all",
    confirmAction: null
  };

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else if (k === "class") node.className = attrs[k];
      else if (k === "on") {
        Object.keys(attrs[k]).forEach(function (ev) { node.addEventListener(ev, attrs[k][ev]); });
      } else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) {
        node.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
      }
    });
    (kids || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function safeImageUrl(url) {
    var s = String(url || "").trim();
    if (!s) return "";
    if (/^\/?assets\/[a-zA-Z0-9._/-]+$/.test(s) && s.indexOf("..") === -1) return s;
    if (/^https?:\/\//i.test(s)) return s;
    return "";
  }

  function safeLinkUrl(url) {
    var s = String(url || "").trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) return s;
    return "";
  }

  function toast(msg, type) {
    var wrap = $("#toastWrap");
    var t = el("div", { class: "toast" + (type ? " is-" + type : ""), text: msg });
    wrap.appendChild(t);
    setTimeout(function () { t.remove(); }, 3600);
  }

  function fmtDate(d) {
    if (!d) return "";
    try {
      var parsed = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00Z") : new Date(d);
      return parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return d;
    }
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function safeEditorHref(url) {
    var s = String(url || "").trim();
    if (!s) return "";
    if (/^(https?:\/\/|mailto:)/i.test(s)) return s;
    return "";
  }

  // Safely clone HTML string into allowed DOM nodes (prevents untrusted HTML injection)
  var ALLOWED_RICH_TAGS = {
    P: 1, H2: 1, H3: 1, UL: 1, OL: 1, LI: 1, STRONG: 1, B: 1, EM: 1, I: 1, BR: 1, BLOCKQUOTE: 1, A: 1
  };
  function sanitizeNodeInto(srcNode, destParent) {
    var nodes = srcNode.childNodes;
    for (var i = 0; i < nodes.length; i += 1) {
      var n = nodes[i];
      if (n.nodeType === 3) {
        destParent.appendChild(document.createTextNode(n.nodeValue));
      } else if (n.nodeType === 1) {
        var tag = n.tagName.toUpperCase();
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "IFRAME" || tag === "OBJECT") continue;
        if (tag === "DIV") {
          var p = document.createElement("p");
          sanitizeNodeInto(n, p);
          destParent.appendChild(p);
        } else if (ALLOWED_RICH_TAGS[tag]) {
          var outTag = tag === "B" ? "strong" : (tag === "I" ? "em" : tag.toLowerCase());
          var clean = document.createElement(outTag);
          if (tag === "A") {
            var href = safeEditorHref(n.getAttribute("href"));
            if (href) {
              clean.setAttribute("href", href);
              if (/^https?:/i.test(href)) {
                clean.setAttribute("target", "_blank");
                clean.setAttribute("rel", "noopener noreferrer");
              }
            } else {
              sanitizeNodeInto(n, destParent);
              continue;
            }
          }
          if (tag !== "BR") sanitizeNodeInto(n, clean);
          destParent.appendChild(clean);
        } else {
          sanitizeNodeInto(n, destParent);
        }
      }
    }
  }

  function setEditorContent(editor, html) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(String(html || ""), "text/html");
    var frag = document.createDocumentFragment();
    sanitizeNodeInto(doc.body, frag);
    editor.replaceChildren(frag);
  }

  function serializeEditorContent(editor) {
    var wrap = document.createElement("div");
    sanitizeNodeInto(editor, wrap);
    return wrap.innerHTML.trim();
  }

  function projectDateLabel(p) {
    if (p.date) return fmtDate(p.date);
    return p.year || "";
  }

  function api(url, opts) {
    var options = Object.assign({ headers: {} }, opts || {});
    options.headers = Object.assign({}, options.headers);
    if (authToken) {
      options.headers.Authorization = "Bearer " + authToken;
    }
    if (options.json !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(options.json);
      delete options.json;
    }
    return fetch(url, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401 && authToken && url !== "/api/admin/login") {
          authToken = null;
          showAuthScreen(true);
          toast("Your session expired. Please sign in again.", "error");
        }
        if (!res.ok) {
          throw new Error(data.error || "Request failed (" + res.status + ")");
        }
        return data;
      });
    });
  }

  function showAuthScreen(initialized, defaultUsername) {
    $("#adminShell").hidden = true;
    $("#authScreen").hidden = false;
    $("#authLoading").hidden = true;
    $("#setupForm").hidden = !!initialized;
    $("#loginForm").hidden = !initialized;
    $("#setupError").hidden = true;
    $("#loginError").hidden = true;
    if (!initialized && defaultUsername) {
      $("#setupUsername").value = defaultUsername;
    }
    if (initialized && defaultUsername && !$("#loginUsername").value) {
      $("#loginUsername").value = defaultUsername;
    }
  }

  function enterAdmin() {
    $("#authScreen").hidden = true;
    $("#adminShell").hidden = false;
    return loadOverview();
  }

  function loadOverview() {
    return api("/api/admin/overview").then(function (data) {
      state.admin = data.admin || state.admin;
      state.projects = data.projects || [];
      state.insights = data.insights || [];
      state.enquiries = data.enquiries || [];
      state.config = data.config || state.config;
      renderAll();
    });
  }

  function setView(name) {
    var meta = VIEW_META[name] || VIEW_META.overview;
    $("#viewTitle").textContent = meta[0];
    $("#viewSubtitle").textContent = meta[1];
    $$(".view").forEach(function (v) { v.hidden = v.id !== "view-" + name; });
    $$("#sidebarNav .nav-btn").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-view") === name);
    });
    closeSidebar();
  }

  function closeSidebar() {
    $("#sidebar").classList.remove("is-open");
    $("#sidebarBackdrop").classList.remove("is-open");
  }

  function openModal(id) {
    var m = $("#" + id);
    if (m) m.hidden = false;
  }

  function closeModal(id) {
    var m = $("#" + id);
    if (m) m.hidden = true;
  }

  function askConfirm(title, message, okLabel, onConfirm) {
    $("#confirmTitle").textContent = title;
    $("#confirmMessage").textContent = message;
    $("#confirmOkBtn").textContent = okLabel || "Delete";
    state.confirmAction = onConfirm;
    openModal("confirmModal");
  }

  // Rendering
  function renderAll() {
    var uname = state.admin.username || "Hapcentstudios";
    $("#sidebarUsername").textContent = uname;
    $("#userAvatar").textContent = uname.charAt(0).toUpperCase();
    $("#secNewUsername").placeholder = uname;

    var newEnqCount = state.enquiries.filter(function (e) { return e.status === "new"; }).length;
    $("#navCountProjects").textContent = String(state.projects.length);
    $("#navCountInsights").textContent = String(state.insights.length);
    var enqBadge = $("#navCountEnquiries");
    enqBadge.textContent = String(newEnqCount);
    enqBadge.hidden = newEnqCount === 0;

    $("#statProjects").textContent = String(state.projects.length);
    $("#statInsights").textContent = String(state.insights.length);
    $("#statEnquiries").textContent = String(newEnqCount);

    renderOverview();
    renderProjects();
    renderArticles();
    renderEnquiries();
    populateSettings();
    renderSecurityMeta();
  }

  function renderOverview() {
    var projBox = $("#overviewProjects");
    projBox.innerHTML = "";
    if (!state.projects.length) {
      projBox.appendChild(el("p", { class: "row-sub", text: "No projects uploaded yet." }));
    } else {
      state.projects.slice(0, 5).forEach(function (p) {
        var dl = projectDateLabel(p);
        projBox.appendChild(el("div", { class: "compact-row" }, [
          el("div", {}, [
            el("strong", { text: p.title }),
            el("span", { text: (WORK_LABELS[p.category] || p.category) + (dl ? " · " + dl : "") })
          ]),
          el("button", { type: "button", class: "text-btn", text: "Edit", on: { click: function () { openProjectEditor(p); } } })
        ]));
      });
    }

    var enqBox = $("#overviewEnquiries");
    enqBox.innerHTML = "";
    if (!state.enquiries.length) {
      enqBox.appendChild(el("p", { class: "row-sub", text: "No enquiries received yet." }));
    } else {
      state.enquiries.slice(0, 5).forEach(function (e) {
        enqBox.appendChild(el("div", { class: "compact-row" }, [
          el("div", {}, [
            el("strong", { text: e.name + " · " + e.formType }),
            el("span", { text: e.email + " · " + fmtDate(e.createdAt) })
          ]),
          el("span", { class: "status-label " + (e.status === "new" ? "" : e.status), text: e.status })
        ]));
      });
    }
  }

  function renderProjects() {
    var wrap = $("#projectList");
    wrap.innerHTML = "";
    if (!state.projects.length) {
      wrap.className = "";
      wrap.appendChild(el("div", { class: "empty-state" }, [
        el("h3", { text: "No projects yet" }),
        el("p", { text: "Add your first completed project with an image, summary, and category to display it on the Work page." }),
        el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Add Project", on: { click: function () { openProjectEditor(null); } } })
      ]));
      return;
    }

    wrap.className = "cards-grid";
    state.projects.forEach(function (p) {
      var imgUrl = safeImageUrl(p.image);
      var thumb = el("div", { class: "proj-thumb" }, imgUrl
        ? [el("img", { src: imgUrl, alt: p.title, loading: "lazy" })]
        : [el("span", { text: "No image" })]);

      var dl = projectDateLabel(p);
      wrap.appendChild(el("article", { class: "proj-card" }, [
        thumb,
        el("div", { class: "proj-card-body" }, [
          el("span", { class: "meta-line", text: (WORK_LABELS[p.category] || p.category) + (dl ? " · " + dl : "") }),
          el("h3", { text: p.title }),
          el("p", { text: p.summary || "No summary added." }),
          el("div", { class: "card-actions" }, [
            el("button", { type: "button", class: "btn btn-secondary btn-xs", text: "Edit", on: { click: function () { openProjectEditor(p); } } }),
            safeLinkUrl(p.url)
              ? el("a", { href: safeLinkUrl(p.url), target: "_blank", rel: "noopener noreferrer", class: "btn btn-secondary btn-xs", text: "Visit" })
              : null,
            el("button", { type: "button", class: "btn btn-secondary btn-xs", style: "margin-left:auto;color:#b3261e", text: "Delete", on: {
              click: function () {
                askConfirm("Delete project?", "Remove \"" + p.title + "\" from your portfolio?", "Delete", function () {
                  api("/api/admin/projects/" + encodeURIComponent(p.id), { method: "DELETE" })
                    .then(function () { toast("Project deleted.", "success"); return loadOverview(); })
                    .catch(function (err) { toast(err.message, "error"); });
                });
              }
            } })
          ])
        ])
      ]));
    });
  }

  function renderArticles() {
    var wrap = $("#articleList");
    wrap.innerHTML = "";
    if (!state.insights.length) {
      wrap.className = "";
      wrap.appendChild(el("div", { class: "empty-state" }, [
        el("h3", { text: "No articles published yet" }),
        el("p", { text: "Share practical articles on marketing, design, web, and growth to populate your Insights page." }),
        el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Write Article", on: { click: function () { openArticleEditor(null); } } })
      ]));
      return;
    }

    wrap.className = "table-wrap";
    var tbody = el("tbody", {});
    state.insights.forEach(function (a) {
      tbody.appendChild(el("tr", {}, [
        el("td", {}, [
          el("span", { class: "row-title", text: a.title }),
          el("span", { class: "row-sub", text: "/article.html?slug=" + a.slug })
        ]),
        el("td", { text: a.category }),
        el("td", { text: fmtDate(a.date) }),
        el("td", {}, [
          el("div", { class: "row-actions" }, [
            el("a", { href: "article.html?slug=" + encodeURIComponent(a.slug), target: "_blank", rel: "noopener noreferrer", class: "btn btn-secondary btn-xs", text: "View" }),
            el("button", { type: "button", class: "btn btn-secondary btn-xs", text: "Edit", on: { click: function () { openArticleEditor(a); } } }),
            el("button", { type: "button", class: "btn btn-secondary btn-xs", style: "color:#b3261e", text: "Delete", on: {
              click: function () {
                askConfirm("Delete article?", "Remove \"" + a.title + "\" from Insights?", "Delete", function () {
                  api("/api/admin/insights/" + encodeURIComponent(a.id), { method: "DELETE" })
                    .then(function () { toast("Article deleted.", "success"); return loadOverview(); })
                    .catch(function (err) { toast(err.message, "error"); });
                });
              }
            } })
          ])
        ])
      ]));
    });

    wrap.appendChild(el("table", {}, [
      el("thead", {}, [el("tr", {}, [
        el("th", { text: "Title" }),
        el("th", { text: "Category" }),
        el("th", { text: "Date" }),
        el("th", { text: "" })
      ])]),
      tbody
    ]));
  }

  function renderEnquiries() {
    var wrap = $("#enquiryList");
    wrap.innerHTML = "";
    var list = state.enquiries.filter(function (e) {
      return state.enqFilter === "all" || e.status === state.enqFilter;
    });
    if (!list.length) {
      wrap.appendChild(el("div", { class: "empty-state" }, [
        el("h3", { text: "No enquiries in this view" }),
        el("p", { text: "Project briefs and quick messages submitted through contact.html will appear here." })
      ]));
      return;
    }

    list.forEach(function (e) {
      var details = [];
      if (e.services) details.push(["Services", e.services]);
      if (e.budget) details.push(["Budget", e.budget]);
      if (e.timeline) details.push(["Timeline", e.timeline]);
      if (e.phone) details.push(["Phone / WhatsApp", e.phone]);
      if (e.company) details.push(["Company", e.company]);
      if (e.country) details.push(["Country", e.country]);
      if (e.reference) details.push(["Reference Link", e.reference]);

      wrap.appendChild(el("article", { class: "enq-card" + (e.status === "new" ? " is-new" : "") }, [
        el("div", { class: "enq-head" }, [
          el("div", {}, [
            el("h3", { text: e.name + " (" + e.formType + ")" }),
            el("p", { class: "enq-meta", text: e.email + " · " + fmtDate(e.createdAt) })
          ]),
          el("span", { class: "status-label " + (e.status === "new" ? "" : e.status), text: e.status })
        ]),
        details.length ? el("div", { class: "enq-details" }, details.map(function (d) {
          return el("div", {}, [el("strong", { text: d[0] }), el("span", { text: d[1] })]);
        })) : null,
        el("p", { class: "enq-body", text: e.message }),
        e.requirements ? el("p", { class: "enq-meta", text: "Requirements: " + e.requirements }) : null,
        el("div", { class: "enq-actions" }, [
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email || "")
            ? el("a", { href: "mailto:" + e.email + "?subject=" + encodeURIComponent("Re: Your Hapcent Studios enquiry"), class: "btn btn-primary btn-xs", text: "Reply via Email" })
            : null,
          e.status !== "read" ? el("button", { type: "button", class: "btn btn-secondary btn-xs", text: "Mark Read", on: { click: function () { updateEnquiryStatus(e.id, "read"); } } }) : null,
          e.status !== "archived" ? el("button", { type: "button", class: "btn btn-secondary btn-xs", text: "Archive", on: { click: function () { updateEnquiryStatus(e.id, "archived"); } } }) : null,
          el("button", { type: "button", class: "btn btn-secondary btn-xs", style: "margin-left:auto;color:#b3261e", text: "Delete", on: {
            click: function () {
              askConfirm("Delete enquiry?", "Permanently delete this message from " + e.name + "?", "Delete", function () {
                api("/api/admin/enquiries/" + encodeURIComponent(e.id), { method: "DELETE" })
                  .then(function () { toast("Enquiry deleted.", "success"); return loadOverview(); })
                  .catch(function (err) { toast(err.message, "error"); });
              });
            }
          } })
        ])
      ]));
    });
  }

  function updateEnquiryStatus(id, status) {
    api("/api/admin/enquiries/" + encodeURIComponent(id), { method: "PATCH", json: { status: status } })
      .then(function () { toast("Enquiry updated.", "success"); return loadOverview(); })
      .catch(function (err) { toast(err.message, "error"); });
  }

  function populateSettings() {
    var c = state.config || {};
    var s = c.social || {};
    $("#cfgEmail").value = c.email || "";
    $("#cfgWhatsapp").value = c.whatsapp || "";
    $("#cfgInstagram").value = s.instagram || "";
    $("#cfgLinkedin").value = s.linkedin || "";
    $("#cfgX").value = s.x || "";
    $("#cfgFacebook").value = s.facebook || "";
    $("#cfgTiktok").value = s.tiktok || "";
    $("#cfgYoutube").value = s.youtube || "";
  }

  function renderSecurityMeta() {
    if (state.admin.updatedAt) {
      $("#securityMeta").textContent = "Current username: " + state.admin.username + ". Last updated " + fmtDate(state.admin.updatedAt) + ". Changing your password signs out all other active sessions.";
    }
  }

  // Project Editor
  function updateProjPreview(url) {
    var box = $("#projImagePreview");
    var img = $("img", box);
    var safe = safeImageUrl(url);
    if (safe) {
      img.src = safe;
      box.hidden = false;
    } else {
      img.removeAttribute("src");
      box.hidden = true;
    }
  }

  function openProjectEditor(proj) {
    $("#projectModalTitle").textContent = proj ? "Edit Project" : "Add Project";
    $("#projId").value = proj ? proj.id : "";
    $("#projTitle").value = proj ? proj.title : "";
    $("#projCategory").value = proj ? proj.category : "web";
    var fallbackDate = proj && proj.year && /^\d{4}$/.test(proj.year) ? proj.year + "-01-01" : todayIso();
    $("#projDate").value = proj ? (proj.date || fallbackDate) : todayIso();
    $("#projTags").value = proj && proj.tags ? proj.tags.join(", ") : "";
    $("#projSummary").value = proj ? (proj.summary || "") : "";
    $("#projUrl").value = proj ? (proj.url || "") : "";
    $("#projImage").value = proj ? (proj.image || "") : "";
    updateProjPreview($("#projImage").value);
    openModal("projectModal");
  }

  // Article Editor (Visual Rich Text)
  function hideLinkBar() {
    $("#editorLinkBar").hidden = true;
    $("#editorLinkUrl").value = "";
    savedRange = null;
  }

  function openArticleEditor(art) {
    $("#articleModalTitle").textContent = art ? "Edit Article" : "Write Article";
    $("#artId").value = art ? art.id : "";
    $("#artTitle").value = art ? art.title : "";
    $("#artSlug").value = art ? art.slug : "";
    $("#artCategory").value = art ? art.category : "Marketing";
    $("#artDate").value = art ? (art.date || "") : todayIso();
    $("#artExcerpt").value = art ? (art.excerpt || "") : "";
    hideLinkBar();
    var editor = $("#artEditor");
    setEditorContent(editor, art ? art.content : "");
    openModal("articleModal");
  }

  function uploadFile(file) {
    if (!file) return Promise.reject(new Error("No file selected."));
    if (file.size > 8 * 1024 * 1024) {
      return Promise.reject(new Error(file.name + " exceeds 8 MB limit."));
    }
    return file.arrayBuffer().then(function (buf) {
      return api("/api/admin/upload", {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-Upload-Name": encodeURIComponent(file.name)
        },
        body: buf
      });
    });
  }

  function saveCurrentSelection() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    var editor = $("#artEditor");
    var range = sel.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return null;
    return range.cloneRange();
  }

  function restoreSelection(range) {
    if (!range) return;
    var sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function applyEditorFormat(fmt) {
    var editor = $("#artEditor");
    if (fmt === "link") {
      savedRange = saveCurrentSelection();
      var bar = $("#editorLinkBar");
      bar.hidden = false;
      $("#editorLinkUrl").value = "https://";
      $("#editorLinkUrl").focus();
      return;
    }
    hideLinkBar();
    editor.focus();
    if (fmt === "h2" || fmt === "h3" || fmt === "p") {
      document.execCommand("formatBlock", false, fmt);
    } else if (fmt === "bold") {
      document.execCommand("bold", false, null);
    } else if (fmt === "italic") {
      document.execCommand("italic", false, null);
    } else if (fmt === "ul") {
      document.execCommand("insertUnorderedList", false, null);
    } else if (fmt === "clear") {
      document.execCommand("removeFormat", false, null);
      document.execCommand("formatBlock", false, "p");
    }
  }

  // Event Binding
  function init() {
    // Password visibility toggles
    $$("[data-toggle-pw]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var input = $("#" + btn.getAttribute("data-toggle-pw"));
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "Hide" : "Show";
      });
    });

    // Check auth initialization
    api("/api/admin/auth-status")
      .then(function (data) {
        showAuthScreen(data.initialized, data.defaultUsername);
      })
      .catch(function (err) {
        $("#authLoading").textContent = "Unable to connect to the server: " + err.message;
      });

    // First-run setup submit
    $("#setupForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var errEl = $("#setupError");
      var btn = $("#setupSubmit");
      errEl.hidden = true;
      btn.disabled = true;

      api("/api/admin/setup", {
        method: "POST",
        json: {
          username: $("#setupUsername").value.trim(),
          password: $("#setupPassword").value,
          confirmPassword: $("#setupConfirm").value
        }
      }).then(function (data) {
        authToken = data.token;
        $("#setupPassword").value = "";
        $("#setupConfirm").value = "";
        toast("Admin account ready.", "success");
        return enterAdmin();
      }).catch(function (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }).then(function () {
        btn.disabled = false;
      });
    });

    // Sign in submit
    $("#loginForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var errEl = $("#loginError");
      var btn = $("#loginSubmit");
      errEl.hidden = true;
      btn.disabled = true;

      api("/api/admin/login", {
        method: "POST",
        json: {
          username: $("#loginUsername").value.trim(),
          password: $("#loginPassword").value
        }
      }).then(function (data) {
        authToken = data.token;
        $("#loginPassword").value = "";
        return enterAdmin();
      }).catch(function (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }).then(function () {
        btn.disabled = false;
      });
    });

    // Logout
    $("#logoutBtn").addEventListener("click", function () {
      api("/api/admin/logout", { method: "POST" }).catch(function () {}).then(function () {
        authToken = null;
        showAuthScreen(true, state.admin.username);
        toast("Signed out.");
      });
    });

    // Sidebar navigation & mobile drawer
    $$("#sidebarNav .nav-btn").forEach(function (b) {
      b.addEventListener("click", function () { setView(b.getAttribute("data-view")); });
    });
    $$("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () { setView(b.getAttribute("data-goto")); });
    });
    $("#menuBtn").addEventListener("click", function () {
      $("#sidebar").classList.add("is-open");
      $("#sidebarBackdrop").classList.add("is-open");
    });
    $("#sidebarClose").addEventListener("click", closeSidebar);
    $("#sidebarBackdrop").addEventListener("click", closeSidebar);

    // Quick header actions
    $("#quickNewProjectBtn").addEventListener("click", function () { setView("projects"); openProjectEditor(null); });
    $("#newProjectBtn").addEventListener("click", function () { openProjectEditor(null); });
    $("#newArticleBtn").addEventListener("click", function () { openArticleEditor(null); });

    // Modal close buttons & backdrop click
    $$("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () { closeModal(btn.getAttribute("data-close-modal")); });
    });
    $$(".modal-backdrop").forEach(function (bg) {
      bg.addEventListener("click", function (e) { if (e.target === bg) bg.hidden = true; });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        $$(".modal-backdrop").forEach(function (bg) { bg.hidden = true; });
        closeSidebar();
      }
    });

    $("#confirmOkBtn").addEventListener("click", function () {
      var fn = state.confirmAction;
      state.confirmAction = null;
      closeModal("confirmModal");
      if (typeof fn === "function") fn();
    });

    // Project form & image upload
    $("#projImage").addEventListener("input", function (e) { updateProjPreview(e.target.value); });
    $("#projUploadBtn").addEventListener("click", function () { $("#projImageFile").click(); });
    $("#projImageFile").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      $("#projUploadBtn").disabled = true;
      $("#projUploadBtn").textContent = "Uploading…";
      uploadFile(file).then(function (rec) {
        $("#projImage").value = rec.url;
        updateProjPreview(rec.url);
        toast("Image uploaded.", "success");
        return loadOverview();
      }).catch(function (err) {
        toast(err.message, "error");
      }).then(function () {
        $("#projUploadBtn").disabled = false;
        $("#projUploadBtn").textContent = "Upload";
      });
    });

    $("#projRemoveImgBtn").addEventListener("click", function () {
      $("#projImage").value = "";
      updateProjPreview("");
    });

    $("#projectForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var id = $("#projId").value;
      var dateVal = $("#projDate").value;
      var payload = {
        title: $("#projTitle").value.trim(),
        category: $("#projCategory").value,
        date: dateVal,
        year: dateVal ? dateVal.slice(0, 4) : "",
        tags: $("#projTags").value.trim(),
        summary: $("#projSummary").value.trim(),
        url: $("#projUrl").value.trim(),
        image: $("#projImage").value.trim()
      };
      var btn = $("#projSaveBtn");
      btn.disabled = true;
      api(id ? "/api/admin/projects/" + encodeURIComponent(id) : "/api/admin/projects", {
        method: id ? "PUT" : "POST",
        json: payload
      }).then(function () {
        closeModal("projectModal");
        toast(id ? "Project updated." : "Project published.", "success");
        return loadOverview();
      }).catch(function (err) {
        toast(err.message, "error");
      }).then(function () {
        btn.disabled = false;
      });
    });

    // Visual article editor toolbar, paste cleanup, inline link bar & submit
    $$(".editor-bar button").forEach(function (btn) {
      btn.addEventListener("mousedown", function (e) {
        if (btn.getAttribute("data-fmt") !== "link") e.preventDefault();
      });
      btn.addEventListener("click", function () {
        applyEditorFormat(btn.getAttribute("data-fmt"));
      });
    });

    $("#editorLinkCancel").addEventListener("click", function () {
      var prev = savedRange;
      hideLinkBar();
      $("#artEditor").focus();
      restoreSelection(prev);
    });

    $("#editorLinkApply").addEventListener("click", function () {
      var href = safeEditorHref($("#editorLinkUrl").value);
      if (!href) {
        toast("Enter a valid https://, http://, or mailto: link.", "error");
        $("#editorLinkUrl").focus();
        return;
      }
      var prev = savedRange;
      hideLinkBar();
      var editor = $("#artEditor");
      editor.focus();
      restoreSelection(prev);
      var sel = window.getSelection();
      if (sel && sel.isCollapsed) {
        var a = document.createElement("a");
        a.setAttribute("href", href);
        if (/^https?:/i.test(href)) {
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener noreferrer");
        }
        a.textContent = href.replace(/^https?:\/\//i, "");
        if (sel.rangeCount) {
          var r = sel.getRangeAt(0);
          r.insertNode(a);
          r.setStartAfter(a);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        }
      } else {
        document.execCommand("createLink", false, href);
      }
    });

    $("#editorLinkUrl").addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        $("#editorLinkApply").click();
      } else if (e.key === "Escape") {
        e.preventDefault();
        $("#editorLinkCancel").click();
      }
    });

    // Paste as clean plain text so articles never pick up messy external styles/HTML
    $("#artEditor").addEventListener("paste", function (e) {
      e.preventDefault();
      var text = (e.clipboardData || window.clipboardData).getData("text/plain");
      if (text) document.execCommand("insertText", false, text);
    });

    $("#articleForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var id = $("#artId").value;
      var editor = $("#artEditor");
      var plainText = (editor.textContent || "").trim();
      if (!plainText) {
        toast("Please write your article content before publishing.", "error");
        editor.focus();
        return;
      }
      var payload = {
        title: $("#artTitle").value.trim(),
        slug: $("#artSlug").value.trim(),
        category: $("#artCategory").value,
        date: $("#artDate").value,
        excerpt: $("#artExcerpt").value.trim(),
        content: serializeEditorContent(editor)
      };
      var btn = $("#artSaveBtn");
      btn.disabled = true;
      api(id ? "/api/admin/insights/" + encodeURIComponent(id) : "/api/admin/insights", {
        method: id ? "PUT" : "POST",
        json: payload
      }).then(function () {
        closeModal("articleModal");
        toast(id ? "Article updated." : "Article published.", "success");
        return loadOverview();
      }).catch(function (err) {
        toast(err.message, "error");
      }).then(function () {
        btn.disabled = false;
      });
    });

    // Enquiry filters
    $$("#enquiryFilters .pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        state.enqFilter = pill.getAttribute("data-enq-filter");
        $$("#enquiryFilters .pill").forEach(function (p) { p.classList.toggle("is-active", p === pill); });
        renderEnquiries();
      });
    });

    // Site settings submit
    $("#settingsForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("#saveSettingsBtn");
      btn.disabled = true;
      api("/api/admin/config", {
        method: "PUT",
        json: {
          email: $("#cfgEmail").value.trim(),
          whatsapp: $("#cfgWhatsapp").value.trim(),
          social: {
            instagram: $("#cfgInstagram").value.trim(),
            linkedin: $("#cfgLinkedin").value.trim(),
            x: $("#cfgX").value.trim(),
            facebook: $("#cfgFacebook").value.trim(),
            tiktok: $("#cfgTiktok").value.trim(),
            youtube: $("#cfgYoutube").value.trim()
          }
        }
      }).then(function () {
        toast("Site settings saved and live.", "success");
        return loadOverview();
      }).catch(function (err) {
        toast(err.message, "error");
      }).then(function () {
        btn.disabled = false;
      });
    });

    // Change password / username submit
    $("#securityForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("#saveSecurityBtn");
      btn.disabled = true;
      api("/api/admin/change-password", {
        method: "POST",
        json: {
          currentPassword: $("#secCurrentPw").value,
          newUsername: $("#secNewUsername").value.trim(),
          newPassword: $("#secNewPw").value,
          confirmPassword: $("#secConfirmPw").value
        }
      }).then(function (data) {
        authToken = data.token;
        $("#secCurrentPw").value = "";
        $("#secNewUsername").value = "";
        $("#secNewPw").value = "";
        $("#secConfirmPw").value = "";
        toast("Admin credentials updated.", "success");
        return loadOverview();
      }).catch(function (err) {
        toast(err.message, "error");
      }).then(function () {
        btn.disabled = false;
      });
    });
  }

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
})();
