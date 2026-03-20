"""
atm_simulator.py — Stateful ATM simulation v5.

Changes in v5:
  - Hardware NEVER self-heals, requires human HUMAN_FIX_HARDWARE command
  - Smart ISP probing: every 30s each ATM checks if it should switch ISP (latency-based)
  - Predictive health scoring with trend detection
  - Richer metric simulation for better ML signal
  - Faster transaction throughput to keep failure window responsive
"""

import time
import random
from collections import deque
from dataclasses import dataclass, field
from typing import Deque, List, Optional, Dict

from ml_classifier import classify, infer_error_code

FAILURE_PROBS = {
    "NETWORK_FAILURE":  0.005,
    "HARDWARE_FAILURE": 0.002,
}
RECOVERY_PROBS = {
    "NETWORK_FAILURE": 0.06,   # ~16s average self-heal
}

ISP_PROBE_INTERVAL = 30   # ticks between smart ISP latency checks per ATM


@dataclass
class ATMLog:
    ts: float
    level: str
    message: str

    def to_dict(self):
        return {"ts": self.ts, "level": self.level, "message": self.message}


@dataclass
class ATM:
    atm_id: str
    region: str
    primary_isp: str = "ISP_A"
    backup_isp:  str = "ISP_B"

    current_isp:          str   = "ISP_A"
    cash_balance:         float = 1.0
    latency_ms:           float = 175.0
    cpu_usage:            float = 0.22
    temperature_c:        float = 32.0
    rolling_failure_rate: float = 0.0
    operational_mode:     str   = "normal"

    # internal
    _failure_window:       Deque[float] = field(default_factory=lambda: deque(maxlen=60))
    _latency_history:      List[float]  = field(default_factory=list)
    _failure_rate_history: List[float]  = field(default_factory=list)
    _cash_history:         List[float]  = field(default_factory=list)
    _logs:                 Deque        = field(default_factory=lambda: deque(maxlen=200))
    _command_queue:        List[dict]   = field(default_factory=list)
    _tick_count:           int          = 0
    _isp_probe_offset:     int          = 0   # stagger probes across fleet

    # Hardware failure state — never self-heals
    _hardware_failure_count: int  = 0
    _hardware_acknowledged:  bool = False

    # Predictive: rolling trend of health_score
    _health_score_history: List[float] = field(default_factory=list)
    health_trend:          float       = 0.0  # positive = worsening

    # ML state
    health_score:             float = 0.0
    health_state:             str   = "GREEN"
    root_cause:               str   = "NORMAL_OPERATION"
    root_cause_confidence:    float = 1.0
    root_cause_probabilities: dict  = field(default_factory=dict)

    _last_error_code: str = "NONE"

    def _log(self, level: str, msg: str):
        self._logs.appendleft(ATMLog(ts=time.time(), level=level, message=msg))

    def _simulate_transaction(self):
        if self.operational_mode in ("network_issue", "hardware_issue", "maintenance"):
            self._failure_window.append(1)
            self._log("ERROR", f"Transaction FAILED — mode={self.operational_mode}")
            return
        if self.cash_balance <= 0.03:
            self.operational_mode = "maintenance"
            self._last_error_code  = "CASH_EMPTY"
            self._log("CRITICAL", "Cash depleted → entering MAINTENANCE mode")
            return
        # Realistic transaction: 2–3 transactions/tick, varying withdrawal size
        txn_count = random.randint(1, 3)
        for _ in range(txn_count):
            amount = random.uniform(0.0003, 0.0015)
            self.cash_balance = max(0.0, self.cash_balance - amount)
        self._failure_window.append(0)
        self._log("INFO", f"Withdrawal OK ×{txn_count} — cash={self.cash_balance:.1%}")

    def _maybe_enter_failure(self):
        if self.operational_mode != "normal":
            return
        r = random.random()
        if r < FAILURE_PROBS["HARDWARE_FAILURE"]:
            self.operational_mode        = "hardware_issue"
            self._last_error_code        = "DISPENSER_JAM"
            self._hardware_failure_count += 1
            self._hardware_acknowledged  = False
            self._log("ERROR", f"Hardware fault — DISPENSER_JAM (incident #{self._hardware_failure_count})")
        elif r < FAILURE_PROBS["HARDWARE_FAILURE"] + FAILURE_PROBS["NETWORK_FAILURE"]:
            self.operational_mode = "network_issue"
            self._last_error_code  = "NET_TIMEOUT"
            self._log("WARN", "Network failure — NET_TIMEOUT")

    def _maybe_self_heal(self):
        # Network only — hardware NEVER self-heals
        if self.operational_mode == "network_issue":
            if random.random() < RECOVERY_PROBS["NETWORK_FAILURE"]:
                self.operational_mode = "normal"
                self._last_error_code  = "NONE"
                self._log("INFO", "Network self-healed")

    def _update_metrics(self, isp_latency: float):
        if self.operational_mode == "network_issue":
            target_lat = random.gauss(1186, 280)
        elif self.operational_mode == "hardware_issue":
            target_lat = isp_latency + random.gauss(0, 8)
        else:
            target_lat = isp_latency + random.gauss(0, 10)
        self.latency_ms = max(1.0, self.latency_ms * 0.7 + target_lat * 0.3)

        if self.operational_mode == "hardware_issue":
            target_cpu = random.gauss(0.905, 0.05)
        else:
            target_cpu = random.gauss(0.21, 0.04)
        self.cpu_usage = max(0.05, min(1.0, self.cpu_usage * 0.8 + target_cpu * 0.2))

        if self.operational_mode == "hardware_issue":
            target_temp = random.gauss(57.3, 3.0)
        else:
            target_temp = 30.0 + self.cpu_usage * 8 + random.gauss(0, 0.6)
        self.temperature_c = self.temperature_c * 0.85 + target_temp * 0.15

        self.rolling_failure_rate = (
            sum(self._failure_window) / len(self._failure_window)
            if self._failure_window else 0.0
        )

        self._latency_history.append(round(self.latency_ms, 1))
        if len(self._latency_history) > 30:
            self._latency_history.pop(0)
        self._failure_rate_history.append(round(self.rolling_failure_rate, 3))
        if len(self._failure_rate_history) > 30:
            self._failure_rate_history.pop(0)
        self._cash_history.append(round(self.cash_balance, 3))
        if len(self._cash_history) > 30:
            self._cash_history.pop(0)

    def _run_ml_classification(self):
        error_code = infer_error_code(self.operational_mode, self.cash_balance)
        self._last_error_code = error_code
        label, confidence, proba_dict = classify(
            latency_ms=self.latency_ms,
            cpu_usage=self.cpu_usage,
            cash_balance=self.cash_balance,
            temperature_c=self.temperature_c,
            is_failed=(self.operational_mode != "normal"),
            error_code=error_code,
            atm_id=self.atm_id,
        )
        self.root_cause = label
        self.root_cause_confidence = confidence
        self.root_cause_probabilities = proba_dict

    def _compute_health_score(self) -> float:
        norm_latency = min(1.0, self.latency_ms / 3500.0)
        score = (
            0.40 * self.rolling_failure_rate
            + 0.28 * norm_latency
            + 0.18 * self.cpu_usage
            + 0.08 * (1.0 - self.cash_balance)
            + 0.06 * min(1.0, max(0.0, self.health_trend * 10))
        )
        return round(min(1.0, score), 4)

    def _compute_trend(self):
        """Compute worsening trend from last 10 health scores."""
        h = self._health_score_history
        if len(h) < 5:
            self.health_trend = 0.0
            return
        recent = h[-5:]
        older  = h[-10:-5] if len(h) >= 10 else h[:5]
        self.health_trend = max(0.0, sum(recent) / len(recent) - sum(older) / len(older))

    def _map_health_state(self) -> str:
        if self.operational_mode == "maintenance":
            return "GREY"
        if self.health_state == "BLUE":
            return "BLUE"
        rc = self.root_cause
        if rc == "HARDWARE_FAILURE" and self.root_cause_confidence > 0.65:
            return "RED"
        if rc == "REGIONAL_OUTAGE":
            return "RED"
        if self.health_score >= 0.68:
            return "RED"
        if self.health_score >= 0.48:
            return "ORANGE"
        if self.health_score >= 0.28:
            return "YELLOW"
        return "GREEN"

    def enqueue_command(self, cmd: dict):
        self._command_queue.append(cmd)

    def _process_commands(self):
        executed = []
        for cmd in list(self._command_queue):
            t = cmd.get("type")
            if t == "SWITCH_ISP":
                self.current_isp = cmd["isp"]
                self.health_state = "BLUE"
                self._log("INFO", f"ISP switched → {cmd['isp']}")
                executed.append(cmd)
            elif t == "RESTART_SERVICE":
                if self.operational_mode == "network_issue":
                    self.operational_mode = "normal"
                    self._last_error_code  = "NONE"
                    self._log("INFO", "Service restart — network cleared")
                elif self.operational_mode == "hardware_issue":
                    self._log("WARN", "Remote restart FAILED — hardware issue requires on-site technician")
                executed.append(cmd)
            elif t == "REFILL_CASH":
                self.cash_balance     = 1.0
                self.operational_mode = "normal"
                self._last_error_code  = "NONE"
                self._log("INFO", "Cash refilled to 100%")
                executed.append(cmd)
            elif t == "CLEAR_BLUE":
                if self.health_state == "BLUE" and self.operational_mode == "normal":
                    self.health_state = "GREEN"
                executed.append(cmd)
            elif t == "HUMAN_FIX_HARDWARE":
                if self.operational_mode == "hardware_issue":
                    self.operational_mode    = "normal"
                    self._last_error_code    = "NONE"
                    self._hardware_acknowledged = True
                    self.cpu_usage           = 0.22
                    self.temperature_c       = 32.0
                    self._failure_window.clear()
                    self._log("INFO", f"Technician fixed hardware (incident #{self._hardware_failure_count})")
                self.health_state = "GREEN"
                executed.append(cmd)
        self._command_queue = [c for c in self._command_queue if c not in executed]

    def tick(self, isp_latency: float, isp_layer=None):
        self._tick_count += 1
        self._process_commands()
        self._maybe_enter_failure()
        self._maybe_self_heal()

        # Smart ISP probing every ISP_PROBE_INTERVAL ticks (staggered by offset)
        if (isp_layer is not None
                and self.operational_mode == "normal"
                and (self._tick_count + self._isp_probe_offset) % ISP_PROBE_INTERVAL == 0):
            best = isp_layer.best_isp_for(self.current_isp, self.backup_isp)
            if best != self.current_isp:
                self._log("INFO", f"Latency probe: switching {self.current_isp}→{best} (better latency)")
                isp_layer.switch_atm(self.atm_id, self.current_isp, best)
                self.enqueue_command({"type": "SWITCH_ISP", "isp": best})

        self._simulate_transaction()
        self._update_metrics(isp_latency)
        self._run_ml_classification()

        self.health_score = self._compute_health_score()

        # Trend tracking
        self._health_score_history.append(self.health_score)
        if len(self._health_score_history) > 20:
            self._health_score_history.pop(0)
        self._compute_trend()

        if self.health_state != "BLUE":
            self.health_state = self._map_health_state()
        if (self.health_state == "BLUE"
                and self.operational_mode == "normal"
                and self.health_score < 0.14):
            self.health_state = "GREEN"

    def snapshot(self) -> dict:
        return {
            "atm_id":                   self.atm_id,
            "region":                   self.region,
            "current_isp":              self.current_isp,
            "primary_isp":              self.primary_isp,
            "backup_isp":               self.backup_isp,
            "cash_balance":             round(self.cash_balance, 4),
            "latency_ms":               round(self.latency_ms, 2),
            "cpu_usage":                round(self.cpu_usage, 4),
            "temperature_c":            round(self.temperature_c, 1),
            "rolling_failure_rate":     round(self.rolling_failure_rate, 4),
            "operational_mode":         self.operational_mode,
            "health_score":             self.health_score,
            "health_trend":             round(self.health_trend, 4),
            "health_state":             self.health_state,
            "root_cause":               self.root_cause,
            "root_cause_confidence":    self.root_cause_confidence,
            "root_cause_probabilities": self.root_cause_probabilities,
            "last_error_code":          self._last_error_code,
            "hardware_failure_count":   self._hardware_failure_count,
            "latency_history":          list(self._latency_history),
            "failure_rate_history":     list(self._failure_rate_history),
            "cash_history":             list(self._cash_history),
            "logs":                     [l.to_dict() for l in list(self._logs)[:30]],
        }


REGIONS = ["NORTH", "SOUTH", "EAST", "WEST", "CENTRAL"]

def create_atm_fleet(count: int) -> Dict[str, "ATM"]:
    fleet: Dict[str, ATM] = {}
    for i in range(count):
        atm_id  = f"ATM-{i+1:03d}"
        region  = REGIONS[i % len(REGIONS)]
        primary = "ISP_A" if i % 3 != 0 else "ISP_B"
        backup  = "ISP_B" if primary == "ISP_A" else "ISP_A"
        atm = ATM(
            atm_id=atm_id,
            region=region,
            primary_isp=primary,
            backup_isp=backup,
            current_isp=primary,
            cash_balance=random.uniform(0.60, 0.95),
            _isp_probe_offset=i,   # stagger so all ATMs don't probe simultaneously
        )
        fleet[atm_id] = atm
    return fleet
