#!/usr/bin/env python3
"""Generates the static SEO pages of aleeclub.io into website/.

    python3 seo/build.py

Writes: website/auditions/**, website/guides/**, website/sitemap.xml, website/robots.txt,
website/404.html, website/js/cities.js. Edit seo/content.py, never the generated HTML.
"""
import datetime
import html
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from content import (ADDRESS, API, GA4_ID, APP_EVENT, APP_EVENTS, CITIES, EMAIL, GUIDES, PHONE, SEASON, SITE, TYPES, WA, ZONES)  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "website")
TODAY = datetime.date.today().isoformat()
ORG_ID = SITE + "/#org"
e = html.escape
CITY = {c["slug"]: c for c in CITIES}
TYPE = {t["slug"]: t for t in TYPES}
ZONE_ORDER = ["north", "west", "east", "south"]


def write(rel, text):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "</script>"


def breadcrumbs(items):
    """items: [(name, path)]"""
    crumbs = [("Home", "/")] + items
    html_ = '<nav class="crumbs wrap" aria-label="Breadcrumb"><ol>' + "".join(
        f'<li><a href="{p}">{e(n)}</a></li>' if i < len(crumbs) - 1 else f'<li aria-current="page">{e(n)}</li>'
        for i, (n, p) in enumerate(crumbs)) + "</ol></nav>"
    schema = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + p} for i, (n, p) in enumerate(crumbs)]}
    return html_, schema


def faq_block(faqs, title="Frequently asked questions"):
    items = "".join(f'<details class="faq__item"><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in faqs)
    schema = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}
    return f'<section class="sec" id="faq"><div class="wrap narrow"><h2 class="h2">{e(title)}</h2><div class="faq">{items}</div></div></section>', schema


def city_options(selected=None):
    opts = "".join(f'<option value="{e(c["name"])}"{" selected" if c["slug"] == selected else ""}>{e(c["name"])}</option>'
                   for c in sorted(CITIES, key=lambda c: c["name"]))
    return '<option value="">Choose a city</option>' + opts + '<option value="Other / online">Other city / online</option>'


def type_options(selected=None):
    return "".join(f'<option value="{e(t["short"])}"{" selected" if t["slug"] == selected else ""}>{e(t["name"])}</option>' for t in TYPES)


def register_block(city=None, typ=None, heading=None):
    cname = CITY[city]["name"] if city else None
    heading = heading or (f"Register for auditions in {cname}" if cname else "Register for an Alee Club audition")
    return f'''<section class="sec sec--dark" id="register"><div class="wrap reg">
  <div class="reg__copy">
    <p class="eyebrow">Audition entry · Season {SEASON}</p>
    <h2 class="h2">{e(heading)}</h2>
    <p>Two ways to register. <b>Apply in the Alee Club app</b> to see open events, upload photos and pay the published fee securely. Or <b>send your details on WhatsApp</b> and our team will call you with the schedule{" for " + e(cname) if cname else ""}.</p>
    <a class="btn btn--gold" href="{APP_EVENTS}" data-track="app_click" rel="noopener">Apply in the Alee Club app →</a>
    <p class="small">Questions? Call or WhatsApp <a href="tel:{PHONE}">+91 98111 26746</a>.</p>
  </div>
  <form class="qform" novalidate data-track="wa_form">
    <label>Full name<input name="name" required autocomplete="name"></label>
    <div class="row"><label>Phone<input name="phone" type="tel" required inputmode="numeric" autocomplete="tel"></label>
    <label>Age<input name="age" type="number" min="3" max="60" required></label></div>
    <label>Audition city<select name="city" required>{city_options(city)}</select></label>
    <label>Interested in<select name="type">{type_options(typ)}</select></label>
    <button class="btn btn--gold btn--block" type="submit">Send on WhatsApp →</button>
    <p class="qform__note">Opens WhatsApp with your details for the Alee Club team. Nothing is stored on this website.</p>
    <p class="qform__msg" role="status" aria-live="polite"></p>
  </form>
</div></section>'''


