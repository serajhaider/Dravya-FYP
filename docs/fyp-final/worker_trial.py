"""Apply only to a temporary copy. Use a fake portal and a disposable cluster."""
from pathlib import Path
import importlib.util
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from unittest.mock import patch
from psycopg.types.json import Jsonb


def trial(c, harness):
    from app.services import dofe_interview_collector as installed
    relative = Path("backend/app/services/dofe_interview_collector.py")
    with tempfile.TemporaryDirectory() as sandbox:
        target = Path(sandbox) / relative
        target.parent.mkdir(parents=True)
        shutil.copyfile(harness.root / relative, target)
        subprocess.run(["git","apply","--whitespace=error",str(Path(__file__).with_name("worker-fairness.patch"))],
                       check=True,cwd=sandbox)
        spec = importlib.util.spec_from_file_location("trial_worker", target)
        staged = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(staged)
    now = datetime.now(installed.NPT).replace(minute=0,second=0,microsecond=0) + timedelta(hours=1)
    lot = harness.lotid()
    historic = harness.observe(c,lot,role="Glass fitter")[0]
    c.execute("UPDATE public.dofe_listing_observations SET observed_at=%s WHERE lot_no=%s AND lot_detail_id=%s",
              (now-timedelta(days=3),lot,historic["lotDetailID"]))
    rediscovered = dict(historic,lotDetailID=historic["lotDetailID"]+7,rowTotal=19)
    fresh = [harness.observe(c,harness.lotid(),role="Joiner "+str(i))[0] for i in range(8)]

    class Portal:
        def __init__(self):
            self.calls = []
        def page(self,page):
            self.calls.append("page")
            return [rediscovered]
        def get(self,path,**kwargs):
            self.calls.append(path)
            return []

    def simulate(module):
        fake = Portal()
        with patch.object(module, "save", return_value="simulated") as save:
            with c.transaction(force_rollback=True):
                module.collect(c,fake,"auto",5,now)
        return fake.calls, [call.args[2] for call in save.call_args_list]

    before, first = simulate(installed)
    after, new = simulate(staged)
    assert len(first)==5 and historic not in first
    assert new[0]==rediscovered and historic not in new and len(new)<=5
    assert len(after)<=len(before) and after.count("page")==1
    assert all("GetLotDetailByID/"+str(historic["lotDetailID"]) not in s for s in after)
    print("Mixed slot PASS, simulated requests",len(before),"to",len(after),"roles",len(new))
    now += timedelta(minutes=15)
    calls, following = simulate(staged)
    assert "page" not in calls
    now += timedelta(minutes=15)
    _, rotated = simulate(staged)
    assert rotated[0] != following[0]
    assert len(calls)<=len(before)
    print("Rotated recent slot PASS, attempts",len(following))
