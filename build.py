#!/usr/bin/env python3
"""
Hapcent Studios: static site builder.
Edit files in _src/, then run:  python3 build.py
Generates the .html pages in the project root (plus sitemap.xml / robots.txt when SITE_URL is set).
"""
import json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "_src"
SITE_URL = ""          # e.g. "https://www.example.com"  -> enables canonical URLs, og:image, sitemap.xml
SITE_NAME = "Hapcent Studios"
TAGLINE = "We combine strategy, creativity and technology to grow businesses."

# Data
CATS = [
    dict(key="marketing", num="01", name="Digital Marketing",
         tagline="Be seen by the right people.",
         heading="Reach the people who are ready to buy.",
         intro="Visibility without direction is just noise. We plan and run marketing around your audience, your offer and your commercial goals, then measure what matters.",
         outcome="A consistent, trackable route from attention to enquiry.",
         items=[
            ("Social Media Marketing", "A consistent, on-brand presence that builds an audience and drives enquiries.", ["Content planning", "Community management", "Platform strategy"]),
            ("Paid Advertising", "Targeted campaigns across major ad platforms, built around measurable goals.", ["Campaign setup", "Audience targeting", "Performance tracking"]),
            ("SEO", "Technical, on-page and content foundations that help the right people find you.", ["Technical audits", "Keyword strategy", "On-page optimisation"]),
            ("Email Marketing", "Campaign and lifecycle emails that nurture leads and bring customers back.", ["Campaign design", "Automation flows", "List growth"]),
            ("Content Marketing", "Content with a clear job to do: attract, educate and convert.", ["Content strategy", "Copywriting", "Editorial planning"]),
            ("Digital Marketing Strategy", "A joined-up plan that links channels, audiences, budget and goals.", ["Audience research", "Channel planning", "Goal setting"]),
         ]),
    dict(key="creative", num="02", name="Creative Services",
         tagline="Be remembered.",
         heading="Make your brand impossible to overlook.",
         intro="Good creative is not decoration. It is how a business shows up, earns trust and stays in people's minds. We build identities and visuals with a clear point of view.",
         outcome="A brand that looks, sounds and feels the same everywhere it appears.",
         items=[
            ("Brand Identity", "Logos, visual systems and guidelines that make a business instantly recognisable.", ["Logo design", "Visual systems", "Brand guidelines"]),
            ("Graphic Design", "Visual assets that look sharp and work across every touchpoint.", ["Social and marketing assets", "Print and digital", "Presentations"]),
            ("Motion Graphics", "Animated visuals that explain ideas and hold attention.", ["Explainers", "Social animation", "Logo animation"]),
            ("Photography", "Imagery that shows your business, product or space at its best.", ["Product", "Brand and lifestyle", "Property and venues"]),
            ("Videography", "Brand films, short-form video and campaign content, from concept to edit.", ["Brand films", "Short-form video", "Campaign content"]),
            ("Creative Direction", "A single point of view that keeps every output coherent.", ["Concept development", "Art direction", "Brand consistency"]),
         ]),
    dict(key="technology", num="03", name="Technology",
         tagline="Turn attention into action.",
         heading="Build the digital foundation for growth.",
         intro="Your website and digital tools are where interest becomes revenue. We build fast, secure and scalable products designed around how your customers actually behave.",
         outcome="Digital products that are fast, easy to maintain and built to convert.",
         items=[
            ("Website Development", "Fast, responsive, search-friendly websites built to convert.", ["Responsive builds", "Performance and SEO", "Easy content updates"]),
            ("Landing Pages", "Focused pages designed around one campaign and one action.", ["Conversion-led layout", "Campaign integration", "Testing-ready"]),
            ("E-commerce Development", "Online stores built for smooth browsing and checkout.", ["Storefront build", "Payments and checkout", "Catalogue setup"]),
            ("Web Applications", "Custom tools and platforms that support how your business operates.", ["Dashboards", "Portals and platforms", "Integrations"]),
            ("Digital Experiences", "Interactive builds that go beyond the standard website.", ["Interactive concepts", "Immersive builds", "Prototyping"]),
         ]),
]

