# Single source of truth for supported universities.
# Run:  python3 tools/universities.py   → regenerates js/universities.js and supabase/universities.sql
# An email is accepted if its domain equals one of these domains or is a subdomain of it
# (e.g. live.warwick.ac.uk matches warwick.ac.uk).
import json, os, re

U = [
 # ── England ──
 ("Anglia Ruskin University", "aru.ac.uk anglia.ac.uk"),
 ("Arden University", "arden.ac.uk"),
 ("Arts University Bournemouth", "aub.ac.uk"),
 ("Arts University Plymouth", "aup.ac.uk"),
 ("Aston University", "aston.ac.uk"),
 ("Bath Spa University", "bathspa.ac.uk"),
 ("Birkbeck, University of London", "bbk.ac.uk"),
 ("Birmingham City University", "bcu.ac.uk"),
 ("Birmingham Newman University", "newman.ac.uk"),
 ("Bishop Grosseteste University", "bishopg.ac.uk"),
 ("Bournemouth University", "bournemouth.ac.uk"),
 ("BPP University", "bpp.com"),
 ("Brunel University of London", "brunel.ac.uk"),
 ("Buckinghamshire New University", "bucks.ac.uk"),
 ("Canterbury Christ Church University", "canterbury.ac.uk"),
 ("City St George's, University of London", "city.ac.uk citystgeorges.ac.uk sgul.ac.uk"),
 ("Courtauld Institute of Art", "courtauld.ac.uk"),
 ("Coventry University", "coventry.ac.uk"),
 ("Cranfield University", "cranfield.ac.uk"),
 ("De Montfort University", "dmu.ac.uk"),
 ("Durham University", "durham.ac.uk dur.ac.uk"),
 ("Edge Hill University", "edgehill.ac.uk"),
 ("Falmouth University", "falmouth.ac.uk"),
 ("Goldsmiths, University of London", "gold.ac.uk"),
 ("Guildhall School of Music & Drama", "gsmd.ac.uk"),
 ("Harper Adams University", "harper-adams.ac.uk"),
 ("Hartpury University", "hartpury.ac.uk"),
 ("Imperial College London", "imperial.ac.uk ic.ac.uk"),
 ("Institute of Cancer Research", "icr.ac.uk"),
 ("Keele University", "keele.ac.uk"),
 ("King's College London", "kcl.ac.uk"),
 ("Kingston University", "kingston.ac.uk"),
 ("Lancaster University", "lancaster.ac.uk lancs.ac.uk"),
 ("Leeds Arts University", "leeds-art.ac.uk"),
 ("Leeds Beckett University", "leedsbeckett.ac.uk"),
 ("Leeds Conservatoire", "leedsconservatoire.ac.uk"),
 ("Leeds Trinity University", "leedstrinity.ac.uk"),
 ("Liverpool Hope University", "hope.ac.uk"),
 ("Liverpool Institute for Performing Arts", "lipa.ac.uk"),
 ("Liverpool John Moores University", "ljmu.ac.uk"),
 ("London Business School", "london.edu"),
 ("London Interdisciplinary School", "lis.ac.uk"),
 ("London Metropolitan University", "londonmet.ac.uk"),
 ("London School of Economics", "lse.ac.uk"),
 ("London School of Hygiene & Tropical Medicine", "lshtm.ac.uk"),
 ("London South Bank University", "lsbu.ac.uk"),
 ("Loughborough University", "lboro.ac.uk"),
 ("Manchester Metropolitan University", "mmu.ac.uk"),
 ("Middlesex University", "mdx.ac.uk"),
 ("Newcastle University", "newcastle.ac.uk ncl.ac.uk"),
 ("Northeastern University London", "nulondon.ac.uk nchlondon.ac.uk"),
 ("Northumbria University", "northumbria.ac.uk"),
 ("Norwich University of the Arts", "nua.ac.uk"),
 ("Nottingham Trent University", "ntu.ac.uk"),
 ("Oxford Brookes University", "brookes.ac.uk"),
 ("Plymouth Marjon University", "marjon.ac.uk"),
 ("Queen Mary University of London", "qmul.ac.uk"),
 ("Ravensbourne University London", "ravensbourne.ac.uk"),
 ("Regent's University London", "regents.ac.uk"),
 ("Richmond American University London", "richmond.ac.uk"),
 ("Rose Bruford College", "bruford.ac.uk"),
 ("Royal Academy of Music", "ram.ac.uk"),
 ("Royal Agricultural University", "rau.ac.uk"),
 ("Royal Central School of Speech and Drama", "cssd.ac.uk"),
 ("Royal College of Art", "rca.ac.uk"),
 ("Royal College of Music", "rcm.ac.uk"),
 ("Royal Holloway, University of London", "rhul.ac.uk royalholloway.ac.uk"),
 ("Royal Northern College of Music", "rncm.ac.uk"),
 ("Royal Veterinary College", "rvc.ac.uk"),
 ("Sheffield Hallam University", "shu.ac.uk"),
 ("SOAS University of London", "soas.ac.uk"),
 ("Solent University", "solent.ac.uk"),
 ("St Mary's University, Twickenham", "stmarys.ac.uk"),
 ("Staffordshire University", "staffs.ac.uk"),
 ("Teesside University", "tees.ac.uk"),
 ("The Open University", "open.ac.uk"),
 ("Trinity Laban Conservatoire", "trinitylaban.ac.uk"),
 ("University College Birmingham", "ucb.ac.uk"),
 ("University College London (UCL)", "ucl.ac.uk"),
 ("University for the Creative Arts", "uca.ac.uk"),
 ("University of Bath", "bath.ac.uk"),
 ("University of Bedfordshire", "beds.ac.uk"),
 ("University of Birmingham", "bham.ac.uk birmingham.ac.uk"),
 ("University of Bradford", "bradford.ac.uk brad.ac.uk"),
 ("University of Brighton", "brighton.ac.uk"),
 ("University of Bristol", "bristol.ac.uk bris.ac.uk"),
 ("University of Buckingham", "buckingham.ac.uk"),
 ("University of Cambridge", "cam.ac.uk"),
 ("University of Central Lancashire", "uclan.ac.uk"),
 ("University of Chester", "chester.ac.uk"),
 ("University of Chichester", "chi.ac.uk"),
 ("University of Cumbria", "cumbria.ac.uk"),
 ("University of Derby", "derby.ac.uk"),
 ("University of East Anglia", "uea.ac.uk"),
 ("University of East London", "uel.ac.uk"),
 ("University of Essex", "essex.ac.uk"),
 ("University of Exeter", "exeter.ac.uk ex.ac.uk"),
 ("University of Gloucestershire", "glos.ac.uk"),
 ("University of Greater Manchester", "bolton.ac.uk greatermanchester.ac.uk"),
 ("University of Greenwich", "gre.ac.uk greenwich.ac.uk"),
 ("University of Hertfordshire", "herts.ac.uk"),
 ("University of Huddersfield", "hud.ac.uk"),
 ("University of Hull", "hull.ac.uk"),
 ("University of Kent", "kent.ac.uk"),
 ("University of Law", "law.ac.uk"),
 ("University of Leeds", "leeds.ac.uk"),
 ("University of Leicester", "le.ac.uk leicester.ac.uk"),
 ("University of Lincoln", "lincoln.ac.uk"),
 ("University of Liverpool", "liverpool.ac.uk liv.ac.uk"),
 ("University of London", "london.ac.uk"),
 ("University of Manchester", "manchester.ac.uk man.ac.uk"),
 ("University of Northampton", "northampton.ac.uk"),
 ("University of Nottingham", "nottingham.ac.uk"),
 ("University of Oxford", "ox.ac.uk oxford.ac.uk"),
 ("University of Plymouth", "plymouth.ac.uk"),
 ("University of Portsmouth", "port.ac.uk myport.ac.uk"),
 ("University of Reading", "reading.ac.uk rdg.ac.uk"),
 ("University of Roehampton", "roehampton.ac.uk"),
 ("University of Salford", "salford.ac.uk"),
 ("University of Sheffield", "sheffield.ac.uk shef.ac.uk"),
 ("University of Southampton", "soton.ac.uk southampton.ac.uk"),
 ("University of Suffolk", "uos.ac.uk"),
 ("University of Sunderland", "sunderland.ac.uk"),
 ("University of Surrey", "surrey.ac.uk"),
 ("University of Sussex", "sussex.ac.uk"),
 ("University of the Arts London", "arts.ac.uk"),
 ("University of Warwick", "warwick.ac.uk"),
 ("University of West London", "uwl.ac.uk"),
 ("University of Westminster", "westminster.ac.uk"),
 ("University of Winchester", "winchester.ac.uk"),
 ("University of Wolverhampton", "wlv.ac.uk"),
 ("University of Worcester", "worc.ac.uk"),
 ("University of York", "york.ac.uk"),
 ("UWE Bristol", "uwe.ac.uk"),
 ("York St John University", "yorksj.ac.uk"),
 # ── Scotland ──
 ("Abertay University", "abertay.ac.uk"),
 ("Edinburgh Napier University", "napier.ac.uk"),
 ("Glasgow Caledonian University", "gcu.ac.uk caledonian.ac.uk"),
 ("Glasgow School of Art", "gsa.ac.uk"),
 ("Heriot-Watt University", "hw.ac.uk"),
 ("Queen Margaret University", "qmu.ac.uk"),
 ("Robert Gordon University", "rgu.ac.uk"),
 ("Royal Conservatoire of Scotland", "rcs.ac.uk"),
 ("SRUC (Scotland's Rural College)", "sruc.ac.uk"),
 ("University of Aberdeen", "abdn.ac.uk aberdeen.ac.uk"),
 ("University of Dundee", "dundee.ac.uk"),
 ("University of Edinburgh", "ed.ac.uk"),
 ("University of Glasgow", "gla.ac.uk glasgow.ac.uk"),
 ("University of St Andrews", "st-andrews.ac.uk"),
 ("University of Stirling", "stir.ac.uk"),
 ("University of Strathclyde", "strath.ac.uk"),
 ("University of the Highlands and Islands", "uhi.ac.uk"),
 ("University of the West of Scotland", "uws.ac.uk"),
 # ── Wales ──
 ("Aberystwyth University", "aber.ac.uk"),
 ("Bangor University", "bangor.ac.uk"),
 ("Cardiff Metropolitan University", "cardiffmet.ac.uk"),
 ("Cardiff University", "cardiff.ac.uk cf.ac.uk"),
 ("Royal Welsh College of Music & Drama", "rwcmd.ac.uk"),
 ("Swansea University", "swansea.ac.uk swan.ac.uk"),
 ("University of South Wales", "southwales.ac.uk"),
 ("University of Wales Trinity Saint David", "uwtsd.ac.uk"),
 ("Wrexham University", "wrexham.ac.uk glyndwr.ac.uk"),
 # ── Northern Ireland ──
 ("Queen's University Belfast", "qub.ac.uk"),
 ("St Mary's University College, Belfast", "smucb.ac.uk"),
 ("Stranmillis University College", "stran.ac.uk"),
 ("Ulster University", "ulster.ac.uk"),
]

