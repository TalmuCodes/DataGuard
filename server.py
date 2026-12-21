"""Personal DataGuard backend. Start with python server.py on loopback only."""
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("DATAGUARD_DB", str(Path.home() / ".dataguard" / "orders.sqlite3")))
Index = Annotated[int, Field(ge=0, le=13)]
Identifier = Annotated[str, Field(pattern=r"^(demo|[a-f0-9-]{36})$")]
Cell = Annotated[str, Field(max_length=4096)]
Triple = Annotated[list[Cell], Field(min_length=3, max_length=3)]
Count = Annotated[int, Field(ge=0, le=10000)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Policy(Model):
    minCustomer: int = Field(ge=1, le=2**53-1)
    maxCustomer: int = Field(ge=1, le=2**53-1)
    minCents: int = Field(ge=0, le=99999999999)
    maxCents: Annotated[int, Field(ge=0, le=99999999999)] | None

    @model_validator(mode="after")
    def check_bounds(self):
        if self.minCustomer > self.maxCustomer or (self.maxCents is not None and self.minCents > self.maxCents):
            raise ValueError("Invalid range")
        return self


def defaults():
    return Policy(minCustomer=1, maxCustomer=100, minCents=0, maxCents=None)


class Edit(Model):
    rules: Policy = Field(default_factory=defaults)
    batch: Index
    row: int = Field(ge=1, le=10000)
    fields: Triple


class Source(Model):
    rules: Policy = Field(default_factory=defaults)
    previousRules: Policy | None = None
    uid: Identifier
    name: str = Field(min_length=1, max_length=512)
    fields: list[Cell] = Field(max_length=3)
    raw: list[Triple] = Field(max_length=10000)
    corrections: list[Edit] = Field(max_length=10000)

    @model_validator(mode="after")
    def check_source(self):
        demo = self.uid == "demo"
        if demo and (self.raw or self.fields):
            raise ValueError("Simulator has no uploaded rows")
        if not demo and (not self.raw or len(self.fields) != 3):
            raise ValueError("Three mapped fields required")
        for edit in self.corrections:
            if edit.row > (500 if demo else len(self.raw)) or (not demo and edit.batch):
                raise ValueError("Invalid correction reference")
        return self


class Run(Model):
    rules: Policy = Field(default_factory=defaults)
    uid: Identifier
    at: int = Field(ge=0, le=8640000000000000)
    action: Literal["scan", "import", "corrected", "undo", "rules", "monitor"]
    batch: Index
    values: list[Annotated[int, Field(ge=0, le=10**15)]] = Field(min_length=4, max_length=4)
    byRule: list[Count] = Field(min_length=4, max_length=4)
    row: Count | None
    threshold: int | None = Field(default=None,ge=1,le=10000)

    @model_validator(mode="after")
    def check_monitor(self):
        if (self.action == "monitor") != (self.threshold is not None):
            raise ValueError("A monitor run requires an alert threshold")
        if self.threshold is not None and self.threshold > self.values[1]:
            raise ValueError("Threshold exceeds batch size")
        return self


class State(Model):
    version: Literal[1]
    dirty: bool
    active: Identifier
    batch: Index
    sources: list[Source] = Field(min_length=1)
    runs: list[Run] = Field(max_length=100)

    @model_validator(mode="after")
    def references(self):
        sizes = {s.uid: len(s.raw) or 500 for s in self.sources}
        if (self.sources[0].uid != "demo" or len(sizes) != len(self.sources)
                or self.active not in sizes or (self.active != "demo" and self.batch)):
            raise ValueError("Invalid source selection")
        for r in self.runs:
            rate, total, flagged, _ = r.values
            if (sizes.get(r.uid) != total or (r.uid != "demo" and r.batch)
                    or flagged > total or rate > 1000 or max(r.byRule) > flagged
                    or sum(r.byRule) < flagged or (r.row is not None and not 1 <= r.row <= total)):
                raise ValueError("Inconsistent scan")
        return self


class Change(Model):
    revision: int = Field(ge=0)
    data: State


SCHEMA = """
CREATE TABLE IF NOT EXISTS workspace(
 id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources(
 uid TEXT PRIMARY KEY, position INTEGER NOT NULL, name TEXT NOT NULL, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs(
 position INTEGER PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(uid) ON DELETE CASCADE,
 recorded_ms INTEGER NOT NULL, action TEXT NOT NULL, batch INTEGER NOT NULL,
 orders INTEGER NOT NULL, flagged INTEGER NOT NULL, approved_cents INTEGER NOT NULL,
 payload TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS runs_source ON runs(source_id,position);
"""


def create_app(path=DB_PATH):
    path.parent.mkdir(exist_ok=True, parents=True)
    with closing(sqlite3.connect(path)) as db:
        db.executescript(SCHEMA)
    api = FastAPI(title="DataGuard Local")
    api.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "[::1]"])

    @api.middleware("http")
    async def local_only(request: Request, call_next):
        if request.method not in ("GET","HEAD"):
            origin = request.headers.get("origin")
            if origin and origin != str(request.base_url).rstrip("/"):
                return JSONResponse({"detail":"Same origin only"},status_code=403)
            if request.headers.get("content-type","").split(";")[0] != "application/json":
                return JSONResponse({"detail":"JSON required"},status_code=415)
        response = await call_next(request)
        response.headers["Cache-Control"]="no-store"
        return response

    @api.get("/api/workspace")
    def load():
        with closing(sqlite3.connect(path)) as db:
            db.execute("BEGIN")
            row = db.execute("SELECT revision,state FROM workspace WHERE id=1").fetchone()
            if not row:
                return {"revision":0,"data":None}
            data=json.loads(row[1])
            data["sources"]=[json.loads(x[0]) for x in db.execute("SELECT payload FROM sources ORDER BY position")]
            data["runs"]=[json.loads(x[0]) for x in db.execute("SELECT payload FROM runs ORDER BY position")]
            return {"revision":row[0],"data":data}

    @api.put("/api/workspace")
    def save(change: Change):
        with closing(sqlite3.connect(path,timeout=5)) as db, db:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE")
            row=db.execute("SELECT revision FROM workspace WHERE id=1").fetchone()
            if (row[0] if row else 0) != change.revision:
                raise HTTPException(409,"A newer revision exists")
            rev=change.revision+1
            data=change.data
            db.execute("INSERT OR REPLACE INTO workspace VALUES(1,?,?)",
                       (rev,data.model_dump_json(exclude={"sources","runs"})))
            db.execute("DELETE FROM sources")
            db.executemany("INSERT INTO sources VALUES(?,?,?,?)",
                           ((s.uid,i,s.name,s.model_dump_json(exclude_unset=True)) for i,s in enumerate(data.sources)))
            db.executemany("INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?)",
                           ((i,r.uid,r.at,r.action,r.batch,r.values[1],r.values[2],r.values[3],
                             r.model_dump_json(exclude_unset=True)) for i,r in enumerate(data.runs)))
        return {"revision":rev}

    @api.get("/api/scans")
    def scans(source_id: str | None=None):
        with closing(sqlite3.connect(path)) as db:
            records=db.execute("SELECT payload FROM runs WHERE ? IS NULL OR source_id=? ORDER BY position",
                               (source_id,source_id))
            return [json.loads(x[0]) for x in records]

    @api.get("/",response_class=HTMLResponse)
    @api.get("/index.html",response_class=HTMLResponse)
    def homepage():
        return (ROOT/"dist/index.html").read_text(encoding="utf8").replace("<html lang=en", '<html lang=en data-backend="sqlite"', 1)

    api.mount("/",StaticFiles(directory=ROOT/"dist"))
    return api


if __name__=="__main__":
    import uvicorn
    print("Open http://127.0.0.1:8765  |  Database:",DB_PATH)
    uvicorn.run(create_app(),host="127.0.0.1",port=8765)