PROCESS = [
    ("01", "Discover", "We learn your business, audience, market and goals.",
     "Every engagement starts with listening. We run a discovery conversation to understand your business, your customers, your competitors and what success looks like for you.",
     ["Discovery call", "Goals and priorities", "Review of your current brand and digital presence"]),
    ("02", "Strategise", "We turn insight into a clear plan.",
     "We define the positioning, channels, messaging and scope that best serve your goals, then set out the plan, timeline and investment before any work begins.",
     ["Strategic recommendations", "Scope and timeline", "Written proposal"]),
    ("03", "Create", "Concepts, identity and content take shape.",
     "Our creative team develops the visual and verbal direction: identity, design, motion, photography, video and content, refined with your feedback.",
     ["Creative direction", "Design concepts", "Structured feedback rounds"]),
    ("04", "Build", "Websites, platforms and campaigns are built and tested.",
     "We build the websites, applications and campaign assets, testing across devices and browsers and checking performance, accessibility and search readiness.",
     ["Development and production", "Quality assurance", "Pre-launch review"]),
    ("05", "Launch & Grow", "We go live, measure and keep improving.",
     "We launch with care, then track what matters. Where it makes sense, we keep optimising campaigns, content and the site itself so results compound over time.",
     ["Launch support", "Reporting and insights", "Optimisation recommendations"]),
]

FAQ = [
    ("How long does a project take?", "It depends on scope. A landing page and a full brand and website build are very different pieces of work, so we agree a realistic timeline in the proposal before anything starts."),
    ("How much does a project cost?", "Every project is scoped individually. If you share a budget range in the enquiry form, we can recommend what is achievable within it and where the best value lies."),
    ("Do I need to use all three service areas?", "No. You can work with us on one service, or combine marketing, creative and technology. The benefit of an integrated team is that they work together when you need them to."),
    ("Can you work with my existing brand or website?", "Yes. We can build on what you already have, improve it, or recommend a fresh start if that serves your goals better."),
    ("Do you work with international clients?", "Yes. We work remotely with businesses anywhere, with a particular focus on Africa, Canada, the UK and the US."),
    ("What happens after launch?", "We can continue to support you with performance tracking, updates and ongoing marketing. This is scoped separately so you only pay for what you need."),
    ("How do I get started?", "Send us a project enquiry. We will review it, come back to you to arrange a discovery conversation, and follow with a tailored proposal."),
]

AUDIENCE = ["Startups, SMEs & growing companies", "Business owners & entrepreneurs",
            "Personal brands, creators, individuals & organisations",
            "Real estate, hospitality & international businesses"]

BUDGETS = ["Under $1,000", "$1,000 to $3,000", "$3,000 to $7,500", "$7,500 to $15,000", "$15,000+", "Not sure yet"]
TIMELINES = ["As soon as possible", "Within 1 month", "1 to 3 months", "3+ months", "Flexible / not sure"]

ARROW = '<span class="arr" aria-hidden="true"></span>'

# Generators
def esc(s): return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

# Photography (Unsplash licence)
# key: (unsplash photo id, alt text).  Alt text describes the scene only.
IMAGES = {
    "team-meeting": ("1573164574511-73c773193279", "Colleagues collaborating in a meeting room"),
    "team-laptops": ("1573164574572-cb89e39749b4", "A creative team working together at a table with laptops"),
    "team-table":   ("1573164574397-dd250bc8a598", "Three colleagues in a creative discussion at a table"),
    "suits-2":      ("1573496130141-209d200cebd8", "Two professionals standing together in an office"),
    "conf-2":       ("1573167627769-e201a7ddf409", "Colleagues in a strategy discussion around a conference table"),
    "duo-monitor":  ("1531482615713-2afd69097998", "Two colleagues reviewing work on a monitor"),
    "portrait-w":   ("1508002366005-75a695ee2d17", "A smiling creative professional looking back over her shoulder"),
    "man-suit":     ("1495603889488-42d1d66e5523", "A confident businessman in a blue suit"),
    "man-laptop":   ("1604783125462-37d81c7385e6", "A professional working on a laptop"),
    "man-blue1":    ("1688120248420-3219fdb979b1", "An entrepreneur seated in a blue suit"),
    "man-blue2":    ("1688120242634-044d8241b9d8", "A founder in a blue suit seated on a chair"),
    "desk-flat":    ("1521790361543-f645cf042ec4", "A laptop and phone on a desk, seen from above"),
    "w-laptop":     ("1573497701119-52dbe8832c17", "A designer working on a laptop"),
    "w-red-laptop": ("1573497620494-a2f1330f0cbb", "A creative professional smiling at her laptop"),
    "w-macbook":    ("1573497619951-6c9477fb83b4", "A marketer working on a MacBook"),
    "w-blue":       ("1573497620166-aef748c8c792", "A smiling professional seated beside a table"),
    "w-three":      ("1573497701175-00c200fd57f0", "Three colleagues seated in front of a table"),
    "w-standing":   ("1573497701291-18243a6dc63d", "Three colleagues standing and talking"),
    "w-html":       ("1573497490574-254dcb9318d3", "A web developer reading a book on dynamic HTML"),
}