def live_block(city=None):
    attr = f' data-city="{e(CITY[city]["name"])}"' if city else ""
    where = f" in {e(CITY[city]['name'])}" if city else ""
    return f'''<section class="sec live" id="live" hidden{attr}><div class="wrap">
  <h2 class="h2">Open auditions{where} right now</h2>
  <div class="live__list"></div>
  <p class="small">Dates, venues and fees come live from the Alee Club app.</p>
</div></section>'''


def nav():
    return f'''<header class="nav"><div class="wrap nav__in">
  <a href="/" class="nav__logo"><img src="/assets/img/logo.png" alt="Alee Club" width="150" height="41"></a>
  <nav class="nav__links" aria-label="Main"><a href="/auditions/">Auditions</a><a href="/auditions/#cities">Cities</a><a href="/guides/how-to-prepare-for-an-audition/">Guides</a><a href="/#fame">Wall of Fame</a></nav>
  <a href="#register" class="btn btn--gold btn--sm">Register</a>
</div></header>'''


def footer():
    zones = ""
    for z in ZONE_ORDER:
        links = "".join(f'<a href="/auditions/{c["slug"]}/">Auditions in {e(c["name"])}</a>' for c in CITIES if c["zone"] == z)
        zones += f'<div><h3>{ZONES[z]} India</h3>{links}</div>'
    types = "".join(f'<a href="/auditions/{t["slug"]}/">{e(t["name"])}</a>' for t in TYPES)
    hl = ' lang="hi"'
    guides = "".join(f'<a href="/guides/{g["slug"]}/"{hl if g["lang"] == "hi" else ""}>{e(g["h1"])}</a>' for g in GUIDES)
    return f'''<footer class="foot"><div class="wrap foot__grid">
  {zones}
  <div><h3>Auditions</h3>{types}</div>
  <div><h3>Guides</h3>{guides}<h3>Alee Club</h3><a href="/">Home</a><a href="/#about">About</a><a href="/#contact">Contact</a><a href="https://app.aleeclub.online/privacy-policy" rel="noopener">Privacy Policy</a></div>
</div><p class="wrap foot__bottom">© Alee Club, Miss &amp; Mr Teen India since 1997 · {e(ADDRESS['street'])}, {ADDRESS['city']} {ADDRESS['pin']} · <a href="tel:{PHONE}">+91 98111 26746</a> · <a href="mailto:{EMAIL}">{EMAIL}</a></p></footer>
<a class="wa" href="https://wa.me/{WA}?text=Hi%20Alee%20Club%2C%20I%20want%20to%20know%20about%20auditions." target="_blank" rel="noopener" aria-label="Chat on WhatsApp">WhatsApp</a>'''


def page(path, title, desc, body, schemas, lang="en", og_image="/assets/img/og.jpg"):
    url = SITE + path
    s = "\n".join(ld(x) for x in schemas)
    return f'''<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0d0a06">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Alee Club">
<meta property="og:locale" content="{'hi_IN' if lang == 'hi' else 'en_IN'}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}{og_image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/assets/img/icon-512.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;1,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/seo.css">
<script async src="https://www.googletagmanager.com/gtag/js?id={GA4_ID}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag("js",new Date());gtag("config","{GA4_ID}");</script>
{s}
</head>
<body>
{nav()}
<main>
{body}
</main>
{footer()}
<script>window.ALEE_SEO={{api:"{API}",event:"{APP_EVENT}",wa:"{WA}"}};</script>
<script src="/js/cities.js" defer></script>
<script src="/js/seo.js" defer></script>
</body>
</html>
'''


def webpage_schema(path, name, desc, about=None):
    o = {"@context": "https://schema.org", "@type": "WebPage", "@id": SITE + path, "url": SITE + path, "name": name,
         "description": desc, "inLanguage": "en-IN", "isPartOf": {"@type": "WebSite", "@id": SITE + "/#website", "url": SITE + "/", "name": "Alee Club"},
         "publisher": {"@id": ORG_ID}, "dateModified": TODAY}
    if about:
        o["about"] = about
    return o


