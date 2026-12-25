"""Build a new inactive workflow from a private n8n export. Never export credentials."""
import copy
import json
import sys
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent


def read(name):
    return (HERE / name).read_text(encoding="utf8")


def build(original):
    wf = {k: copy.deepcopy(original[k]) for k in ("nodes", "connections", "settings")}
    wf.update(name="Dravya – DOFE listing recovery (unpublished)", active=False, pinData={})
    nodes = {n["name"]: n for n in wf["nodes"]}
    write = nodes["Insert New Lots"]
    assert write["type"] == "n8n-nodes-base.postgres" and write["executeOnce"]
    # Aggregate every item explicitly. The original node read only the first $json.
    write["parameters"]["query"] = read("insert.sql")
    write["parameters"]["options"]["queryReplacement"] = (
        "={{ [JSON.stringify($('Extract Unique DOFE Lots').all().map(i => i.json.raw_json)), "
        "'live-' + $execution.id] }}"
    )
    extract = nodes["Extract Unique DOFE Lots"]["parameters"]
    marker = "uniqueLots.set(id,"
    assert marker in extract["jsCode"]
    extract["jsCode"] = extract["jsCode"].replace(marker, """
    const previous = uniqueLots.get(id)?.raw_json;
    if (previous && JSON.stringify(previous) !== JSON.stringify(record)) {
      throw new Error('Conflicting DOFE listing ID in one batch: ' + id);
    }
    uniqueLots.set(id,""")
    # Keep existing collection connections. Only the new, opt-in branch makes ad requests.
    def add(name, template, parameters, **extra):
        source = nodes[template]
        n = {k: copy.deepcopy(source[k]) for k in ("type", "typeVersion", "credentials") if k in source}
        n.update(name=name, id=str(uuid.uuid4()), position=[1520 + 240*(len(wf["nodes"])-len(original["nodes"])), -440],
                 parameters=parameters, **extra)
        wf["nodes"].append(n)
        return name

    def pg(name, query, binding):
        return add(name, "Insert New Lots", {"operation": "executeQuery", "query": read(query),
                   "options": {"queryReplacement": binding}}, executeOnce=True, onError="continueErrorOutput")

    claim = pg("Claim advertisement checks", "claim.sql",
               "={{ ['check-' + $execution.id, 0] }}")
    fetch = add("Fetch matching advertisement", "Discover DoFE Lots", {
        "url": "=https://foreignjob.dofe.gov.np/api/LotSearch/GetLotDetailByID/{{ $json.lot_detail_id }}",
        "authentication": "genericCredentialType", "genericAuthType": "httpBearerAuth",
        "options": {"timeout": 12000, "redirect": {"redirect": {"followRedirects": False}},
                    "batching": {"batch": {"batchSize": 1, "batchInterval": 3000}}}
    }, onError="continueRegularOutput")
    validate = add("Verify advertisement identity", "Extract Unique DOFE Lots",
                   {"mode": "runOnceForAllItems", "jsCode": read("validate.js")}, onError="continueRegularOutput")
    finish = pg("Checkpoint advertisement checks", "finish.sql",
                "={{ [JSON.stringify($('Verify advertisement identity').all().map(i => i.json))] }}")
    # Zero is the off switch. Claiming is enabled only after a source review.
    wf["connections"]["Insert New Lots"]["main"][0].append({"node":claim, "type":"main", "index":0})
    for src, dst in [(claim,fetch),(fetch,validate),(validate,finish)]:
        wf["connections"][src] = {"main": [[{"node":dst, "type":"main", "index":0}]]}
    return wf


if __name__ == "__main__":
    source, target = map(Path, sys.argv[1:3])
    original = json.loads(source.read_text(encoding="utf8"))[0]
    with target.open("x",encoding="utf8") as output:
        json.dump([build(original)], output, ensure_ascii=False, indent=2)