def img_tag(key, w, h, eager=False, cls="", bg=False):
    pid, alt = IMAGES[key]
    focus = "entropy" if bg else "faces,entropy"
    if pid.startswith("assets/"):   # your own local photo: IMAGES["key"] = ("assets/photos/file.jpg", "alt text")
        load = 'loading="eager" fetchpriority="high"' if eager else 'loading="lazy"'
        c = f' class="{cls}"' if cls else ""
        return f'<img{c} src="{pid}" width="{w}" height="{h}" alt="{esc(alt)}" {load} decoding="async">'
    def u(ww):
        return (f"https://images.unsplash.com/photo-{pid}?auto=format&amp;fit=crop&amp;crop={focus}"
                f"&amp;w={ww}&amp;h={round(ww * h / w)}&amp;q=72")
    ws = sorted({max(240, round(w * .5)), w, round(w * 1.5)})
    srcset = ", ".join(f"{u(x)} {x}w" for x in ws)
    load = 'loading="eager" fetchpriority="high"' if eager else 'loading="lazy"'
    c = f' class="{cls}"' if cls else ""
    return (f'<img{c} src="{u(w)}" srcset="{srcset}" sizes="{"100vw" if bg else f"(max-width: 768px) 100vw, {w}px"}" '
            f'width="{w}" height="{h}" alt="{esc(alt)}" {load} decoding="async">')

SVC_TAB_IMG = {"marketing": "team-table", "creative": "suits-2", "technology": "man-laptop"}
SVC_BANNER = {"marketing": "w-macbook", "creative": "team-table", "technology": "w-html"}
SERVICE_PAGES = {
    "marketing": "digital-marketing.html",
    "creative": "creative-services.html",
    "technology": "technology.html",
}
PROC_IMG = {"01": "team-meeting", "02": "suits-2", "03": "w-red-laptop", "04": "man-laptop", "05": "team-laptops"}

def services_tabs():
    tabs, panels = [], []
    for i, c in enumerate(CATS):
        sel = "true" if i == 0 else "false"
        tabs.append(
            f'<button class="tab" role="tab" id="tab-{c["key"]}" aria-selected="{sel}" aria-controls="panel-{c["key"]}" tabindex="{0 if i == 0 else -1}">'
            f'<span class="num">{c["num"]}</span><span class="t">{esc(c["name"])}</span><span class="d">{esc(c["tagline"])}</span></button>')
        lis = "".join(f'<li><h3>{esc(n)}</h3><p>{esc(d)}</p></li>' for n, d, _ in c["items"])
        panels.append(
            f'<div class="panel" role="tabpanel" id="panel-{c["key"]}" aria-labelledby="tab-{c["key"]}"{"" if i == 0 else " hidden"}>'
            f'<div class="panel-media">{img_tag(SVC_TAB_IMG[c["key"]], 780, 330)}</div><ul class="svc-list">{lis}</ul>'
            f'<a href="{SERVICE_PAGES[c["key"]]}" class="link-arrow">Explore {esc(c["name"])} {ARROW}</a></div>')
    return (f'<div class="svc-tabs" data-tabs><div class="tablist" role="tablist" aria-label="Service categories">{"".join(tabs)}</div>'
            f'<div class="tabpanels">{"".join(panels)}</div></div>')

def service_cards(c):
    return "".join(
        f'<article class="card reveal" style="--d:{(j % 3) * .08:.2f}s"><h3>{esc(n)}</h3><p>{esc(d)}</p>'
        f'<ul class="tags">{"".join(f"<li>{esc(t)}</li>" for t in tags)}</ul></article>'
        for j, (n, d, tags) in enumerate(c["items"]))

