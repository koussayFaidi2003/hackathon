"""Données vivantes : réimporte les Excel quand ils changent (surveillance + upload)."""
import sqlite3, threading, time
from pathlib import Path
import import_data as I

STATE = {"v": 0, "at": None, "msg": "", "stamp": None}
LOCK = threading.Lock()


def stamps(files):
    return tuple((str(p), p.stat().st_mtime) for p in files if p.exists())


def public():
    return {"v": STATE["v"], "at": STATE["at"], "msg": STATE["msg"]}


def reimport(db, suivi, plan, today, files):
    with LOCK:
        try:  # on construit tout en mémoire : si le fichier est invalide, l'ancienne base reste intacte
            mem = sqlite3.connect(":memory:"); mem.executescript(I.SCHEMA)
            n1 = I.import_suivi(mem, str(suivi)); n2 = I.import_plan(mem, str(plan)); I.seed_execution_demo(mem, today); mem.commit()
            dst = sqlite3.connect(db, timeout=20); mem.backup(dst); dst.close(); mem.close()
            STATE.update(v=STATE["v"] + 1, at=time.strftime("%H:%M:%S"), msg="")
            res = {"marches": n1, "plan": n2, "version": STATE["v"]}
        except Exception as e:
            STATE["msg"] = f"Import impossible : {e}"; res = {"erreur": STATE["msg"]}
        STATE["stamp"] = stamps(files)
        return res


def watch(db, suivi, plan, today_fn, every=3):
    files = [Path(suivi), Path(plan)]
    STATE["stamp"] = stamps(files); pending = {}

    def loop():
        while True:
            time.sleep(every)
            try:
                cur = stamps(files)
                if cur != STATE["stamp"] and len(cur) == 2:
                    if pending.get("c") == cur:  # stable sur 2 cycles = fichier bien enregistré
                        reimport(db, suivi, plan, today_fn(), files); pending.clear()
                    else:
                        pending["c"] = cur
            except Exception:
                pass
    threading.Thread(target=loop, daemon=True).start()
