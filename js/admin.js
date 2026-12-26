/* Hapcent Studios: authenticated content management */
(function () {
  "use strict";
  var app = document.getElementById("adminApp");
  if (!app) return;

  var loginPanel = document.getElementById("adminLoginPanel");
  var workspace = document.getElementById("adminWorkspace");
  var loginForm = document.getElementById("adminLoginForm");
  var editor = document.getElementById("adminEditor");
  var itemsNode = document.getElementById("adminItems");
  var editorStatus = document.getElementById("adminEditorStatus");
  var type = new URLSearchParams(location.search).get("section") === "insights" ? "insights" : "projects";
  var items = [];
  var selected = null;
  var categories = {
    projects: [["marketing", "Digital Marketing"], ["brand", "Brand & Design"], ["motion", "Motion & Video"], ["photo", "Photography"], ["web", "Web & Technology"]],
    insights: [["Marketing", "Marketing"], ["Brand & Design", "Brand & Design"], ["Web & Technology", "Web & Technology"], ["Business Growth", "Business Growth"]]
  };
  var fields = {
    projects: [
      ["title", "Project title", "text", true],
      ["category", "Category", "select", true],
      ["tags", "Tags (comma-separated)", "text", false],
      ["year", "Year", "text", false],
      ["summary", "Summary", "textarea", false],
      ["image", "Project image (upload below, or paste an image link)", "text", false],
      ["url", "Project link (optional)", "text", false]
    ],
    insights: [
      ["title", "Article title", "text", true],
      ["slug", "URL slug", "text", true],
      ["category", "Category", "select", true],
      ["date", "Publication date", "date", true],
      ["read_time", "Reading time", "text", false],
      ["excerpt", "Short summary", "textarea", false],
      ["image", "Article image (upload below, or paste an image link)", "text", false],
      ["content", "Article text (separate paragraphs with blank lines)", "textarea", true]
    ]
  };

  function request(url, options) {
    return fetch(url, Object.assign({ credentials: "same-origin", headers: { "Content-Type": "application/json" } }, options || {}))
      .catch(function () {
        throw new Error(location.protocol === "file:"
          ? "This page was opened as a file on your computer, so it cannot sign in. Open it from your website address instead (for example https://yourdomain.com/admin)."
          : "Cannot connect right now. Check your connection and try again.");
      })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (body) {
          if (!response.ok) {
            var missing = response.status === 404 || response.status === 405 || response.status === 501;
            var failure = new Error(body.error || (missing
              ? "Sign-in is not available right now. Please try again later."
              : "The request could not be completed."));
            failure.status = response.status;
            throw failure;
          }
          return body;
        });
      });
  }

  function busy(button, on) {
    button.classList.toggle("is-loading", on);
    button.setAttribute("aria-busy", on ? "true" : "false");
    button.disabled = on;
  }
  function clearNode(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function status(node, message, error) {
    node.textContent = message || "";
    node.classList.toggle("is-error", !!error);
    node.classList.toggle("is-success", !!message && !error);
  }

  function showWorkspace(isSignedIn) {
    loginPanel.hidden = isSignedIn;
    workspace.hidden = !isSignedIn;
    if (!isSignedIn) {
      document.getElementById("adminUsername").focus();
      return;
    }
    updateTypeButtons();
    loadItems();
  }

  function updateTypeButtons() {
    document.querySelectorAll("[data-admin-type]").forEach(function (button) {
      var active = button.getAttribute("data-admin-type") === type;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.getElementById("adminEditorTitle").textContent = selected
      ? "Edit " + (type === "projects" ? "work project" : "insight")
      : "Add " + (type === "projects" ? "work project" : "insight");
    document.getElementById("adminItemsTitle").textContent = type === "projects" ? "Work projects" : "Insights";
  }

  function handleFailure(error) {
    if (error.status === 401) {
      showWorkspace(false);
      status(document.getElementById("adminLoginStatus"), "Your session has ended. Please sign in again.", true);
      return;
    }
    status(editorStatus, error.message, true);
  }

  function loadItems(message) {
    status(editorStatus, "Loading content...");
    request("/api/admin/content?type=" + encodeURIComponent(type))
      .then(function (result) {
        items = result.items || [];
        status(editorStatus, message || "");
        renderItems();
        renderEditor(selected);
      })
      .catch(handleFailure);
  }

  function publicLink(item) {
    if (!item.is_published) return "";
    return type === "projects" ? "work.html" : "article.html?slug=" + encodeURIComponent(item.slug);
  }

  function payloadFrom(item, published) {
    var payload = {};
    fields[type].forEach(function (definition) {
      var value = item[definition[0]];
      payload[definition[0]] = value === undefined || value === null ? (definition[0] === "tags" ? [] : "") : value;
    });
    payload.is_published = published;
    return payload;
  }

  function setPublished(item, published) {
    status(editorStatus, published ? "Publishing..." : "Unpublishing...");
    request("/api/admin/content?type=" + encodeURIComponent(type) + "&id=" + encodeURIComponent(item.id), {
      method: "PATCH", body: JSON.stringify(payloadFrom(item, published))
    }).then(function () {
      if (selected && selected.id === item.id) selected = null;
      loadItems(published ? "Published on the website." : "Moved back to drafts.");
    }).catch(handleFailure);
  }

  function removeItem(item) {
    if (!window.confirm("Delete this content permanently?")) return;
    request("/api/admin/content?type=" + encodeURIComponent(type) + "&id=" + encodeURIComponent(item.id), { method: "DELETE" })
      .then(function () {
        if (selected && selected.id === item.id) selected = null;
        updateTypeButtons();
        loadItems("Content deleted.");
      })
      .catch(handleFailure);
  }

  function editItem(item) {
    selected = item;
    updateTypeButtons();
    renderEditor(selected);
    var heading = document.getElementById("adminEditorTitle");
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  }

  function renderItems() {
    clearNode(itemsNode);
    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "admin-intro";
      empty.textContent = "No " + (type === "projects" ? "work projects" : "insights") + " yet.";
      itemsNode.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "admin-item";
      row.style.setProperty("--i", String(Math.min(items.indexOf(item), 8)));
      var info = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = item.title;
      var publication = document.createElement("span");
      publication.className = "admin-item-state";
      publication.textContent = item.is_published ? "Published" : "Draft";
      info.append(title, publication);
      var actions = document.createElement("div");
      actions.className = "admin-item-actions";
      function action(label, handler, extra) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-ghost-dark btn-sm" + (extra ? " " + extra : "");
        button.textContent = label;
        button.addEventListener("click", handler);
        actions.appendChild(button);
      }
      action("Edit", function () { editItem(item); });
      action(item.is_published ? "Unpublish" : "Publish", function () { setPublished(item, !item.is_published); });
      var link = publicLink(item);
      if (link) {
        var view = document.createElement("a");
        view.className = "btn btn-ghost-dark btn-sm";
        view.href = link;
        view.target = "_blank";
        view.rel = "noopener";
        view.textContent = "View";
        actions.appendChild(view);
      }
      action("Delete", function () { removeItem(item); }, "admin-delete");
      row.append(info, actions);
      itemsNode.appendChild(row);
    });
  }

  function makeField(definition, value) {
    var name = definition[0];
    var label = document.createElement("label");
    label.className = "field";
    var caption = document.createElement("span");
    caption.textContent = definition[1];
    var input;
    if (definition[2] === "select") {
      input = document.createElement("select");
      input.className = "input";
      categories[type].forEach(function (option) {
        var choice = document.createElement("option");
        choice.value = option[0];
        choice.textContent = option[1];
        input.appendChild(choice);
      });
    } else {
      input = document.createElement(definition[2] === "textarea" ? "textarea" : "input");
      input.className = "input";
      if (definition[2] !== "textarea") input.type = definition[2];
      if (name === "content") input.rows = 12;
      if (name === "summary" || name === "excerpt") input.rows = 4;
    }
    input.name = name;
    input.required = definition[3];
    if (value !== undefined && value !== null) input.value = value;
    label.append(caption, input);
    return input;
  }

  function normaliseLink(value) {
    var link = String(value || "").trim();
    if (!link || /^[a-z][a-z0-9+.-]*:/i.test(link) || link.charAt(0) === "/" || link.charAt(0) === "#") return link;
    if (/^www\./i.test(link) || (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(link) && !/\.(html?|php)(\?|#|$)/i.test(link))) return "https://" + link;
    return link;
  }

  /* Shrinks a chosen photo in the browser (max 1600 px) so uploads are quick and pages stay fast. */
  function prepareImage(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) return reject(new Error("Choose a JPG, PNG, WebP or GIF image."));
      if (file.size > 25 * 1024 * 1024) return reject(new Error("That image is too large. Choose one under 25 MB."));
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("That file could not be read.")); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          var context = canvas.getContext("2d");
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(img, 0, 0, canvas.width, canvas.height);
          var quality = 0.85, data = canvas.toDataURL("image/jpeg", quality);
          while (data.length > 1600000 && quality > 0.4) { quality -= 0.15; data = canvas.toDataURL("image/jpeg", quality); }
          resolve(data);
        };
        img.onerror = function () { reject(new Error("That file could not be read as an image.")); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function makeUploader(input) {
    var box = document.createElement("div");
    box.className = "admin-upload";
    var preview = document.createElement("img");
    preview.className = "admin-upload-preview";
    preview.alt = "";
    var controls = document.createElement("div");
    controls.className = "admin-upload-controls";
    var file = document.createElement("input");
    file.type = "file";
    file.accept = "image/jpeg,image/png,image/webp,image/gif";
    file.hidden = true;
    var choose = document.createElement("button");
    choose.type = "button";
    choose.className = "btn btn-ghost-dark btn-sm";
    var clear = document.createElement("button");
    clear.type = "button";
    clear.className = "btn btn-ghost-dark btn-sm";
    clear.textContent = "Remove image";
    var note = document.createElement("span");
    note.className = "admin-upload-note";
    note.setAttribute("role", "status");
    controls.append(choose, clear, file, note);
    box.append(preview, controls);

    function refresh() {
      var value = input.value.trim();
      preview.hidden = !value;
      clear.hidden = !value;
      choose.textContent = value ? "Replace image" : "Upload image";
      if (value) preview.src = value;
    }
    choose.addEventListener("click", function () { file.click(); });
    clear.addEventListener("click", function () { input.value = ""; note.textContent = ""; refresh(); });
    input.addEventListener("input", refresh);
    file.addEventListener("change", function () {
      var chosen = file.files && file.files[0];
      if (!chosen) return;
      note.textContent = "Uploading...";
      note.classList.remove("is-error");
      choose.classList.add("is-loading");
      choose.disabled = true;
      prepareImage(chosen).then(function (data) {
        return request("/api/admin/upload", { method: "POST", body: JSON.stringify({ data: data, name: chosen.name }) });
      }).then(function (result) {
        input.value = result.url;
        note.textContent = "Image uploaded.";
        refresh();
      }).catch(function (error) {
        note.textContent = error.message;
        note.classList.add("is-error");
        if (error.status === 401) handleFailure(error);
      }).then(function () { choose.classList.remove("is-loading"); choose.disabled = false; file.value = ""; });
    });
    refresh();
    return box;
  }

  function makeSlug(value) {
    return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function renderEditor(item) {
    clearNode(editor);
    var form = document.createElement("form");
    form.id = "adminContentForm";
    fields[type].forEach(function (definition) {
      var value = item && item[definition[0]];
      if (type === "projects" && definition[0] === "tags") value = (value || []).join(", ");
      if (type === "insights" && definition[0] === "date" && !value) value = new Date().toISOString().slice(0, 10);
      if (definition[0] === "category" && !value) value = categories[type][0][0];
      var input = makeField(definition, value);
      if (type === "insights" && definition[0] === "slug") {
        if (item && item.slug) input.dataset.edited = "true";
        input.addEventListener("input", function () { input.dataset.edited = "true"; });
      }
      if (type === "insights" && definition[0] === "title") {
        input.addEventListener("input", function () {
          var slug = form.elements.slug;
          if (!slug.dataset.edited) slug.value = makeSlug(input.value);
        });
      }
      form.appendChild(input.parentNode);
      if (definition[0] === "image") form.appendChild(makeUploader(input));
    });
    var publishLabel = document.createElement("label");
    publishLabel.className = "admin-publish";
    var published = document.createElement("input");
    published.type = "checkbox";
    published.name = "is_published";
    published.checked = item ? !!item.is_published : true;
    var publishText = document.createElement("span");
    publishText.textContent = "Publish on the website";
    publishLabel.append(published, publishText);
    form.appendChild(publishLabel);
    var actions = document.createElement("div");
    actions.className = "admin-form-actions";
    var save = document.createElement("button");
    save.className = "btn btn-primary";
    save.type = "submit";
    save.textContent = item ? "Save changes" : "Add content";
    actions.appendChild(save);
    if (item) {
      var cancel = document.createElement("button");
      cancel.className = "btn btn-ghost-dark";
      cancel.type = "button";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", function () { selected = null; updateTypeButtons(); renderEditor(null); });
      var remove = document.createElement("button");
      remove.className = "btn btn-ghost-dark admin-delete";
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", function () { removeItem(item); });
      actions.append(cancel, remove);
    }
    form.appendChild(actions);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(form);
      var payload = {};
      fields[type].forEach(function (definition) { payload[definition[0]] = data.get(definition[0]) || ""; });
      payload.is_published = published.checked;
      if (type === "projects") payload.url = normaliseLink(payload.url);
      if (type === "projects") payload.tags = String(payload.tags).split(",").map(function (tag) { return tag.trim(); }).filter(Boolean);
      busy(save, true);
      status(editorStatus, "Saving...");
      request("/api/admin/content?type=" + encodeURIComponent(type) + (item ? "&id=" + encodeURIComponent(item.id) : ""), {
        method: item ? "PATCH" : "POST", body: JSON.stringify(payload)
      }).then(function () {
        selected = null;
        updateTypeButtons();
        loadItems(published.checked ? "Saved and live on the website." : "Saved as a draft.");
      }).catch(function (error) {
        busy(save, false);
        if (error.status === 401) handleFailure(error); else status(editorStatus, error.message, true);
      });
    });
    editor.appendChild(form);
  }

  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var button = loginForm.querySelector('button[type="submit"]');
    busy(button, true);
    status(document.getElementById("adminLoginStatus"), "Signing in...");
    request("/api/auth/login", { method: "POST", body: JSON.stringify({
      username: loginForm.elements.username.value,
      password: loginForm.elements.password.value
    }) }).then(function (result) {
      loginForm.reset();
      status(document.getElementById("adminLoginStatus"), "");
      showWorkspace(true);
    }).catch(function (error) {
      status(document.getElementById("adminLoginStatus"), error.message, true);
    }).then(function () { busy(button, false); });
  });

  document.getElementById("adminNew").addEventListener("click", function () {
    selected = null;
    status(editorStatus, "");
    updateTypeButtons();
    renderEditor(null);
    var first = editor.querySelector("input, select, textarea");
    if (first) first.focus();
  });

  document.getElementById("adminLogout").addEventListener("click", function () {
    request("/api/auth/logout", { method: "POST", body: "{}" })
      .then(function () { showWorkspace(false); })
      .catch(function (error) { status(editorStatus, error.message, true); });
  });

  document.querySelectorAll("[data-admin-type]").forEach(function (button) {
    button.addEventListener("click", function () {
      type = button.getAttribute("data-admin-type");
      selected = null;
      updateTypeButtons();
      loadItems();
    });
  });

  document.getElementById("adminPasswordForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.currentTarget;
    var submit = form.querySelector('button[type="submit"]');
    busy(submit, true);
    request("/api/auth/password", { method: "PATCH", body: JSON.stringify({ current: form.elements.current.value, password: form.elements.password.value }) })
      .then(function () {
        form.reset();
        status(document.getElementById("adminPasswordStatus"), "Password changed.");
      })
      .catch(function (error) { status(document.getElementById("adminPasswordStatus"), error.message, true); })
      .then(function () { form.dispatchEvent(new Event("reset")); });
  });

  /* Show/hide buttons and the live password checklist */
  document.querySelectorAll("[data-pw-toggle]").forEach(function (button) {
    button.addEventListener("click", function () {
      var field = document.getElementById(button.getAttribute("data-pw-toggle"));
      var show = field.type === "password";
      field.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-pressed", show ? "true" : "false");
    });
  });

  function watchRules(formId, newId, confirmId) {
    var form = document.getElementById(formId);
    var list = form.querySelector("[data-pw-rules]");
    var next = document.getElementById(newId);
    var again = confirmId ? document.getElementById(confirmId) : null;
    var submit = form.querySelector('button[type="submit"]');
    function check() {
      var value = next.value;
      var lower = value.toLowerCase();
      var kinds = (/[a-z]/.test(value) ? 1 : 0) + (/[A-Z]/.test(value) ? 1 : 0) + (/\d/.test(value) ? 1 : 0) + (/[^a-zA-Z\d]/.test(value) ? 1 : 0);
      var results = {
        length: value.length >= 12,
        mix: kinds >= 2,
        name: !!value && lower.indexOf("hapcent") < 0,
        match: !!again && !!value && value === again.value
      };
      var all = true;
      list.querySelectorAll("[data-rule]").forEach(function (item) {
        var ok = results[item.getAttribute("data-rule")];
        item.classList.toggle("is-ok", ok);
        if (!ok) all = false;
      });
      submit.disabled = !all;
    }
    next.addEventListener("input", check);
    if (again) again.addEventListener("input", check);
    form.addEventListener("reset", function () { setTimeout(check, 0); });
    check();
  }
  watchRules("adminPasswordForm", "newAdminPassword");

  /* The admin always opens on the sign-in page. Any earlier session is ended first,
     so nobody lands in the admin panel without typing the password. */
  function startAtSignIn() {
    showWorkspace(false);
    request("/api/auth/logout", { method: "POST", body: "{}" }).catch(function () {});
  }
  startAtSignIn();
  window.addEventListener("pageshow", function (event) { if (event.persisted) startAtSignIn(); });
})();