def service_page(key):
    c = next(category for category in CATS if category["key"] == key)
    return f'''<section class="page-hero">
  <div class="hero-bg" aria-hidden="true">{img_tag(SVC_TAB_IMG[key], 1800, 900, eager=True, bg=True)}</div>
  <div class="container">
    <a class="back-link" href="services.html"><span aria-hidden="true"></span>All services</a>
    <p class="eyebrow reveal">{c["num"]} / {esc(c["name"])}</p>
    <h1 class="display-md reveal" style="--d:.08s">{esc(c["heading"])}</h1>
    <p class="lead reveal" style="--d:.16s">{esc(c["intro"])}</p>
    <div class="hero-actions reveal" style="--d:.24s"><a class="btn btn-primary" href="#{key}-services">Explore services <span class="arr" aria-hidden="true"></span></a></div>
  </div>
</section>
<section class="section s-paper svc-detail" id="{key}-services">
  <div class="container">
    <div class="svc-detail-head">
      <div><p class="eyebrow reveal">What we offer</p><h2 class="title reveal" style="--d:.08s">A focused team for your next step.</h2></div>
      <p class="outcome reveal" style="--d:.16s"><strong>The outcome:</strong> {esc(c["outcome"])}</p>
    </div>
    <div class="svc-banner reveal">{img_tag(SVC_BANNER[key], 1200, 450)}</div>
    <div class="svc-cards">{service_cards(c)}</div>
  </div>
</section>
{{{{cta_band}}}}'''

def process_cards():
    items = "".join(
        f'<li class="step reveal" style="--d:{i * .07:.2f}s"><span class="n" aria-hidden="true">{n}</span><h3>{esc(t)}</h3><p>{esc(s)}</p></li>'
        for i, (n, t, s, _, _) in enumerate(PROCESS))
    return f'<ol class="steps">{items}</ol>'

def process_timeline():
    rows, links = [], []
    for n, t, _, long, deliv in PROCESS:
        li = "".join(f"<li>{esc(d)}</li>" for d in deliv)
        step_id = f"process-step-{n}"
        links.append(f'<li><a href="#{step_id}" data-process-link><span class="process-nav-num">{n}</span><span>{esc(t)}</span></a></li>')
        rows.append(f'''<li class="tl-row" id="{step_id}" data-process-step><div class="tl-side"><span class="tl-num">{n}</span><h2 class="reveal">{esc(t)}</h2></div>
<div class="tl-body"><p>{esc(long)}</p><p class="tl-label">What you get</p><ul class="ticks">{li}</ul><div class="tl-media">{img_tag(PROC_IMG[n], 640, 360)}</div></div></li>''')
    return f'<div class="process-layout"><nav class="process-nav" aria-label="Project steps"><ol>{"".join(links)}</ol></nav><ol class="timeline" data-process-timeline>{"".join(rows)}</ol></div>'

def faq():
    items = []
    for i, (q, a) in enumerate(FAQ, 1):
        items.append(f'<div class="acc-item"><h3><button class="acc-q" id="q{i}" aria-expanded="false" aria-controls="a{i}">{esc(q)}<span class="plus" aria-hidden="true"></span></button></h3>'
                     f'<div class="acc-panel" id="a{i}" role="region" aria-labelledby="q{i}"><div><p>{esc(a)}</p></div></div></div>')
    return f'<div class="acc" data-acc>{"".join(items)}</div>'

def audience():
    return '<ul class="pills">' + "".join(f'<li class="pill">{esc(a)}</li>' for a in AUDIENCE) + "</ul>"

def form_chips():
    out = []
    for c in CATS:
        chips = "".join(f'<label class="chip"><input type="checkbox" name="services" value="{esc(n)}"><span>{esc(n)}</span></label>' for n, _, _ in c["items"])
        out.append(f'<div class="chip-group"><p class="chip-title">{esc(c["name"])}</p><div class="chips">{chips}</div></div>')
    return "".join(out)

def budget_opts():
    return "".join(f'<label class="opt"><input type="radio" name="budget" value="{esc(b)}"><span>{esc(b)}</span></label>' for b in BUDGETS)

def timeline_opts():
    return '<option value="">Select a timeline</option>' + "".join(f'<option>{esc(t)}</option>' for t in TIMELINES)

