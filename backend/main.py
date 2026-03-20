"""
main.py — Flask backend v5.
Stack: Python 3.12 · Flask 3.1 · scikit-learn 1.8 · numpy 2.4
"""

import time
import threading
import logging
from typing import Optional

from flask import Flask, request, jsonify

from isp_layer import ISPLayer
from atm_simulator import create_atm_fleet, REGIONS
from monitoring_engine import GlobalMonitoringEngine

logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(name)s | %(message)s")

TICK_INTERVAL = 1.0

_isp_layer:   Optional[ISPLayer]               = None
_atm_fleet:   Optional[dict]                   = None
_engine:      Optional[GlobalMonitoringEngine] = None
_sim_thread:  Optional[threading.Thread]       = None
_sim_running: bool                             = False
_config = {"atm_count": 0, "initialised": False}


def _simulation_loop():
    while _sim_running:
        try:
            for atm in _atm_fleet.values():
                isp = _isp_layer.get(atm.current_isp)
                # Pass isp_layer so ATM can do its own probing
                atm.tick(isp.get_effective_latency(), isp_layer=_isp_layer)
            _engine.process_tick()
        except Exception as exc:
            logging.exception(f"Tick error: {exc}")
        time.sleep(TICK_INTERVAL)


def _bootstrap(atm_count: int):
    global _isp_layer, _atm_fleet, _engine, _sim_thread, _sim_running

    _sim_running = False
    if _sim_thread and _sim_thread.is_alive():
        _sim_thread.join(timeout=3)

    _isp_layer = ISPLayer()
    _atm_fleet = create_atm_fleet(atm_count)

    for atm in _atm_fleet.values():
        _isp_layer.connect_atm(atm.atm_id, atm.current_isp)

    _engine = GlobalMonitoringEngine(_isp_layer, _atm_fleet)
    _config["atm_count"]   = atm_count
    _config["initialised"] = True

    _sim_running = True
    _sim_thread  = threading.Thread(target=_simulation_loop, daemon=True)
    _sim_thread.start()
    logging.info("Simulation started with %d ATMs", atm_count)


app = Flask(__name__)