# ------------------------------------------------------------------ city pages
def city_page(c):
    path = f"/auditions/{c['slug']}/"
    n = c["name"]
    title = f"Auditions in {n} {SEASON}: Modelling, Acting & Miss Teen India | Alee Club"
    desc = (f"Auditions in {n} for teens, kids and young adults: Miss & Mr Teen India, modelling and acting launch pad. "
            f"Serving {', '.join(c['nearby'][:3])} and nearby. Register online or on WhatsApp.")
    crumbs_html, crumbs_schema = breadcrumbs([("Auditions", "/auditions/"), (f"Auditions in {n}", path)])
    type_cards = "".join(f'''<article class="tcard" id="{t["slug"]}"><span class="tag">{e(t["age"])}</span>
      <h3>{e(t["name"].replace(" auditions", "").replace(" (Little Stars)", ""))} auditions in {e(n)}</h3>
      <p>{e(t["lead"].split(". ")[0])}.</p>
      <a href="/auditions/{t["slug"]}/">About {e(t["short"].lower())} auditions →</a></article>''' for t in TYPES)
    intro = "".join(f"<p>{e(p)}</p>" for p in c["intro"])
    nearby = "".join(f"<li>{e(x)}</li>" for x in c["nearby"])
    others = "".join(f'<a class="chip" href="/auditions/{o["slug"]}/">{e(o["name"])}</a>' for o in CITIES if o["zone"] == c["zone"] and o is not c)
    faqs = c["faq"] + [
        (f"How do I register for auditions in {n}?", f"Apply in the Alee Club app, choose the {n} event and upload two photos, or send your details on WhatsApp from this page and our team will call you."),
        (f"What is the age limit for auditions in {n}?", "Miss & Mr Teen India is for ages 13 to 19, the State Pageant for 19 to 28, Mrs India for married women, and Little Stars for children with a parent."),
        (f"When is the {SEASON} audition in {n}?", f"Open {n} dates appear on this page and in the Alee Club app as soon as they are announced. Register on WhatsApp to be told first."),
    ]
    faq_html, faq_schema = faq_block(faqs, f"Auditions in {n}: questions parents and teens ask")
    body = f'''{crumbs_html}
<section class="hero"><div class="wrap">
  <p class="eyebrow">{ZONES[c["zone"]]} zone · {e(c["state"])} · Season {SEASON}</p>
  <h1>Auditions in {e(n)} for teens, kids &amp; young adults</h1>
  <p class="lead">Miss &amp; Mr Teen India, modelling and acting launch-pad auditions in {e(n)}, by India's oldest teen pageant, on stage since 1997.</p>
  <div class="hero__cta"><a href="#register" class="btn btn--gold">Register for {e(n)}</a><a href="{APP_EVENTS}" class="btn btn--ghost" data-track="app_click" rel="noopener">See open events</a></div>
  <ul class="facts"><li><b>13–19</b>Teen India</li><li><b>19–28</b>State Pageant</li><li><b>10 days</b>Grooming</li><li><b>Delhi</b>Grand finale</li></ul>
</div></section>
<section class="sec"><div class="wrap narrow prose">{intro}</div></section>
{live_block(c["slug"])}
<section class="sec sec--cream"><div class="wrap">
  <h2 class="h2">Which auditions can I give in {e(n)}?</h2>
  <div class="tgrid">{type_cards}</div>
</div></section>
<section class="sec"><div class="wrap narrow prose">
  <h2 class="h2">{e(c["scene_title"])}</h2><p>{e(c["scene"])}</p>
  <h2 class="h2">Audition day in {e(n)}</h2>
  <ol class="steps"><li><b>Register</b> in the app or on WhatsApp and choose {e(n)}.</li><li><b>Get your slot</b>: the venue and reporting time are sent to your registered phone.</li><li><b>Introduce yourself</b> to the jury in about a minute, in {e(c["lang"])}.</li><li><b>Ramp walk and talent</b>: a short walk and one talent of your choice.</li><li><b>Results</b> on your phone and in the app. Shortlisted teens join grooming and the national grand finale.</li></ol>
  <p class="tip"><b>Local tip:</b> {e(c["tips"])}</p>
  <p>First time? Read <a href="/guides/how-to-prepare-for-an-audition/">how to prepare for your first audition</a> and <a href="/guides/how-to-spot-fake-auditions/">how to spot fake auditions</a>.</p>
</div></section>
<section class="sec sec--cream"><div class="wrap narrow">
  <h2 class="h2">Coming from near {e(n)}?</h2>
  <p>The {e(n)} audition is the nearest Alee Club centre for teens from:</p>
  <ul class="towns">{nearby}</ul>
  <p class="small">Don't see your town? <a href="/auditions/#finder">Find your nearest audition city</a> or apply online.</p>
</div></section>
{faq_html}
{register_block(c["slug"])}
<section class="sec"><div class="wrap"><h2 class="h3">More audition cities in {ZONES[c["zone"]]} India</h2><div class="chips">{others}<a class="chip chip--all" href="/auditions/">All cities</a></div></div></section>'''
    about = {"@type": "Place", "name": n, "address": {"@type": "PostalAddress", "addressLocality": n, "addressRegion": c["state"], "addressCountry": "IN"},
             "geo": {"@type": "GeoCoordinates", "latitude": c["lat"], "longitude": c["lng"]}}
    service = {"@context": "https://schema.org", "@type": "Service", "name": f"Auditions in {n}", "serviceType": "Pageant, modelling and acting auditions",
               "provider": {"@id": ORG_ID}, "areaServed": [{"@type": "City", "name": x} for x in [n] + c["nearby"]], "url": SITE + path}
    return path, page(path, title, desc, body, [webpage_schema(path, title, desc, about), crumbs_schema, faq_schema, service])