def slug(name):
    s = re.sub(r"\(.*?\)", "", name).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s

rows, seen_ids, seen_domains = [], set(), {}
for name, doms in sorted(U, key=lambda x: x[0].lower()):
    i = slug(name)
    assert i not in seen_ids, i
    seen_ids.add(i)
    ds = doms.split()
    for d in ds:
        assert d not in seen_domains, (d, name, seen_domains.get(d))
        seen_domains[d] = name
    rows.append({"id": i, "name": name, "domains": ds})

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(root, "js/universities.js"), "w") as f:
    f.write("// AUTO-GENERATED by tools/universities.py — edit that file, not this one.\n")
    f.write("export const UNIVERSITIES = " + json.dumps(rows, ensure_ascii=False, indent=0).replace("\n", "") + ";\n")
q = lambda s: "'" + s.replace("'", "''") + "'"
with open(os.path.join(root, "supabase/universities.sql"), "w") as f:
    f.write("-- AUTO-GENERATED by tools/universities.py\n")
    f.write("insert into public.universities (id, name, domains) values\n")
    f.write(",\n".join(f"  ({q(r['id'])}, {q(r['name'])}, array[{', '.join(q(d) for d in r['domains'])}])" for r in rows))
    f.write("\non conflict (id) do update set name = excluded.name, domains = excluded.domains;\n")
print(len(rows), "universities,", len(seen_domains), "domains")

# Combined, ready-to-run migration
sup = os.path.join(root, "supabase")
with open(os.path.join(sup, "migration-002.sql"), "w") as f:
    for part in ("migration-002-head.sql", "universities.sql", "migration-002-tail.sql"):
        f.write(open(os.path.join(sup, part)).read() + "\n")
