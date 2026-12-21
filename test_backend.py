"""Run python test_backend.py after installing httpx in addition to requirements."""
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from fastapi.testclient import TestClient
from server import create_app

UID="cf5c5925-d67a-4ecc-af09-c94bb3de2c0a"
DATA={"version":1,"dirty":True,"active":UID,"batch":0,"sources":[
  {"uid":"demo","name":"Demo store","fields":[],"raw":[],"corrections":[]},
  {"uid":UID,"name":"test.csv","fields":["id","customer","amount"],
   "raw":[["1","","24.50"]],"corrections":[{"batch":0,"row":1,"fields":["1","2","24.50"]}]}],
  "runs":[{"uid":UID,"at":2000,"action":"corrected","batch":0,"row":1,
           "values":[1000,1,0,2450],"byRule":[0,0,0,0]},
          {"uid":UID,"at":1000,"action":"import","batch":0,"row":None,
           "values":[0,1,1,0],"byRule":[0,1,0,0]}]}


def client(path):
    return TestClient(create_app(path),base_url="http://127.0.0.1:8765")


class BackendTests(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/'history.sqlite3'
        self.request={"revision":0,"data":deepcopy(DATA)}

    def test_roundtrip(self):
        with client(self.path) as c:
            self.assertEqual(c.get('/api/workspace').json(),{"revision":0,"data":None})
            self.assertIn('data-backend="sqlite"',c.get('/').text)
            self.assertEqual(c.get('/storage.js').status_code,200)
            self.assertEqual(c.put('/api/workspace',json=self.request).json(),{"revision":1})
        with client(self.path) as restarted:
            self.assertEqual(restarted.get('/api/workspace').json(),{"revision":1,"data":DATA})
            self.assertEqual(restarted.get('/api/scans?source_id='+UID).json(),DATA['runs'])
            self.assertEqual(restarted.get('/api/scans?source_id=demo').json(),[])
            self.assertEqual(restarted.put('/api/workspace',json=self.request).status_code,409)
            self.request['revision']=1
            self.request['data'].update(active='demo',sources=DATA['sources'][:1],runs=[])
            self.assertEqual(restarted.put('/api/workspace',json=self.request).status_code,200)
            self.assertEqual(restarted.get('/api/scans').json(),[])
            self.assertNotIn(UID,restarted.get('/api/workspace').text)

    def test_local_assets(self):
        from html.parser import HTMLParser

        class Assets(HTMLParser):
            def __init__(self):
                super().__init__()
                self.paths = []

            def handle_starttag(self, tag, attrs):
                if tag in {"link", "script"}:
                    self.paths.append(dict(attrs)["src" if tag == "script" else "href"])

        with client(self.path) as c:
            assets = Assets()
            assets.feed(c.get("/").text)
            self.assertIn("guard.svg", assets.paths)
            self.assertIn("triage.js", assets.paths)
            for name in assets.paths + ["orders-example.csv", "bench-worker.js"]:
                with self.subTest(name=name):
                    self.assertEqual(c.get("/" + name).status_code, 200)

    def test_rule_versions(self):
        limits=dict(minCustomer=1,maxCustomer=200,minCents=0,maxCents=10000)
        old=dict(minCustomer=1,maxCustomer=100,minCents=0,maxCents=None)
        data=self.request["data"]
        src=data["sources"][1]
        src.update(rules=limits,previousRules=old)
        src["corrections"][0].update(rules=old)
        data["runs"][0].update(action="rules",rules=limits,row=None)
        with client(self.path) as c:
            self.assertEqual(c.put("/api/workspace",json=self.request).status_code,200)
            self.assertEqual(c.get("/api/workspace").json()["data"],data)
            self.request["revision"]=1
            limits["minCents"]=10001
            self.assertEqual(c.put("/api/workspace",json=self.request).status_code,422)
            self.assertEqual(c.get("/api/workspace").json()["revision"],1)

    def test_monitor_run(self):
        data=self.request["data"]
        run=data["runs"][1]
        run.update(action="monitor")
        with client(self.path) as c:
            self.assertEqual(c.put("/api/workspace",json=self.request).status_code,422)
            run.update(threshold=2)
            self.assertEqual(c.put("/api/workspace",json=self.request).status_code,422)
            run.update(threshold=1)
            self.assertEqual(c.put("/api/workspace",json=self.request).status_code,200)
            self.assertEqual(c.get("/api/scans").json(),data["runs"])

    def test_invalid(self):
        with client(self.path) as c:
            self.assertEqual(c.put('/api/workspace',json=self.request,headers={'Origin':'https://example.org'}).status_code,403)
            self.request['data']['runs'][0]['values'][2]=500
            self.assertEqual(c.put('/api/workspace',json=self.request).status_code,422)
            self.assertEqual(c.get('/api/workspace').json()['revision'],0)

if __name__=='__main__':
    unittest.main()