# ------------------------------------------------------------------ type pages
def type_page(t):
    path = f"/auditions/{t['slug']}/"
    crumbs_html, crumbs_schema = breadcrumbs([("Auditions", "/auditions/"), (t["name"], path)])
    body_secs = "".join(f"<h2 class=\"h2\">{e(h)}</h2><p>{e(p)}</p>" for h, p in t["body"])
    who = "".join(f"<li>{e(w)}</li>" for w in t["who"])
    label = t["name"].replace(" auditions", "").replace(" (Little Stars)", "")
    city_links = ""
    for z in ZONE_ORDER:
        links = "".join(f'<a href="/auditions/{c["slug"]}/#{t["slug"]}">{e(label)} audition in {e(c["name"])}</a>' for c in CITIES if c["zone"] == z)
        city_links += f'<div class="zone"><h3>{ZONES[z]}</h3>{links}</div>'
    faq_html, faq_schema = faq_block(t["faq"])
    body = f'''{crumbs_html}
<section class="hero"><div class="wrap">
  <p class="eyebrow">{e(t["age"])} · Season {SEASON}</p>
  <h1>{e(t["h1"])}</h1>
  <p class="lead">{e(t["lead"])}</p>
  <div class="hero__cta"><a href="#register" class="btn btn--gold">Register now</a><a href="#cities" class="btn btn--ghost">Find your city</a></div>
</div></section>
<section class="sec"><div class="wrap narrow prose">{body_secs}
  <h2 class="h2">Who can apply</h2><ul class="ticks">{who}</ul>
</div></section>
{live_block()}
<section class="sec sec--cream" id="cities"><div class="wrap"><h2 class="h2">{e(label)} auditions by city</h2><div class="zones">{city_links}</div>
<p class="small">Your town not listed? <a href="/auditions/#finder">Find the nearest audition city</a>.</p></div></section>
{faq_html}
{register_block(typ=t["slug"])}'''
    return path, page(path, t["title"], t["desc"], body, [webpage_schema(path, t["title"], t["desc"]), crumbs_schema, faq_schema])


