/* Hapcent Studios: main.js (vanilla, no dependencies) */
(function () {
  "use strict";
  function clearNode(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  var CFG = window.HAPCENT_CONFIG || {};
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  function ready(fn) { if (document.readyState !== "loading") fn(); else document.addEventListener("DOMContentLoaded", fn); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k]; else if (k === "html") el.innerHTML = attrs[k]; else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  var waDigits = String(CFG.whatsapp || "").replace(/\D/g, "");
  function has(key) {
    if (key === "email") return !!CFG.email;
    if (key === "whatsapp") return !!waDigits;
    if (key === "social") return Object.keys(CFG.social || {}).some(function (k) { return CFG.social[k]; });
    if (key.indexOf("social.") === 0) return !!(CFG.social || {})[key.slice(7)];
    return false;
  }

  // hide any photo that fails to load so the gradient placeholder shows instead of broken-image icons
  document.addEventListener("error", function (e) { if (e.target && e.target.tagName === "IMG") e.target.classList.add("img-failed"); }, true);

  /* Config-driven contact details */
  function initConfig() {
    $$("[data-whatsapp]").forEach(function (el) {
      if (!waDigits) { el.hidden = true; return; }
      var msg = el.getAttribute("data-wa-text") || "Hi Hapcent Studios, I'd like to discuss a project.";
      el.href = "https://wa.me/" + waDigits + "?text=" + encodeURIComponent(msg);
      el.target = "_blank"; el.rel = "noopener"; el.hidden = false;
    });
    $$("[data-email]").forEach(function (el) {
      if (!CFG.email) return;
      el.textContent = CFG.email; el.href = "mailto:" + CFG.email;
    });
    $$("[data-social]").forEach(function (el) {
      var u = (CFG.social || {})[el.getAttribute("data-social")];
      if (u) { el.href = u; el.target = "_blank"; el.rel = "noopener"; }
    });
    $$("[data-needs]").forEach(function (el) { if (!has(el.getAttribute("data-needs"))) el.hidden = true; });
    $$("[data-needs-any]").forEach(function (el) {
      var ok = el.getAttribute("data-needs-any").split(",").some(function (k) { return has(k.trim()); });
      if (!ok) el.hidden = true;
    });
  }

  /* Header and back-to-top */
  function initScrollEffects() {
    var hd = $("#siteHeader"), topLink = $(".to-top");
    var ticking = false, previousY = window.pageYOffset || document.documentElement.scrollTop;
    var direction = 0, directionTravel = 0;
    function update() {
      var y = window.pageYOffset || document.documentElement.scrollTop;
      var delta = y - previousY, nextDirection = delta > 0 ? 1 : delta < 0 ? -1 : 0;
      if (hd) hd.classList.toggle("is-scrolled", y > 12);
      if (hd) {
        var dr = $("#drawer"), protectedFocus = hd.contains(document.activeElement);
        if (y <= 120 || (dr && dr.classList.contains("is-open")) || protectedFocus) {
          hd.classList.remove("is-hidden");
          directionTravel = 0;
        } else if (nextDirection) {
          if (nextDirection !== direction) directionTravel = 0;
          directionTravel += Math.abs(delta);
          if (directionTravel > 8) {
            hd.classList.toggle("is-hidden", nextDirection > 0);
            directionTravel = 0;
          }
        }
      }
      if (nextDirection) direction = nextDirection;
      previousY = y;
      if (topLink) {
        var visible = y > 520;
        topLink.classList.toggle("is-visible", visible);
        topLink.setAttribute("aria-hidden", visible ? "false" : "true");
        topLink.tabIndex = visible ? 0 : -1;
      }
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    window.addEventListener("resize", update);
    update();
    if (topLink) topLink.addEventListener("click", function (e) {
      e.preventDefault();
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    });
  }

  /* Drawer */
  function initDrawer() {
    var btn = $("#menuToggle"), dr = $("#drawer"), hd = $("#siteHeader"); if (!btn || !dr) return;
    function set(open) {
      dr.classList.toggle("is-open", open);
      dr.setAttribute("aria-hidden", open ? "false" : "true");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      document.body.classList.toggle("no-scroll", open);
      if (open && hd) hd.classList.remove("is-hidden");
      if (open) {
        var a = $("a", dr);
        if (a) setTimeout(function () { a.focus(); }, 60);
      }
    }
    btn.addEventListener("click", function () { set(!dr.classList.contains("is-open")); });
    $$("a", dr).forEach(function (a) { a.addEventListener("click", function () { set(false); }); });
    dr.addEventListener("click", function (e) { if (e.target === dr) set(false); });
    document.addEventListener("keydown", function (e) {
      if (!dr.classList.contains("is-open")) return;
      if (e.key === "Escape") { set(false); btn.focus(); return; }
      if (e.key !== "Tab") return;
      var focusable = $$("a[href],button:not([disabled])", dr).filter(function (el) {
        return !el.hidden && el.getClientRects().length > 0;
      });
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    window.addEventListener("resize", function () { if (window.innerWidth > 1100 && dr.classList.contains("is-open")) set(false); });
    // header sits above the drawer so the toggle stays tappable
    if (hd) hd.style.zIndex = 100;
  }

  /* Reveal on scroll */
  function initReveal() {
    var items = $$("h1.reveal,h2.reveal,h3.reveal,.card.reveal,.eyebrow.reveal,.lead.reveal,.hero-actions.reveal,.jump.reveal,.svc-banner.reveal,.tl-media.reveal,.statement.reveal,.svc-detail-head>.reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) { items.forEach(function (i) { i.classList.add("is-in"); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach(function (i) { io.observe(i); });
  }

  /* Process step navigator */
  function initProcessTimeline() {
    var wrap = $(".process-layout"), steps = wrap ? $$("[data-process-step]", wrap) : [];
    var links = wrap ? $$("[data-process-link]", wrap) : [];
    if (!steps.length || !links.length) return;
    function activate(step) {
      steps.forEach(function (item, i) {
        var active = item === step;
        item.classList.toggle("is-active", active);
        links[i].classList.toggle("is-active", active);
        if (active) links[i].setAttribute("aria-current", "step");
        else links[i].removeAttribute("aria-current");
      });
    }
    activate(steps[0]);
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        var visible = entries.filter(function (entry) { return entry.isIntersecting; });
        if (!visible.length) return;
        visible.sort(function (a, b) {
          return Math.abs(a.boundingClientRect.top - window.innerHeight * .4) -
            Math.abs(b.boundingClientRect.top - window.innerHeight * .4);
        });
        activate(visible[0].target);
      }, { rootMargin: "-30% 0px -55% 0px", threshold: 0 });
      steps.forEach(function (step) { io.observe(step); });
    } else {
      var ticking = false;
      function update() {
        var marker = window.innerHeight * .4, active = steps[0];
        steps.forEach(function (step) {
          if (step.getBoundingClientRect().top <= marker) active = step;
        });
        activate(active);
        ticking = false;
      }
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
      }, { passive: true });
      update();
    }
  }

  /* Tabs (services and form switcher) */
  function initTabs() {
    $$("[data-tabs]").forEach(function (wrap) {
      var tabs = $$('[role="tab"]', wrap), panels = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });
      function activate(i, focus) {
        tabs.forEach(function (t, k) {
          var on = k === i; t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1;
          if (panels[k]) panels[k].hidden = !on;
        });
        if (focus) tabs[i].focus();
      }
      tabs.forEach(function (t, i) {
        t.addEventListener("click", function () { activate(i); });
        t.addEventListener("keydown", function (e) {
          var n = tabs.length, k = null;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") k = (i + 1) % n;
          else if (e.key === "ArrowLeft" || e.key === "ArrowUp") k = (i - 1 + n) % n;
          else if (e.key === "Home") k = 0; else if (e.key === "End") k = n - 1;
          if (k !== null) { e.preventDefault(); activate(k, true); }
        });
      });
      function fromHash() {
        var id = location.hash.slice(1), i = panels.findIndex(function (p) { return p && p.id === id; });
        if (i > -1) activate(i);
      }
      fromHash(); window.addEventListener("hashchange", fromHash);
    });
  }

  /* Accordion */
  function initAccordion() {
    $$("[data-acc] .acc-item").forEach(function (item) {
      var q = $(".acc-q", item);
      q.addEventListener("click", function () {
        var open = item.classList.toggle("is-open");
        q.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });
  }

  /* Home hero slideshow */
  function initHero() {
    var wrap = $(".hero-slides"); if (!wrap) return;
    var slides = $$("img", wrap), dots = $$(".hero-dots button"); if (slides.length < 2) return;
    var i = 0, timer = null;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    wrap.classList.add("is-init");
    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle("is-active", k === i); });
      dots.forEach(function (d, k) { d.setAttribute("aria-current", k === i ? "true" : "false"); });
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() { if (reduce || timer) return; timer = setInterval(function () { show(i + 1); }, 6500); }
    dots.forEach(function (d, k) { d.addEventListener("click", function () { show(k); stop(); start(); }); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
    show(0); start();
  }

  /* Work (portfolio) */
  var WORK_CATS = { marketing: "Digital Marketing", brand: "Brand & Design", motion: "Motion & Video", photo: "Photography", web: "Web & Technology" };
  function publicContent(type, fallback) {
    return fetch("/api/content?type=" + encodeURIComponent(type), { credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error("Content request failed with HTTP " + response.status);
        return response.json();
      })
      .then(function (result) {
        if (!Array.isArray(result.items)) throw new Error("Content response was invalid.");
        return { items: result.items, unavailable: false };
      })
      .catch(function (err) {
        if (window.console) console.error("[Hapcent] Could not load " + type + ":", err);
        return { items: fallback, unavailable: true };
      });
  }
  function safeContentUrl(value) {
    if (!value || /^\s*\/\//.test(value)) return "";
    try {
      var url = new URL(value, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? value : "";
    } catch (err) { return ""; }
  }
  function safeImageUrl(value) {
    return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(value || "") ? value : safeContentUrl(value);
  }
  function initWork() {
    var grid = $("#workGrid"); if (!grid) return;
    var filters = $("#workFilters"), empty = $("#workEmpty"), current = "all", data = [];
    clearNode(filters);
    publicContent("projects", window.HAPCENT_PROJECTS || []).then(function (result) {
      data = result.items;
      if (!data.length) {
        filters.hidden = true; empty.hidden = false;
        if (result.unavailable && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
          $("#workEmptyTitle").textContent = "Work is temporarily unavailable.";
          $("#workEmptyText").textContent = "Please check back soon.";
        }
        return;
      }
      filters.hidden = false;
      function render() {
        clearNode(grid);
        var list = data.filter(function (p) { return current === "all" || p.category === current; });
        list.forEach(function (p) {
          var image = safeImageUrl(p.image);
          var media = h("div", { "class": "proj-media" }, image ? [h("img", { src: image, alt: p.title, loading: "lazy", width: "800", height: "600" })] : []);
          var body = h("div", { "class": "proj-body" }, [
            h("p", { "class": "kicker", text: (WORK_CATS[p.category] || "") + (p.year ? " · " + p.year : "") }),
            h("h3", { text: p.title }), p.summary ? h("p", { text: p.summary }) : null,
            (p.tags && p.tags.length) ? h("ul", { "class": "tags" }, p.tags.map(function (t) { return h("li", { text: t }); })) : null
          ]);
          var url = safeContentUrl(p.url);
          var attrs = { "class": "proj", href: url };
          if (/^https?:\/\//i.test(url)) { attrs.target = "_blank"; attrs.rel = "noopener"; }
          grid.appendChild(h(url ? "a" : "article", url ? attrs : { "class": "proj" }, [media, body]));
        });
        empty.hidden = list.length > 0;
        if (!list.length) { $("#workEmptyTitle").textContent = "Nothing here yet."; $("#workEmptyText").textContent = "We haven't published a project in this category yet. Try another, or tell us what you need."; }
      }
      var cats = ["all"].concat(Object.keys(WORK_CATS).filter(function (k) { return data.some(function (p) { return p.category === k; }); }));
      cats.forEach(function (k) {
        var b = h("button", { type: "button", "class": "filter", "aria-pressed": k === "all" ? "true" : "false", text: k === "all" ? "All" : WORK_CATS[k] });
        b.addEventListener("click", function () {
          current = k; $$(".filter", filters).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); render();
        });
        filters.appendChild(b);
      });
      render();
    });
  }

  /* Insights */
  function fmtDate(d) { try { return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return d; } }
  function initInsights() {
    var grid = $("#postGrid"); if (!grid) return;
    var filters = $("#insightFilters"), empty = $("#postEmpty"), current = "all", data = [];
    clearNode(filters);
    publicContent("insights", window.HAPCENT_INSIGHTS || []).then(function (result) {
      data = result.items.map(function (item) {
        return Object.assign({}, item, { readTime: item.read_time || item.readTime || "" });
      });
      data.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
      if (!data.length) {
        filters.hidden = true; empty.hidden = false;
        if (result.unavailable && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
          empty.querySelector("h3").textContent = "Insights are temporarily unavailable.";
          empty.querySelector("p").textContent = "Please check back soon.";
        }
        return;
      }
      filters.hidden = false;
      function render() {
        clearNode(grid);
        data.filter(function (p) { return current === "all" || p.category === current; }).forEach(function (p) {
          var cover = safeImageUrl(p.image);
          grid.appendChild(h("a", { "class": "post", href: "article.html?slug=" + encodeURIComponent(p.slug) }, [cover ? h("div", { "class": "proj-media post-media" }, [h("img", { src: cover, alt: "", loading: "lazy", width: "800", height: "600" })]) : null, h("div", { "class": "post-body" }, [
            h("p", { "class": "kicker", text: p.category }), h("h3", { text: p.title }), h("p", { text: p.excerpt || "" }),
            h("p", { "class": "meta", text: fmtDate(p.date) + (p.readTime ? " · " + p.readTime : "") })
          ])]));
        });
        empty.hidden = grid.childElementCount > 0;
      }
      var cats = ["all"].concat(data.map(function (p) { return p.category; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
      cats.forEach(function (k) {
        var b = h("button", { type: "button", "class": "filter", "aria-pressed": k === "all" ? "true" : "false", text: k === "all" ? "All" : k });
        b.addEventListener("click", function () { current = k; $$(".filter", filters).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); render(); });
        filters.appendChild(b);
      });
      render();
    });
  }
  function initArticle() {
    var body = $("#artBody"); if (!body) return;
    var slug = new URLSearchParams(location.search).get("slug");
    publicContent("insights", window.HAPCENT_INSIGHTS || []).then(function (result) {
      var post = result.items.filter(function (item) { return item.slug === slug; })[0];
      if (!post) {
        $("#artTitle").textContent = result.unavailable ? "Article temporarily unavailable" : "Article not found";
        $("#artCat").textContent = "Insights"; body.hidden = true; $("#artMissing").hidden = false; return;
      }
      var readTime = post.read_time || post.readTime || "";
      document.title = post.title + " | Hapcent Studios";
      $("#artTitle").textContent = post.title; $("#artCat").textContent = post.category;
      $("#artMeta").textContent = fmtDate(post.date) + (readTime ? " · " + readTime : "");
      var art = $("#artImage"), pic = safeImageUrl(post.image);
      if (art && pic) { art.src = pic; art.alt = post.title; art.hidden = false; }
      clearNode(body);
      String(post.content || "").split(/\n\s*\n/).forEach(function (paragraph) {
        if (paragraph.trim()) body.appendChild(h("p", { text: paragraph.trim() }));
      });
    });
  }

  /* Sending enquiries */
  function sendEnquiry(p) {
    var ej = CFG.emailjs || {};
    if (ej.serviceId && ej.templateId && ej.publicKey) {
      return fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service_id: ej.serviceId, template_id: ej.templateId, user_id: ej.publicKey, template_params: p })
      }).then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t || ("HTTP " + r.status)); }); return "sent"; });
    }
    if (CFG.email) {
      window.location.href = "mailto:" + CFG.email + "?subject=" + encodeURIComponent(p.subject) + "&body=" + encodeURIComponent(p.summary);
      return Promise.resolve("mailto");
    }
    return Promise.reject(new Error("not-configured"));
  }
  function failMessage(err) {
    var alt = waDigits ? " You can also message us on WhatsApp." : (CFG.email ? " You can also email " + CFG.email + "." : "");
    return (err && err.message === "not-configured")
      ? "This form isn't connected to an inbox yet." + alt
      : "Sorry, something went wrong sending your enquiry. Please try again." + alt;
  }
  function handleEnquiryResult(result, status, done) {
    if (result === "mailto") {
      status.textContent = "Your email app should open with a draft. Send it there to complete your message.";
      status.hidden = false;
      return;
    }
    done();
  }
  function setErr(input, msg) {
    var field = input.closest(".field"), err = field && $(".field-error", field);
    input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg || "";
  }
  function clearOnInput(form) {
    form.addEventListener("input", function (e) { if (e.target.matches && e.target.matches(".input")) setErr(e.target, ""); });
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /* Multi-step project enquiry */
  function initWizard() {
    var form = $("#projectForm"); if (!form) return;
    var steps = $$(".step-panel", form), prog = $$(".wp li", form), cur = 0;
    var back = $("[data-back]", form), next = $("[data-next]", form), send = $("[data-send]", form), status = $("#formStatus");
    var waAlt = $("#waAlt"), announce = $("#stepAnnounce"), names = ["Services", "Project", "Budget", "Details"];
    clearOnInput(form);

    function values() {
      var f = form.elements;
      return {
        services: $$('input[name="services"]:checked', form).map(function (i) { return i.value; }),
        message: f.message.value.trim(), requirements: f.requirements.value.trim(), timeline: f.timeline.value,
        reference: f.reference.value.trim(), budget: ($('input[name="budget"]:checked', form) || {}).value || "",
        name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(),
        company: f.company.value.trim(), country: f.country.value.trim()
      };
    }
    function summaryText(v) {
      return ["New project enquiry", "",
        "Name: " + v.name, "Email: " + v.email, "Phone/WhatsApp: " + (v.phone || "-"), "Company: " + (v.company || "-"), "Country: " + (v.country || "-"), "",
        "Services: " + (v.services.join(", ") || "-"), "Budget: " + (v.budget || "-"), "Timeline: " + (v.timeline || "-"), "Existing link: " + (v.reference || "-"), "",
        "Project overview:", v.message, "", "Requirements:", v.requirements || "-"].join("\n");
    }
    function buildSummary() {
      var v = values(), box = $("#summary"); box.innerHTML = "";
      [["Services", v.services.join(", ")], ["Budget", v.budget], ["Timeline", v.timeline]].forEach(function (r) {
        var d = document.createElement("div"); var s = document.createElement("strong"); s.textContent = r[0] + ": "; d.appendChild(s); d.appendChild(document.createTextNode(r[1] || "-")); box.appendChild(d);
      });
    }
    function show(i, move) {
      cur = i;
      steps.forEach(function (s, k) { var on = k === i; s.classList.toggle("is-active", on); s.hidden = !on; });
      prog.forEach(function (p, k) { p.classList.toggle("is-active", k === i); p.classList.toggle("is-done", k < i); if (k === i) p.setAttribute("aria-current", "step"); else p.removeAttribute("aria-current"); });
      back.hidden = i === 0; next.hidden = i === steps.length - 1; send.hidden = i !== steps.length - 1;
      status.hidden = true;
      if (waAlt) waAlt.hidden = !(waDigits && i === steps.length - 1);
      if (i === steps.length - 1) buildSummary();
      announce.textContent = "Step " + (i + 1) + " of " + steps.length + ": " + names[i];
      if (move) {
        var t = $("[data-focus]", steps[i]); if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); }
        var top = form.getBoundingClientRect().top + window.pageYOffset - 110; window.scrollTo({ top: top, behavior: "smooth" });
      }
    }
    function validate(i) {
      var v = values(), f = form.elements, bad = null;
      if (i === 0) {
        var e0 = $('[data-error-for="services"]', form); e0.textContent = v.services.length ? "" : "Please select at least one service.";
        if (!v.services.length) bad = $('input[name="services"]', form);
      } else if (i === 1) {
        if (v.message.length < 15) { setErr(f.message, "Please tell us a little more about the project (a sentence or two)."); bad = bad || f.message; } else setErr(f.message, "");
        if (!v.timeline) { setErr(f.timeline, "Please choose a timeline."); bad = bad || f.timeline; } else setErr(f.timeline, "");
      } else if (i === 2) {
        var e2 = $('[data-error-for="budget"]', form); e2.textContent = v.budget ? "" : "Please choose a budget range.";
        if (!v.budget) bad = $('input[name="budget"]', form);
      } else if (i === 3) {
        if (v.name.length < 2) { setErr(f.name, "Please enter your name."); bad = bad || f.name; } else setErr(f.name, "");
        if (!EMAIL_RE.test(v.email)) { setErr(f.email, "Please enter a valid email address."); bad = bad || f.email; } else setErr(f.email, "");
      }
      if (bad) bad.focus();
      return !bad;
    }
    next.addEventListener("click", function () { if (validate(cur)) show(cur + 1, true); });
    back.addEventListener("click", function () { show(cur - 1, true); });
    form.addEventListener("change", function (e) {
      if (e.target.name === "services") $('[data-error-for="services"]', form).textContent = "";
      if (e.target.name === "budget") $('[data-error-for="budget"]', form).textContent = "";
    });
    if (waAlt) waAlt.addEventListener("click", function () {
      var v = values(); waAlt.href = "https://wa.me/" + waDigits + "?text=" + encodeURIComponent(summaryText(v));
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (cur < steps.length - 1) { if (validate(cur)) show(cur + 1, true); return; }
      if (!validate(cur)) return;
      var v = values();
      function done() {
        form.hidden = true; $$(".wp", form.parentNode).forEach(function (n) { n.hidden = true; });
        var ok = $("#projectSuccess"); $("#successName").textContent = v.name ? ", " + v.name.split(" ")[0] : ""; ok.hidden = false; ok.focus();
        window.scrollTo({ top: ok.getBoundingClientRect().top + window.pageYOffset - 140, behavior: "smooth" });
      }
      if (form.elements.company_website.value) { done(); return; }   // honeypot
      send.disabled = true; var label = send.firstChild.textContent; send.firstChild.textContent = "Sending… ";
      sendEnquiry({
        form_type: "Project enquiry", subject: "New project enquiry from " + v.name, name: v.name, email: v.email, reply_to: v.email,
        phone: v.phone, company: v.company, country: v.country, services: v.services.join(", "), budget: v.budget,
        timeline: v.timeline, reference: v.reference, message: v.message, requirements: v.requirements, summary: summaryText(v)
      }).then(function (result) { handleEnquiryResult(result, status, done); })
        .catch(function (err) { status.textContent = failMessage(err); status.hidden = false; })
        .then(function () { send.disabled = false; send.firstChild.textContent = label; });
    });
    var pre = new URLSearchParams(location.search).get("service");
    if (pre) $$('input[name="services"]', form).forEach(function (i) { if (i.value.toLowerCase() === pre.toLowerCase()) i.checked = true; });
    show(0, false);
  }

  /* Quick message */
  function initQuick() {
    var form = $("#quickForm"); if (!form) return;
    var status = $("#quickStatus"); clearOnInput(form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = form.elements, bad = null, name = f.name.value.trim(), email = f.email.value.trim(), msg = f.message.value.trim();
      if (name.length < 2) { setErr(f.name, "Please enter your name."); bad = bad || f.name; } else setErr(f.name, "");
      if (!EMAIL_RE.test(email)) { setErr(f.email, "Please enter a valid email address."); bad = bad || f.email; } else setErr(f.email, "");
      if (msg.length < 5) { setErr(f.message, "Please add a short message."); bad = bad || f.message; } else setErr(f.message, "");
      if (bad) { bad.focus(); return; }
      function done() { form.hidden = true; var ok = $("#quickSuccess"); ok.hidden = false; ok.focus(); }
      if (f.company_website.value) { done(); return; }
      var btn = $("button[type=submit]", form); btn.disabled = true;
      sendEnquiry({
        form_type: "Quick message", subject: "New message from " + name, name: name, email: email, reply_to: email,
        phone: "", company: "", country: "", services: "", budget: "", timeline: "", reference: "", requirements: "", message: msg,
        summary: "Quick message\n\nName: " + name + "\nEmail: " + email + "\n\n" + msg
      }).then(function (result) { handleEnquiryResult(result, status, done); })
        .catch(function (err) { status.textContent = failMessage(err); status.hidden = false; })
        .then(function () { btn.disabled = false; });
    });
  }

  /* Miscellaneous */
  function initYear() { $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); }); }
  function initAnalytics() {
    if (!CFG.ga4Id) return;
    var s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CFG.ga4Id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date()); window.gtag("config", CFG.ga4Id);
  }

  ready(function () {
    document.documentElement.classList.add("js");
    [initConfig, initScrollEffects, initDrawer, initReveal, initProcessTimeline, initTabs, initAccordion, initHero, initWork, initInsights,
     initArticle, initWizard, initQuick, initYear, initAnalytics].forEach(function (fn) {
      try { fn(); } catch (err) { if (window.console) console.error("[Hapcent] " + fn.name + " failed:", err); }
    });
  });
})();
