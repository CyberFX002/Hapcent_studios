/* Hapcent Studios — main.js (vanilla, zero dependencies) */
(function () {
  "use strict";

  var CFG = window.HAPCENT_CONFIG || {};
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "html") el.innerHTML = attrs[k];
      else el.setAttribute(k, attrs[k]);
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

  // Hide any photo that fails to load so the styled gradient fallback shows cleanly
  document.addEventListener("error", function (e) {
    if (e.target && e.target.tagName === "IMG") {
      e.target.classList.add("img-failed");
    }
  }, true);

  /* Config-driven contact details */
  function initConfig() {
    if (waDigits) document.body.classList.add("has-wa");

    $$("[data-whatsapp]").forEach(function (el) {
      if (!waDigits) { el.hidden = true; return; }
      var msg = el.getAttribute("data-wa-text") || "Hi Hapcent Studios, I'd like to discuss a project.";
      el.href = "https://wa.me/" + waDigits + "?text=" + encodeURIComponent(msg);
      el.target = "_blank";
      el.rel = "noopener noreferrer";
      el.hidden = false;
    });

    $$("[data-email]").forEach(function (el) {
      if (!CFG.email) return;
      el.textContent = CFG.email;
      el.href = "mailto:" + CFG.email;
    });

    $$("[data-social]").forEach(function (el) {
      var u = (CFG.social || {})[el.getAttribute("data-social")];
      if (u) {
        el.href = u;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
      }
    });

    $$("[data-needs]").forEach(function (el) {
      if (!has(el.getAttribute("data-needs"))) el.hidden = true;
    });

    $$("[data-needs-any]").forEach(function (el) {
      var ok = el.getAttribute("data-needs-any").split(",").some(function (k) { return has(k.trim()); });
      if (!ok) el.hidden = true;
    });
  }

  /* Header scroll state, progress bar, and back-to-top button */
  function initScrollEffects() {
    var hd = $("#siteHeader");
    var topBtn = $(".to-top");
    var footerTop = $(".footer-top-link");
    var ticking = false;
    var previousY = window.pageYOffset || document.documentElement.scrollTop;
    var direction = 0;
    var directionTravel = 0;

    function update() {
      var y = window.pageYOffset || document.documentElement.scrollTop;
      var delta = y - previousY;
      var nextDirection = delta > 0 ? 1 : delta < 0 ? -1 : 0;

      if (hd) {
        hd.classList.toggle("is-scrolled", y > 16);

        var dr = $("#drawer");
        var protectedFocus = hd.contains(document.activeElement);
        if (y <= 140 || (dr && dr.classList.contains("is-open")) || protectedFocus) {
          hd.classList.remove("is-hidden");
          directionTravel = 0;
        } else if (nextDirection) {
          if (nextDirection !== direction) directionTravel = 0;
          directionTravel += Math.abs(delta);
          if (directionTravel > 10) {
            hd.classList.toggle("is-hidden", nextDirection > 0);
            directionTravel = 0;
          }
        }
      }

      if (nextDirection) direction = nextDirection;
      previousY = y;

      if (topBtn) {
        var visible = y > 520;
        topBtn.classList.toggle("is-visible", visible);
        topBtn.setAttribute("aria-hidden", visible ? "false" : "true");
        topBtn.tabIndex = visible ? 0 : -1;
      }

      ticking = false;
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    update();

    function scrollToTop(e) {
      e.preventDefault();
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    }

    if (topBtn) topBtn.addEventListener("click", scrollToTop);
    if (footerTop) footerTop.addEventListener("click", scrollToTop);
  }

  /* Mobile navigation drawer */
  function initDrawer() {
    var btn = $("#menuToggle");
    var dr = $("#drawer");
    var hd = $("#siteHeader");
    if (!btn || !dr) return;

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

    window.addEventListener("resize", function () {
      if (window.innerWidth > 1100 && dr.classList.contains("is-open")) set(false);
    });
  }

  /* Reveal on scroll */
  function initReveal() {
    var items = $$(".reveal");
    if (!items.length) return;

    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    items.forEach(function (el) {
      if (el.closest(".hero, .page-hero") || el.getBoundingClientRect().top < vh + 40) {
        el.classList.add("is-in");
      }
    });

    var remaining = items.filter(function (el) { return !el.classList.contains("is-in"); });
    if (!remaining.length) return;

    if (!("IntersectionObserver" in window)) {
      remaining.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.04, rootMargin: "0px 0px -16px 0px" });

    remaining.forEach(function (el) { io.observe(el); });
  }

  /* Process step navigator */
  function initProcessTimeline() {
    var wrap = $(".process-layout");
    var steps = wrap ? $$("[data-process-step]", wrap) : [];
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
          return Math.abs(a.boundingClientRect.top - window.innerHeight * 0.4) -
            Math.abs(b.boundingClientRect.top - window.innerHeight * 0.4);
        });
        activate(visible[0].target);
      }, { rootMargin: "-28% 0px -54% 0px", threshold: 0 });
      steps.forEach(function (step) { io.observe(step); });
    } else {
      var ticking = false;
      function update() {
        var marker = window.innerHeight * 0.4, active = steps[0];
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

  /* Tabs (services and contact form switcher) */
  function initTabs() {
    $$("[data-tabs]").forEach(function (wrap) {
      var tabs = $$('[role="tab"]', wrap);
      var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });

      function activate(i, focus) {
        tabs.forEach(function (t, k) {
          var on = k === i;
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.tabIndex = on ? 0 : -1;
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
          else if (e.key === "Home") k = 0;
          else if (e.key === "End") k = n - 1;
          if (k !== null) { e.preventDefault(); activate(k, true); }
        });
      });

      function fromHash() {
        var id = location.hash.slice(1);
        var i = panels.findIndex(function (p) { return p && p.id === id; });
        if (i > -1) activate(i);
      }

      fromHash();
      window.addEventListener("hashchange", fromHash);
    });
  }

  /* Accordion (FAQ) */
  function initAccordion() {
    $$("[data-acc] .acc-item").forEach(function (item) {
      var q = $(".acc-q", item);
      q.addEventListener("click", function () {
        var open = item.classList.toggle("is-open");
        q.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });
  }

  /* Home hero slideshow with synced progress bar */
  function initHero() {
    var hero = $(".hero");
    var wrap = $(".hero-slides");
    if (!hero || !wrap) return;
    var slides = $$("img", wrap);
    var dots = $$(".hero-dots button");
    if (slides.length < 2) return;

    var duration = 6500;
    var i = 0;
    var timer = null;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    hero.style.setProperty("--hero-duration", (duration / 1000) + "s");

    function restartDot(btn) {
      if (!btn) return;
      btn.setAttribute("aria-current", "false");
      void btn.offsetWidth;
      btn.setAttribute("aria-current", "true");
    }

    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) {
        s.classList.toggle("is-active", k === i);
      });
      dots.forEach(function (d, k) {
        if (k === i) restartDot(d);
        else d.setAttribute("aria-current", "false");
      });
    }

    function stop() {
      clearInterval(timer);
      timer = null;
      hero.classList.add("hero-slides-paused");
    }

    function start() {
      if (reduce || timer || document.hidden) return;
      hero.classList.remove("hero-slides-paused");
      timer = setInterval(function () { show(i + 1); }, duration);
    }

    dots.forEach(function (d, k) {
      d.addEventListener("click", function () {
        stop();
        show(k);
        start();
      });
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else start();
    });

    slides[0].classList.add("is-active");
    wrap.classList.add("is-init");
    dots.forEach(function (d, k) { d.setAttribute("aria-current", k === 0 ? "true" : "false"); });
    start();
  }

  /* Work (portfolio) */
  var WORK_CATS = {
    marketing: "Digital Marketing",
    brand: "Brand & Design",
    motion: "Motion & Video",
    photo: "Photography",
    web: "Web & Technology"
  };

  function initWork() {
    var grid = $("#workGrid");
    if (!grid) return;
    var data = window.HAPCENT_PROJECTS || [];
    var filters = $("#workFilters");
    var empty = $("#workEmpty");
    var current = "all";

    if (!data.length) {
      filters.hidden = true;
      empty.hidden = false;
      return;
    }

    function safeImgUrl(u) {
      var s = String(u || "").trim();
      if (!s) return "";
      if (/^\/?assets\/[a-zA-Z0-9._/-]+$/.test(s) && s.indexOf("..") === -1) return s;
      if (/^https?:\/\//i.test(s)) return s;
      return "";
    }

    function safeLink(u) {
      var s = String(u || "").trim();
      return /^https?:\/\//i.test(s) ? s : "";
    }

    function render() {
      grid.innerHTML = "";
      var list = data.filter(function (p) { return current === "all" || p.category === current; });
      list.forEach(function (p) {
        var imgSrc = safeImgUrl(p.image);
        var linkUrl = safeLink(p.url);
        var media = h("div", { "class": "proj-media" }, imgSrc ? [h("img", { src: imgSrc, alt: p.title, loading: "lazy", referrerpolicy: "no-referrer", width: "800", height: "600" })] : []);
        var projMeta = (WORK_CATS[p.category] || "") + (p.date ? " · " + fmtDate(p.date) : (p.year ? " · " + p.year : ""));
        var body = h("div", { "class": "proj-body" }, [
          h("p", { "class": "kicker", text: projMeta }),
          h("h3", { text: p.title }),
          p.summary ? h("p", { text: p.summary }) : null,
          (p.tags && p.tags.length) ? h("ul", { "class": "tags" }, p.tags.map(function (t) { return h("li", { text: t }); })) : null
        ]);
        var cardAttrs = linkUrl
          ? { "class": "proj", href: linkUrl, target: "_blank", rel: "noopener noreferrer" }
          : { "class": "proj" };
        grid.appendChild(h(linkUrl ? "a" : "article", cardAttrs, [media, body]));
      });
      empty.hidden = list.length > 0;
      if (!list.length) {
        $("#workEmptyTitle").textContent = "Nothing here yet.";
        $("#workEmptyText").textContent = "We haven't published a project in this category yet. Try another, or tell us what you need.";
      }
    }

    var cats = ["all"].concat(Object.keys(WORK_CATS).filter(function (k) {
      return data.some(function (p) { return p.category === k; });
    }));
    cats.forEach(function (k) {
      var b = h("button", { type: "button", "class": "filter", "aria-pressed": k === "all" ? "true" : "false", text: k === "all" ? "All" : WORK_CATS[k] });
      b.addEventListener("click", function () {
        current = k;
        $$(".filter", filters).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        render();
      });
      filters.appendChild(b);
    });
    render();
  }

  /* Insights */
  function fmtDate(d) {
    try {
      return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return d;
    }
  }

  function initInsights() {
    var grid = $("#postGrid");
    if (!grid) return;
    var data = (window.HAPCENT_INSIGHTS || []).slice().sort(function (a, b) {
      return new Date(b.date) - new Date(a.date);
    });
    var filters = $("#insightFilters");
    var empty = $("#postEmpty");
    var current = "all";

    if (!data.length) {
      filters.hidden = true;
      empty.hidden = false;
      return;
    }

    function render() {
      grid.innerHTML = "";
      data.filter(function (p) { return current === "all" || p.category === current; }).forEach(function (p) {
        grid.appendChild(h("a", { "class": "post", href: "article.html?slug=" + encodeURIComponent(p.slug) }, [
          h("div", { "class": "post-body" }, [
            h("p", { "class": "kicker", text: p.category }),
            h("h3", { text: p.title }),
            h("p", { text: p.excerpt || "" }),
            h("p", { "class": "meta", text: fmtDate(p.date) })
          ])
        ]));
      });
    }

    var cats = ["all"].concat(data.map(function (p) { return p.category; }).filter(function (c, i, a) {
      return a.indexOf(c) === i;
    }));
    cats.forEach(function (k) {
      var b = h("button", { type: "button", "class": "filter", "aria-pressed": k === "all" ? "true" : "false", text: k === "all" ? "All" : k });
      b.addEventListener("click", function () {
        current = k;
        $$(".filter", filters).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        render();
      });
      filters.appendChild(b);
    });
    render();
  }

  function initArticle() {
    var body = $("#artBody");
    if (!body) return;
    var slug = new URLSearchParams(location.search).get("slug");
    var post = (window.HAPCENT_INSIGHTS || []).filter(function (p) { return p.slug === slug; })[0];
    if (!post) {
      $("#artTitle").textContent = "Article not found";
      $("#artCat").textContent = "Insights";
      body.hidden = true;
      $("#artMissing").hidden = false;
      return;
    }
    document.title = post.title + " | Hapcent Studios";
    $("#artTitle").textContent = post.title;
    $("#artCat").textContent = post.category;
    $("#artMeta").textContent = fmtDate(post.date);
    body.innerHTML = post.content || "";
  }

  /* Form submission & validation helpers */
  function sendEnquiry(p) {
    var saveLocal = fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || ("HTTP " + r.status));
        return "sent";
      });
    });

    var ej = CFG.emailjs || {};
    if (ej.serviceId && ej.templateId && ej.publicKey) {
      return saveLocal.then(function () {
        return fetch("https://api.emailjs.com/api/v1.0/email/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ service_id: ej.serviceId, template_id: ej.templateId, user_id: ej.publicKey, template_params: p })
        }).catch(function () { return null; }).then(function () { return "sent"; });
      });
    }

    return saveLocal;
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
    var field = input.closest(".field");
    var err = field && $(".field-error", field);
    input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg || "";
  }

  function clearOnInput(form) {
    form.addEventListener("input", function (e) {
      if (e.target.matches && e.target.matches(".input")) setErr(e.target, "");
    });
  }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /* Multi-step project enquiry wizard */
  function initWizard() {
    var form = $("#projectForm");
    if (!form) return;
    var steps = $$(".step-panel", form);
    var prog = $$(".wp li", form);
    var cur = 0;
    var back = $("[data-back]", form);
    var next = $("[data-next]", form);
    var send = $("[data-send]", form);
    var status = $("#formStatus");
    var waAlt = $("#waAlt");
    var announce = $("#stepAnnounce");
    var names = ["Services", "Project", "Budget", "Details"];

    clearOnInput(form);

    function values() {
      var f = form.elements;
      return {
        services: $$('input[name="services"]:checked', form).map(function (i) { return i.value; }),
        message: f.message.value.trim(),
        requirements: f.requirements.value.trim(),
        timeline: f.timeline.value,
        reference: f.reference.value.trim(),
        budget: ($('input[name="budget"]:checked', form) || {}).value || "",
        name: f.name.value.trim(),
        email: f.email.value.trim(),
        phone: f.phone.value.trim(),
        company: f.company.value.trim(),
        country: f.country.value.trim()
      };
    }

    function summaryText(v) {
      return [
        "New project enquiry", "",
        "Name: " + v.name,
        "Email: " + v.email,
        "Phone/WhatsApp: " + (v.phone || "-"),
        "Company: " + (v.company || "-"),
        "Country: " + (v.country || "-"), "",
        "Services: " + (v.services.join(", ") || "-"),
        "Budget: " + (v.budget || "-"),
        "Timeline: " + (v.timeline || "-"),
        "Existing link: " + (v.reference || "-"), "",
        "Project overview:", v.message, "",
        "Requirements:", v.requirements || "-"
      ].join("\n");
    }

    function buildSummary() {
      var v = values(), box = $("#summary");
      box.innerHTML = "";
      [["Services", v.services.join(", ")], ["Budget", v.budget], ["Timeline", v.timeline]].forEach(function (r) {
        var d = document.createElement("div");
        var s = document.createElement("strong");
        s.textContent = r[0] + ": ";
        d.appendChild(s);
        d.appendChild(document.createTextNode(r[1] || "-"));
        box.appendChild(d);
      });
    }

    function show(i, move) {
      cur = i;
      steps.forEach(function (s, k) {
        var on = k === i;
        s.classList.toggle("is-active", on);
        s.hidden = !on;
      });
      prog.forEach(function (p, k) {
        p.classList.toggle("is-active", k === i);
        p.classList.toggle("is-done", k < i);
        if (k === i) p.setAttribute("aria-current", "step");
        else p.removeAttribute("aria-current");
      });
      back.hidden = i === 0;
      next.hidden = i === steps.length - 1;
      send.hidden = i !== steps.length - 1;
      status.hidden = true;
      if (waAlt) waAlt.hidden = !(waDigits && i === steps.length - 1);
      if (i === steps.length - 1) buildSummary();
      announce.textContent = "Step " + (i + 1) + " of " + steps.length + ": " + names[i];
      if (move) {
        var t = $("[data-focus]", steps[i]);
        if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); }
        var top = form.getBoundingClientRect().top + window.pageYOffset - 110;
        window.scrollTo({ top: top, behavior: "smooth" });
      }
    }

    function validate(i) {
      var v = values(), f = form.elements, bad = null;
      if (i === 0) {
        var e0 = $('[data-error-for="services"]', form);
        e0.textContent = v.services.length ? "" : "Please select at least one service.";
        if (!v.services.length) bad = $('input[name="services"]', form);
      } else if (i === 1) {
        if (v.message.length < 15) {
          setErr(f.message, "Please tell us a little more about the project (a sentence or two).");
          bad = bad || f.message;
        } else setErr(f.message, "");
        if (!v.timeline) {
          setErr(f.timeline, "Please choose a timeline.");
          bad = bad || f.timeline;
        } else setErr(f.timeline, "");
      } else if (i === 2) {
        var e2 = $('[data-error-for="budget"]', form);
        e2.textContent = v.budget ? "" : "Please choose a budget range.";
        if (!v.budget) bad = $('input[name="budget"]', form);
      } else if (i === 3) {
        if (v.name.length < 2) {
          setErr(f.name, "Please enter your name.");
          bad = bad || f.name;
        } else setErr(f.name, "");
        if (!EMAIL_RE.test(v.email)) {
          setErr(f.email, "Please enter a valid email address.");
          bad = bad || f.email;
        } else setErr(f.email, "");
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

    if (waAlt) {
      waAlt.addEventListener("click", function () {
        var v = values();
        waAlt.href = "https://wa.me/" + waDigits + "?text=" + encodeURIComponent(summaryText(v));
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (cur < steps.length - 1) { if (validate(cur)) show(cur + 1, true); return; }
      if (!validate(cur)) return;

      var v = values();
      function done() {
        form.hidden = true;
        $$(".wp", form.parentNode).forEach(function (n) { n.hidden = true; });
        var ok = $("#projectSuccess");
        $("#successName").textContent = v.name ? ", " + v.name.split(" ")[0] : "";
        ok.hidden = false;
        ok.focus();
        window.scrollTo({ top: ok.getBoundingClientRect().top + window.pageYOffset - 140, behavior: "smooth" });
      }

      if (form.elements.company_website.value) { done(); return; }

      send.disabled = true;
      back.disabled = true;
      var origLabel = send.dataset.label || send.firstChild.textContent;
      send.dataset.label = origLabel;
      send.firstChild.textContent = "Sending… ";

      sendEnquiry({
        form_type: "Project enquiry",
        subject: "New project enquiry from " + v.name,
        name: v.name,
        email: v.email,
        reply_to: v.email,
        phone: v.phone,
        company: v.company,
        country: v.country,
        services: v.services.join(", "),
        budget: v.budget,
        timeline: v.timeline,
        reference: v.reference,
        message: v.message,
        requirements: v.requirements,
        summary: summaryText(v)
      })
        .then(function (result) { handleEnquiryResult(result, status, done); })
        .catch(function (err) { status.textContent = failMessage(err); status.hidden = false; })
        .then(function () {
          send.disabled = false;
          back.disabled = false;
          send.firstChild.textContent = origLabel;
        });
    });

    var pre = new URLSearchParams(location.search).get("service");
    if (pre) {
      $$('input[name="services"]', form).forEach(function (i) {
        if (i.value.toLowerCase() === pre.toLowerCase()) i.checked = true;
      });
    }
    show(0, false);
  }

  /* Quick message form */
  function initQuick() {
    var form = $("#quickForm");
    if (!form) return;
    var status = $("#quickStatus");
    clearOnInput(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = form.elements;
      var bad = null;
      var name = f.name.value.trim();
      var email = f.email.value.trim();
      var msg = f.message.value.trim();

      if (name.length < 2) { setErr(f.name, "Please enter your name."); bad = bad || f.name; } else setErr(f.name, "");
      if (!EMAIL_RE.test(email)) { setErr(f.email, "Please enter a valid email address."); bad = bad || f.email; } else setErr(f.email, "");
      if (msg.length < 5) { setErr(f.message, "Please add a short message."); bad = bad || f.message; } else setErr(f.message, "");
      if (bad) { bad.focus(); return; }

      function done() {
        form.hidden = true;
        var ok = $("#quickSuccess");
        ok.hidden = false;
        ok.focus();
      }

      if (f.company_website.value) { done(); return; }

      var btn = $("button[type=submit]", form);
      btn.disabled = true;
      sendEnquiry({
        form_type: "Quick message",
        subject: "New message from " + name,
        name: name,
        email: email,
        reply_to: email,
        phone: "",
        company: "",
        country: "",
        services: "",
        budget: "",
        timeline: "",
        reference: "",
        requirements: "",
        message: msg,
        summary: "Quick message\n\nName: " + name + "\nEmail: " + email + "\n\n" + msg
      })
        .then(function (result) { handleEnquiryResult(result, status, done); })
        .catch(function (err) { status.textContent = failMessage(err); status.hidden = false; })
        .then(function () { btn.disabled = false; });
    });
  }

  /* Year & optional GA4 */
  function initYear() {
    $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }

  function initAnalytics() {
    if (!CFG.ga4Id) return;
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CFG.ga4Id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", CFG.ga4Id);
  }

  ready(function () {
    document.documentElement.classList.add("js");
    [
      initConfig,
      initScrollEffects,
      initDrawer,
      initReveal,
      initProcessTimeline,
      initTabs,
      initAccordion,
      initHero,
      initWork,
      initInsights,
      initArticle,
      initWizard,
      initQuick,
      initYear,
      initAnalytics
    ].forEach(function (fn) {
      try { fn(); } catch (err) { if (window.console) console.error("[Hapcent] " + fn.name + " failed:", err); }
    });
  });
})();