# ------------------------------------------------------------------ hub
def hub_page():
    path = "/auditions/"
    title = f"Auditions in India {SEASON}: Teen, Kids, Modelling & Acting Auditions by City | Alee Club"
    desc = "Find Alee Club auditions near you in 16 Indian cities: Miss & Mr Teen India, kids, modelling, acting launch pad, Miss India and Mrs India. Choose your city and register."
    crumbs_html, crumbs_schema = breadcrumbs([("Auditions", path)])
    zones = ""
    for z in ZONE_ORDER:
        cards = "".join(f'<a class="ccard" href="/auditions/{c["slug"]}/"><b>{e(c["name"])}</b><span>{e(c["state"])} · {e(c["tier"])}</span><small>Also for {e(", ".join(c["nearby"][:4]))}</small></a>' for c in CITIES if c["zone"] == z)
        zones += f'<h3 class="zone__h">{ZONES[z]} India</h3><div class="cgrid">{cards}</div>'
    types = "".join(f'<a class="tcard" href="/auditions/{t["slug"]}/"><span class="tag">{e(t["age"])}</span><h3>{e(t["name"])}</h3><p>{e(t["lead"].split(". ")[0])}.</p></a>' for t in TYPES)
    faq_html, faq_schema = faq_block([
        ("Are there auditions near me?", "Alee Club auditions in 16 cities across North, West, East and South India. Use the finder above with your town, or allow location, and we will show your nearest audition city."),
        ("Can I audition online?", "Yes. Apply in the Alee Club app with your photos. The team will tell you whether your city has a date or how to audition online."),
        ("What is the age limit for auditions?", "Miss & Mr Teen India is for ages 13 to 19, the State Pageant 19 to 28, Mrs India for married women and Little Stars for children with a parent."),
        ("Is Alee Club a casting agency?", "No. Alee Club runs pageants and grooming since 1997. It never sells film or TV roles. Many alumni found roles after their title and training."),
    ])
    itemlist = {"@context": "https://schema.org", "@type": "ItemList", "name": "Alee Club audition cities", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "url": f"{SITE}/auditions/{c['slug']}/", "name": f"Auditions in {c['name']}"} for i, c in enumerate(CITIES)]}
    body = f'''{crumbs_html}
<section class="hero"><div class="wrap">
  <p class="eyebrow">Season {SEASON} · 16 cities · 4 zones</p>
  <h1>Auditions near you, across India</h1>
  <p class="lead">Teen, kids, modelling and acting launch-pad auditions by Alee Club, India's oldest teen pageant. Choose your city, or let us find the nearest one.</p>
  <div class="finder" id="finder">
    <label for="finder-q">Your city or town</label>
    <div class="finder__row"><input id="finder-q" list="finder-list" placeholder="e.g. Barabanki, Surat, Mysuru" autocomplete="address-level2"><datalist id="finder-list"></datalist>
    <button type="button" class="btn btn--gold" data-finder-go>Find auditions</button></div>
    <button type="button" class="linkbtn" data-geo>📍 Use my location</button>
    <p class="finder__out" role="status" aria-live="polite"></p>
  </div>
</div></section>
<section class="sec" id="cities"><div class="wrap"><h2 class="h2">Audition cities</h2>{zones}</div></section>
<section class="sec sec--cream"><div class="wrap"><h2 class="h2">Types of auditions</h2><div class="tgrid">{types}</div></div></section>
{live_block()}
{faq_html}
{register_block()}'''
    return path, page(path, title, desc, body, [webpage_schema(path, title, desc), crumbs_schema, faq_schema, itemlist])