def cta_band():
    return f'''<section class="cta-band">
  <div class="container cta-inner">
    <div class="reveal"><p class="eyebrow">Start a project</p><h2 class="cta-title">Let's build something that grows.</h2>
    <p class="cta-lead">Tell us about your business and where you want to take it. We'll come back with ideas, not a sales script.</p></div>
    <div class="cta-actions reveal" style="--d:.1s"><a href="contact.html#start" class="btn btn-dark">Start a Project {ARROW}</a>
    <a href="#" class="btn btn-ghost-dark" data-whatsapp data-wa-text="Hi Hapcent Studios, I'd like to discuss a project." hidden>Chat on WhatsApp</a></div>
  </div>
</section>'''

TOKENS = {
    "{{services_tabs}}": services_tabs,
    "{{service_marketing_page}}": lambda: service_page("marketing"),
    "{{service_creative_page}}": lambda: service_page("creative"),
    "{{service_technology_page}}": lambda: service_page("technology"),
    "{{process_cards}}": process_cards, "{{process_timeline}}": process_timeline, "{{faq}}": faq,
    "{{audience}}": audience, "{{form_chips}}": form_chips, "{{budget_opts}}": budget_opts,
    "{{timeline_opts}}": timeline_opts, "{{cta_band}}": cta_band,
}

# Build
def read(p): return (SRC / p).read_text(encoding="utf-8")

def parse(text):
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    meta = dict(l.split(":", 1) for l in m.group(1).splitlines() if ":" in l)
    return {k.strip(): v.strip() for k, v in meta.items()}, m.group(2).strip()

def clean_path(fname):
    return "/" if fname == "index.html" else "/" + fname[:-5]

layout, header, footer = read("layout.html"), read("partials/header.html"), read("partials/footer.html")
built = []
for f in sorted((SRC / "pages").glob("*.html")):
    meta, body = parse(f.read_text(encoding="utf-8"))
    for tok, fn in TOKENS.items():
        body = body.replace(tok, fn())
    def _img(m):
        opts = (m.group(4) or "").split()
        return img_tag(m.group(1), int(m.group(2)), int(m.group(3)), eager="eager" in opts, bg="bg" in opts)
    body = re.sub(r"\{\{img:([\w-]+)\|(\d+)x(\d+)(?:\|([^}]*))?\}\}", _img, body)
    nav = meta.get("nav", "")
    h = header.replace(f'data-nav="{nav}"', f'data-nav="{nav}" aria-current="page"') if nav else header
    title = meta["title"] if meta.get("raw_title") else f'{meta["title"]} | {SITE_NAME}'
    desc = meta["description"]
    ld = {"@context": "https://schema.org", "@type": "Organization", "name": SITE_NAME, "description": TAGLINE}
    canonical = og_extra = ""
    if SITE_URL:
        ld["url"] = SITE_URL
        ld["logo"] = SITE_URL + "/assets/logo-mark.png"
        canonical = f'<link rel="canonical" href="{SITE_URL}{clean_path(f.name)}">'
        og_extra = (f'<meta property="og:url" content="{SITE_URL}{clean_path(f.name)}">\n'
                    f'<meta property="og:image" content="{SITE_URL}/assets/og-image.png">')
    page = layout
    for k, v in {"{{title}}": esc(title), "{{description}}": desc.replace('"', "&quot;"), "{{canonical}}": canonical,
                 "{{robots}}": f'<meta name="robots" content="{meta["robots"]}">' if meta.get("robots") else "",
                 "{{og_extra}}": og_extra, "{{jsonld}}": json.dumps(ld), "{{body_class}}": meta.get("body", ""),
                 "{{header}}": h, "{{footer}}": footer, "{{content}}": body}.items():
        page = page.replace(k, v)
    (ROOT / f.name).write_text(page, encoding="utf-8")
    built.append(f.name)

if SITE_URL:
    urls = [n for n in built if n != "article.html"]
    sm = "\n".join(f"  <url><loc>{SITE_URL}{clean_path(n)}</loc></url>" for n in urls)
    (ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sm}\n</urlset>\n')
    (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")
else:
    (ROOT / "robots.txt").write_text("User-agent: *\nAllow: /\n")
print("Built:", ", ".join(built))
