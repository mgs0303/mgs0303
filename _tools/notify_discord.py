#!/usr/bin/env python3
"""Envoie un message sur Discord (webhook) :
- quand un NOUVEAU jeu est ajouté dans _games/ (avec ou sans avis) ;
- quand une fiche existante reçoit son PREMIER avis.
Les autres modifications (note, statut, progression, avis déjà publié retouché...) n'envoient rien.
Usage : python3 _tools/notify_discord.py <sha_avant> [--dry]
Le webhook est lu dans la variable d'environnement DISCORD_WEBHOOK (secret GitHub).
"""
import json, os, re, subprocess, sys, urllib.request
import yaml

SITE = "https://mgs0303.github.io/mgs0303"
RAW = "https://raw.githubusercontent.com/mgs0303/mgs0303/main"

def sh(*a):
    return subprocess.run(a, capture_output=True, text=True)

def fm(text):
    parts = (text or "").split("---")
    if len(parts) < 3:
        return {}
    try:
        return yaml.safe_load(parts[1]) or {}
    except Exception:
        return {}

def avis(d):
    out = []
    for b in d.get("blocks") or []:
        if isinstance(b, dict) and b.get("type") == "texte" and str(b.get("text") or "").strip():
            out.append(re.sub(r"\s+", " ", str(b["text"]).strip()))
    return " ".join(out)

def excerpt(t, n=380):
    if len(t) <= n:
        return t
    return t[:n].rsplit(" ", 1)[0].rstrip(",;:.! ") + "…"

def main():
    before = sys.argv[1] if len(sys.argv) > 1 else ""
    dry = "--dry" in sys.argv
    hook = os.environ.get("DISCORD_WEBHOOK", "").strip()
    if not dry and not hook:
        print("Pas de DISCORD_WEBHOOK : aucune notification envoyée."); return
    if not before or set(before) == {"0"} or sh("git", "cat-file", "-e", before).returncode != 0:
        print("Pas de commit de départ : rien à comparer."); return
    diff = sh("git", "diff", "--name-status", "--diff-filter=AM", before, "HEAD", "--", "_games/*.md").stdout
    for line in diff.splitlines():
        parts = line.split("\t", 1)
        if len(parts) != 2:
            continue
        kind, f = parts[0], parts[1].strip().strip('"')
        if not os.path.exists(f):
            continue
        new = fm(open(f, encoding="utf-8").read())
        old = sh("git", "show", f"{before}:{f}")
        is_new = kind == "A" or old.returncode != 0
        old = {} if is_new else fm(old.stdout)
        txt = avis(new)
        first_review = bool(txt) and not avis(old)
        if not is_new and not first_review:
            continue  # simple modification d'une fiche existante : pas de notification
        slug = os.path.splitext(os.path.basename(f))[0]
        title = str(new.get("title") or slug)
        fields = []
        if new.get("note") not in (None, ""):
            fields.append({"name": "Note", "value": f"{new['note']}/10", "inline": True})
        if new.get("status"):
            fields.append({"name": "Statut", "value": str(new["status"]), "inline": True})
        plat = new.get("platform")
        if plat:
            fields.append({"name": "Plateforme", "value": ", ".join(plat) if isinstance(plat, list) else str(plat), "inline": True})
        if txt:
            head = "📝 Nouveau jeu avec avis" if is_new else "📝 Nouvel avis"
            embed = {
                "title": f"{head} : {title}",
                "url": f"{SITE}/jeu/{slug}/",
                "description": excerpt(txt),
                "color": 0x7BBAC9,
                "fields": fields,
                "footer": {"text": "La-Li-Lu-Le-Log 🐍 · lire l'avis en entier sur le site"},
            }
        else:
            embed = {
                "title": f"🎮 Nouveau jeu : {title}",
                "url": f"{SITE}/jeu/{slug}/",
                "description": "Un nouveau jeu vient d'arriver sur le blog !",
                "color": 0xE0B84F,
                "fields": fields,
                "footer": {"text": "La-Li-Lu-Le-Log 🐍 · voir la fiche sur le site"},
            }
        if os.path.exists(f"assets/share/{slug}.jpg"):
            embed["image"] = {"url": f"{RAW}/assets/share/{slug}.jpg"}
        elif new.get("cover"):
            embed["thumbnail"] = {"url": RAW + "/" + str(new["cover"]).lstrip("/")}
        payload = {"username": "La-Li-Lu-Le-Log", "embeds": [embed]}
        if dry:
            print(json.dumps(payload, ensure_ascii=False, indent=1)); continue
        req = urllib.request.Request(hook, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json", "User-Agent": "DiscordBot (https://mgs0303.github.io/mgs0303, 1.0)"})
        try:
            urllib.request.urlopen(req, timeout=20).read()
            print("Notification envoyée :", title)
        except Exception as e:
            print("Échec de l'envoi pour", title, ":", e)

main()