# ------------------------------------------------------------------ guides
def guide_page(g):
    path = f"/guides/{g['slug']}/"
    hi = g["lang"] == "hi"
    crumbs_html, crumbs_schema = breadcrumbs([(g["h1"], path)])
    secs = "".join(f'<h2 class="h2">{e(h)}</h2><ul class="ticks">' + "".join(f"<li>{e(x)}</li>" for x in items) + "</ul>" for h, items in g["sections"])
    other = "".join(f'<li><a href="/guides/{o["slug"]}/">{e(o["h1"])}</a></li>' for o in GUIDES if o is not g)
    cta = "अभी रजिस्टर करें" if hi else "Register for an audition"
    body = f'''{crumbs_html}
<article>
<section class="hero hero--sm"><div class="wrap narrow">
  <p class="eyebrow">{"गाइड" if hi else "Guide"} · Alee Club</p>
  <h1>{e(g["h1"])}</h1>
  <p class="lead">{e(g["lead"])}</p>
  <p class="byline">{"Alee Club टीम, Rampguru Sambita Bose के मार्गदर्शन में" if hi else "By the Alee Club team, guided by Rampguru Sambita Bose"} · {TODAY}</p>
</div></section>
<section class="sec"><div class="wrap narrow prose">{secs}
  <p><a class="btn btn--gold" href="#register">{cta} →</a></p>
  <h2 class="h3">{"और पढ़ें" if hi else "Read next"}</h2><ul>{other}<li><a href="/auditions/">{"अपने शहर में ऑडिशन" if hi else "Auditions in your city"}</a></li></ul>
</div></section>
</article>
{register_block()}'''
    art = {"@context": "https://schema.org", "@type": "Article", "headline": g["h1"], "description": g["desc"], "inLanguage": "hi-IN" if hi else "en-IN",
           "author": {"@id": ORG_ID}, "publisher": {"@id": ORG_ID}, "datePublished": TODAY, "dateModified": TODAY,
           "mainEntityOfPage": SITE + path, "image": SITE + "/assets/img/og.jpg"}
    return path, page(path, g["title"], g["desc"], body, [art, crumbs_schema], lang=g["lang"])


def not_found():
    body = '''<section class="hero"><div class="wrap"><p class="eyebrow">404</p><h1>This page took a different stage.</h1>
<p class="lead">The page you are looking for is not here. Find auditions in your city instead.</p>
<div class="hero__cta"><a class="btn btn--gold" href="/auditions/">Find auditions</a><a class="btn btn--ghost" href="/">Home</a></div></div></section>'''
    return page("/404.html", "Page not found | Alee Club", "Page not found.", body, []).replace(
        '<meta name="robots" content="index, follow, max-image-preview:large">', '<meta name="robots" content="noindex">')


def cities_js():
    data = [{"slug": c["slug"], "name": c["name"], "state": c["state"], "lat": c["lat"], "lng": c["lng"], "nearby": c["nearby"]} for c in CITIES]
    return "/* Generated by seo/build.py. Audition cities and the towns each one serves. */\nwindow.ALEE_CITIES=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"


def main():
    urls = [("/", "1.0", "weekly")]
    p, h = hub_page(); write("auditions/index.html", h); urls.append((p, "0.9", "weekly"))
    for c in CITIES:
        p, h = city_page(c); write(p.strip("/") + "/index.html", h); urls.append((p, "0.8", "weekly"))
    for t in TYPES:
        p, h = type_page(t); write(p.strip("/") + "/index.html", h); urls.append((p, "0.8", "weekly"))
    for g in GUIDES:
        p, h = guide_page(g); write(p.strip("/") + "/index.html", h); urls.append((p, "0.6", "monthly"))
    write("404.html", not_found())
    write("js/cities.js", cities_js())
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{SITE}{u}</loc><lastmod>{TODAY}</lastmod><changefreq>{f}</changefreq><priority>{pr}</priority></url>\n" for u, pr, f in urls) + "</urlset>\n"
    write("sitemap.xml", sm)
    write("robots.txt", f"User-agent: *\nAllow: /\nDisallow: /deploy/\n\nSitemap: {SITE}/sitemap.xml\n")
    print(f"Built {len(urls)} URLs into {ROOT}")


if __name__ == "__main__":
    main()