@app.after_request
def _cors(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response

@app.route("/api/configure", methods=["OPTIONS", "POST"])
def configure():
    if request.method == "OPTIONS": return jsonify({}), 200
    body = request.get_json(force=True) or {}
    atm_count = int(body.get("atm_count", 0))
    if not (4 <= atm_count <= 50):
        return jsonify({"error": "atm_count must be 4–50"}), 400
    _bootstrap(atm_count)
    return jsonify({"status": "initialised", "atm_count": atm_count, "regions": REGIONS})

@app.route("/api/config", methods=["GET"])
def get_config():
    return jsonify(_config)

@app.route("/api/status", methods=["GET"])
def get_status():
    if not _config["initialised"]:
        return jsonify({
            "initialised": False, "atms": {}, "isps": {}, "incidents": [],
            "open_incidents": [], "incident_stats": {}, "engine_events": [],
            "regional_banner": None, "escalated_atms": [], "mitigating_atms": [],
            "alerted_atms": []
        })
    atms = {aid: atm.snapshot() for aid, atm in _atm_fleet.items()}
    eng  = _engine.snapshot()
    return jsonify({
        "initialised":    True,
        "ts":             time.time(),
        "atm_count":      _config["atm_count"],
        "atms":           atms,
        "isps":           eng["isps"],
        "incidents":      eng["incidents"],
        "open_incidents": eng["open_incidents"],
        "incident_stats": eng["incident_stats"],
        "engine_events":  eng["engine_events"],
        "regional_banner":eng["regional_banner"],
        "escalated_atms": eng["escalated_atms"],
        "mitigating_atms":eng["mitigating_atms"],
        "alerted_atms":   eng["alerted_atms"],
    })

@app.route("/api/atm/<atm_id>", methods=["GET"])
def get_atm(atm_id):
    if not _config["initialised"] or atm_id not in _atm_fleet:
        return jsonify({"error": "Not found"}), 404
    return jsonify(_atm_fleet[atm_id].snapshot())

@app.route("/api/atm/<atm_id>/refill", methods=["OPTIONS", "POST"])
def refill(atm_id):
    if request.method == "OPTIONS": return jsonify({}), 200
    if not _config["initialised"] or atm_id not in _atm_fleet:
        return jsonify({"error": "Not found"}), 404
    _engine.manual_refill(atm_id)
    return jsonify({"status": "refill_dispatched", "atm_id": atm_id})

@app.route("/api/atm/<atm_id>/acknowledge", methods=["OPTIONS", "POST"])
def acknowledge(atm_id):
    if request.method == "OPTIONS": return jsonify({}), 200
    if not _config["initialised"] or atm_id not in _atm_fleet:
        return jsonify({"error": "Not found"}), 404
    _engine.acknowledge_escalation(atm_id)
    return jsonify({"status": "acknowledged", "atm_id": atm_id})


def _require_init():
    if not _config["initialised"]:
        return jsonify({"error": "Not initialised"}), 400
    return None

def _get_body():
    return request.get_json(force=True) or {}

def _pick_atm(target_id, fallback_index=0):
    if target_id and target_id in _atm_fleet:
        return target_id
    return list(_atm_fleet.keys())[fallback_index % len(_atm_fleet)]

@app.route("/api/demo/network_failure", methods=["OPTIONS", "POST"])
def demo_network_failure():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    body = _get_body()
    atm_id = _pick_atm(body.get("target_atm"), 0)
    atm = _atm_fleet[atm_id]
    atm.operational_mode = "network_issue"
    atm._last_error_code  = "NET_TIMEOUT"
    atm.latency_ms        = 1200.0
    atm._log("WARN", "[DEMO] Forced network failure")
    return jsonify({"scenario": "network_failure", "atm_id": atm_id})

@app.route("/api/demo/regional_outage", methods=["OPTIONS", "POST"])
def demo_regional_outage():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    body   = _get_body()
    region = body.get("target_region", "NORTH")
    if region not in REGIONS:
        region = REGIONS[0]
    targets = [a for a in _atm_fleet.values() if a.region == region]
    targets = targets[:max(3, min(4, len(targets)))]
    if not targets:
        return jsonify({"error": f"No ATMs in region {region}"}), 400
    for atm in targets:
        atm.operational_mode = "network_issue"
        atm._last_error_code  = "NET_TIMEOUT"
        atm.latency_ms        = 2500.0
        atm._log("WARN", f"[DEMO] Regional outage — {region}")
    return jsonify({"scenario": "regional_outage", "region": region,
                    "affected": [a.atm_id for a in targets]})

@app.route("/api/demo/hardware_failure", methods=["OPTIONS", "POST"])
def demo_hardware_failure():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    body   = _get_body()
    atm_id = _pick_atm(body.get("target_atm"), 2)
    atm    = _atm_fleet[atm_id]
    atm.operational_mode          = "hardware_issue"
    atm._last_error_code           = "DISPENSER_JAM"
    atm.cpu_usage                  = 0.92
    atm.temperature_c              = 58.5
    atm._hardware_failure_count   += 1
    atm._hardware_acknowledged     = False
    atm._log("ERROR", f"[DEMO] Forced hardware failure (incident #{atm._hardware_failure_count})")
    atm.health_state = "RED"
    _engine._escalated_atms.add(atm_id)
    _engine._mitigated_atms.add(atm_id)
    return jsonify({"scenario": "hardware_failure", "atm_id": atm_id})

@app.route("/api/demo/cash_depletion", methods=["OPTIONS", "POST"])
def demo_cash_depletion():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    body   = _get_body()
    atm_id = _pick_atm(body.get("target_atm"), 4)
    atm    = _atm_fleet[atm_id]
    atm.cash_balance      = 0.01
    atm._last_error_code  = "CASH_EMPTY"
    atm._log("WARN", "[DEMO] Cash drained to 1%")
    return jsonify({"scenario": "cash_depletion", "atm_id": atm_id})

@app.route("/api/demo/isp_degradation", methods=["OPTIONS", "POST"])
def demo_isp_degradation():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    body   = _get_body()
    isp_id = body.get("target_isp", "ISP_A")
    if isp_id not in ("ISP_A", "ISP_B"):
        return jsonify({"error": "target_isp must be ISP_A or ISP_B"}), 400
    _isp_layer.get(isp_id).set_degraded()
    affected = [a.atm_id for a in _atm_fleet.values() if a.current_isp == isp_id]
    return jsonify({"scenario": "isp_degradation", "isp": isp_id, "affected_atms": len(affected)})

@app.route("/api/demo/reset", methods=["OPTIONS", "POST"])
def demo_reset():
    if request.method == "OPTIONS": return jsonify({}), 200
    err = _require_init()
    if err: return err
    for atm in _atm_fleet.values():
        atm.operational_mode     = "normal"
        atm.cash_balance         = 0.80
        atm.cpu_usage            = 0.22
        atm.temperature_c        = 32.0
        atm.health_state         = "GREEN"
        atm._last_error_code     = "NONE"
        atm.health_trend         = 0.0
        atm._failure_window.clear()
        atm._command_queue.clear()
        atm._health_score_history.clear()
    _isp_layer.get("ISP_A").recover()
    _isp_layer.get("ISP_B").recover()
    _engine._escalated_atms.clear()
    _engine._mitigated_atms.clear()
    _engine._alerted_atms.clear()
    _engine._worsening_streak.clear()
    _engine._pending_mitigations.clear()
    _engine._pending_confirmations.clear()
    return jsonify({"status": "reset_complete"})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=False, threaded=True)
