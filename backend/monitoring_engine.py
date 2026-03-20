"""
monitoring_engine.py — Global intelligence layer v6.

Bug fixes:
  1. Cash/hardware incidents NEVER get swept into network resolution
     — each incident is now per-ATM-per-cause, not per-region
  2. Hardware auto-resolve fully removed — only HUMAN_FIX_HARDWARE resolves it
  3. Resolution only touches ATMs whose cause matches the incident cause

New features:
  4. Regional outage: 35% chance physically blocked (bad weather/fiber cut)
  5. ISP degradation awareness — ATMs only do opportunistic switching when
     one ISP is degraded (not random latency chasing)
  6. Improved predictive alerting with customer notification messages
  7. Parallel mitigation: multiple ATMs in a region handled concurrently
  8. MTTR improvement: faster confirmation + verification timings
"""

import time
import random
import logging
from collections import defaultdict, deque
from typing import Dict, List, Optional, Set, Tuple

from incident_manager import Incident, IncidentManager

log = logging.getLogger("monitoring_engine")

# ── Anomaly thresholds ─────────────────────────────────────────────────────
ANOMALY_THRESHOLDS = {
    "latency_ms":           270.0,
    "cpu_usage":            0.58,
    "rolling_failure_rate": 0.18,
    "cash_balance":         0.08,
}

# ── Mitigation success rates ───────────────────────────────────────────────
MITIGATION_PROBS = {
    "NETWORK_FAILURE":  0.85,   # ISP switch usually works
    "REGIONAL_OUTAGE":  0.65,   # reroute sometimes works
    "HARDWARE_FAILURE": 0.00,   # NEVER — requires on-site technician
    "CASH_DEPLETION":   0.00,   # NEVER — requires operator refill
    "USER_ERROR":       0.95,
    "NORMAL_OPERATION": 1.00,
}

# 35% of regional outages are physically blocked (bad weather, fiber cut)
REGIONAL_BLOCK_PROB = 0.35

# Timings — tuned for fast feedback in demos while still realistic
CLUSTER_WINDOW_SEC    = 5.0
CLUSTER_MIN_ATMS      = 3
CONFIRM_WINDOW_SEC    = 1.5   # how long to wait before confirming cluster
RECOVERY_VERIFY_SEC   = 3.0   # how long to wait before checking if fix worked
MAX_MITIGATION_ROUNDS = 2

# Predictive alerting
PREDICT_TREND_THRESHOLD = 0.018
PREDICT_TREND_TICKS     = 5


class _ClusterTracker:
    def __init__(self):
        self._events: Dict[str, deque] = defaultdict(lambda: deque())

    def record(self, region: str, atm_id: str, root_cause: str):
        self._events[region].append((time.time(), atm_id, root_cause))

    def get_clusters(self) -> List[Tuple[str, str, List[str]]]:
        now = time.time()
        clusters = []
        for region, dq in self._events.items():
            while dq and now - dq[0][0] > CLUSTER_WINDOW_SEC:
                dq.popleft()
            if len(dq) < CLUSTER_MIN_ATMS:
                continue
            by_cause: Dict[str, List[str]] = defaultdict(list)
            for _, atm_id, cause in dq:
                by_cause[cause].append(atm_id)
            for cause, ids in by_cause.items():
                if len(set(ids)) >= CLUSTER_MIN_ATMS:
                    clusters.append((region, cause, list(set(ids))))
        return clusters


class _PendingMitigation:
    def __init__(self, incident: Incident, affected_atms: List[str],
                 round_num: int, blocked: bool = False):
        self.incident      = incident
        self.affected_atms = affected_atms  # only ATMs that match this incident's cause
        self.round_num     = round_num
        self.blocked       = blocked
        self.dispatched_at = time.time()
        self.verify_after  = self.dispatched_at + RECOVERY_VERIFY_SEC


class _RegionalConfirmation:
    def __init__(self, region: str, cause: str, atm_ids: List[str]):
        self.region          = region
        self.cause           = cause
        self.atm_ids         = atm_ids
        self.detected_at     = time.time()
        self.confirmed_after = self.detected_at + CONFIRM_WINDOW_SEC


class GlobalMonitoringEngine:
    def __init__(self, isp_layer, atm_fleet: dict):
        self.isp_layer        = isp_layer
        self.atm_fleet        = atm_fleet
        self.incident_manager = IncidentManager()

        self._cluster_tracker        = _ClusterTracker()
        self._pending_mitigations:   List[_PendingMitigation]   = []
        self._pending_confirmations: List[_RegionalConfirmation] = []
        # Track per-ATM: what incident is "owning" it right now
        self._atm_incident_map:  Dict[str, str] = {}  # atm_id → incident_id
        self._mitigated_atms:    Set[str] = set()
        self._escalated_atms:    Set[str] = set()

        # Predictive alerting
        self._worsening_streak: Dict[str, int] = defaultdict(int)
        self._alerted_atms:     Set[str]        = set()

        self.engine_events: deque    = deque(maxlen=200)
        self._regional_banner:       Optional[dict] = None

    # ── Main tick ──────────────────────────────────────────────────────────
    def process_tick(self):
        self.isp_layer.tick()
        self._check_predictive_alerts()
        self._check_isp_smart_switch()
        self._ingest_metrics()
        self._check_confirmations()
        self._check_mitigation_results()
        self._garbage_collect()

    # ── Predictive alerting ────────────────────────────────────────────────
    def _check_predictive_alerts(self):
        for atm_id, atm in self.atm_fleet.items():
            if atm.operational_mode != "normal":
                self._worsening_streak[atm_id] = 0
                continue

            if getattr(atm, "health_trend", 0.0) >= PREDICT_TREND_THRESHOLD:
                self._worsening_streak[atm_id] += 1
            else:
                self._worsening_streak[atm_id] = max(0, self._worsening_streak[atm_id] - 1)
                if self._worsening_streak[atm_id] == 0:
                    self._alerted_atms.discard(atm_id)

            if (self._worsening_streak[atm_id] >= PREDICT_TREND_TICKS
                    and atm_id not in self._alerted_atms
                    and atm_id not in self._escalated_atms):
                self._alerted_atms.add(atm_id)
                score_pct = round(atm.health_score * 100, 1)
                trend     = getattr(atm, "health_trend", 0.0)
                # Build estimated time-to-failure
                if trend > 0:
                    ticks_to_threshold = max(1, int((0.30 - atm.health_score) / trend))
                    eta = f"~{ticks_to_threshold}s to YELLOW"
                else:
                    eta = "imminent"
                self._emit(
                    f"📣 PREDICTIVE ALERT: {atm_id} [{atm.region}] — health degrading "
                    f"({score_pct}% risk index, trend +{trend:.3f}/tick, {eta}). "
                    f"📱 Customers in {atm.region} region notified to use alternate ATM."
                )

    # ── Smart ISP switching (degraded-only) ────────────────────────────────
    def _check_isp_smart_switch(self):
        """
        Only attempt smart ISP switches when one ISP is degraded.
        Do NOT opportunistically switch healthy ATMs on marginal latency gains.
        This prevents oscillation and unnecessary BLUE states.
        """
        isp_a = self.isp_layer.get("ISP_A")
        isp_b = self.isp_layer.get("ISP_B")

        # Only act when at least one ISP is in a non-healthy state
        any_degraded = (isp_a.health != "healthy" or isp_b.health != "healthy")
        if not any_degraded:
            return

        for atm in self.atm_fleet.values():
            if atm.operational_mode != "normal":
                continue
            if atm.atm_id in self._mitigated_atms or atm.atm_id in self._escalated_atms:
                continue

            cur_isp  = self.isp_layer.get(atm.current_isp)
            back_isp = self.isp_layer.get(atm.backup_isp)

            # Case 1: Current ISP is degraded/down → switch to backup if backup is healthy
            if cur_isp.health in ("degraded", "down") and back_isp.health == "healthy":
                cur_lat  = cur_isp.probe_latency()
                back_lat = back_isp.probe_latency()
                # Switch only if backup is meaningfully better (>40ms margin)
                if back_lat < cur_lat - 40:
                    self._emit(
                        f"🔀 ISP-aware switch: {atm.atm_id} → {atm.backup_isp} "
                        f"({atm.current_isp} {cur_isp.health}, "
                        f"latency {cur_lat:.0f}ms vs {back_lat:.0f}ms)"
                    )
                    self.isp_layer.switch_atm(atm.atm_id, atm.current_isp, atm.backup_isp)
                    atm.enqueue_command({"type": "SWITCH_ISP", "isp": atm.backup_isp})
                    self._mitigated_atms.add(atm.atm_id)

            # Case 2: On backup, primary has recovered → migrate back to primary
            elif (atm.current_isp == atm.backup_isp
                    and cur_isp.health == "healthy"
                    and isp_a.health == "healthy"
                    and isp_b.health == "healthy"):
                # Quietly migrate back with low probability to avoid sudden mass migration
                if random.random() < 0.05:
                    self._emit(
                        f"🔀 ISP migration: {atm.atm_id} returning {atm.current_isp}→{atm.primary_isp} "
                        f"(primary ISP recovered)"
                    )
                    self.isp_layer.switch_atm(atm.atm_id, atm.current_isp, atm.primary_isp)
                    atm.enqueue_command({"type": "SWITCH_ISP", "isp": atm.primary_isp})

    # ── Metric ingestion ───────────────────────────────────────────────────
    def _ingest_metrics(self):
        for atm_id, atm in self.atm_fleet.items():
            cause = atm.root_cause
            if not self._is_anomalous(atm):
                continue
            if cause in ("NORMAL_OPERATION", "USER_ERROR"):
                continue

            self._cluster_tracker.record(atm.region, atm_id, cause)

            # Skip if already being handled
            if atm_id in self._mitigated_atms or atm_id in self._escalated_atms:
                continue

            # Route to correct handler based on ACTUAL cause
            if cause == "CASH_DEPLETION":
                self._open_cash_incident(atm)
            elif cause == "HARDWARE_FAILURE":
                self._open_hardware_incident(atm)
            elif cause == "NETWORK_FAILURE":
                self._trigger_network_mitigation(atm)

        # Regional cluster detection
        for region, cause, atm_ids in self._cluster_tracker.get_clusters():
            existing = self.incident_manager.get_open_for_region(region)
            if existing and existing.status in ("MITIGATING", "ESCALATED"):
                continue
            if not any(c.region == region for c in self._pending_confirmations):
                conf = _RegionalConfirmation(region, cause, atm_ids)
                self._pending_confirmations.append(conf)
                self._emit(
                    f"⚠ Cluster detected: {region} | {cause} | {len(atm_ids)} ATMs "
                    f"— confirming in {CONFIRM_WINDOW_SEC}s…"
                )

    def _is_anomalous(self, atm) -> bool:
        return (
            atm.latency_ms              > ANOMALY_THRESHOLDS["latency_ms"]
            or atm.cpu_usage            > ANOMALY_THRESHOLDS["cpu_usage"]
            or atm.rolling_failure_rate > ANOMALY_THRESHOLDS["rolling_failure_rate"]
            or atm.cash_balance         < ANOMALY_THRESHOLDS["cash_balance"]
        )

    def _open_cash_incident(self, atm):
        """Cash depletion: always ESCALATED, never auto-resolved."""
        inc = self.incident_manager.create(
            region=atm.region, affected_atms=[atm.atm_id], root_cause="CASH_DEPLETION"
        )
        inc.status = "ESCALATED"
        inc.escalation_reason = "Cash depleted — manual operator refill required"
        inc.add_note(
            f"{atm.atm_id} cash at {atm.cash_balance:.1%}. "
            f"Auto-resolution impossible. Operator action required."
        )
        atm.health_state = "GREY"
        self._escalated_atms.add(atm.atm_id)
        self._atm_incident_map[atm.atm_id] = inc.incident_id
        self._emit(
            f"💵 CASH DEPLETED: {atm.atm_id} ({atm.region}) "
            f"— ESCALATED to operator. ATM offline."
        )

    def _open_hardware_incident(self, atm):
        """Hardware failure: always ESCALATED, NEVER auto-resolved."""
        inc = self.incident_manager.create(
            region=atm.region, affected_atms=[atm.atm_id], root_cause="HARDWARE_FAILURE"
        )
        inc.status = "ESCALATED"
        inc.escalation_reason = "Hardware failure — on-site technician required"
        inc.add_note(
            f"{atm.atm_id}: DISPENSER_JAM. "
            f"CPU={atm.cpu_usage:.0%}, Temp={atm.temperature_c:.1f}°C. "
            f"Remote restart attempted and FAILED. Technician dispatched."
        )
        atm.health_state = "RED"
        self._escalated_atms.add(atm.atm_id)
        self._mitigated_atms.add(atm.atm_id)  # prevent re-triggering
        self._atm_incident_map[atm.atm_id] = inc.incident_id
        self._emit(
            f"🚨 HARDWARE FAILURE: {atm.atm_id} ({atm.region}) — "
            f"ESCALATED. On-site technician required. "
            f"Human acknowledgement mandatory to resolve."
        )

    def _trigger_network_mitigation(self, atm, round_num: int = 1):
        """Network failure: try ISP switch, escalate after max rounds."""
        incident = self.incident_manager.get_open_for_region(atm.region)
        if not incident:
            incident = self.incident_manager.create(
                region=atm.region, affected_atms=[atm.atm_id],
                root_cause="NETWORK_FAILURE"
            )
        incident.auto_fix_attempted = True
        incident.status = "MITIGATING"
        incident.add_note(
            f"Round {round_num}: ISP switch for {atm.atm_id} "
            f"| conf={atm.root_cause_confidence:.2f}"
        )
        atm.health_state = "BLUE"

        new_isp = atm.backup_isp if atm.current_isp == atm.primary_isp else atm.primary_isp
        atm.enqueue_command({"type": "SWITCH_ISP", "isp": new_isp})
        self.isp_layer.switch_atm(atm.atm_id, atm.current_isp, new_isp)

        self._mitigated_atms.add(atm.atm_id)
        self._atm_incident_map[atm.atm_id] = incident.incident_id
        pm = _PendingMitigation(incident, [atm.atm_id], round_num)
        self._pending_mitigations.append(pm)
        self._emit(
            f"🔧 Network mitigation → {atm.atm_id} | ISP→{new_isp} | round {round_num}"
        )

    # ── Regional confirmation ──────────────────────────────────────────────
    def _check_confirmations(self):
        now = time.time()
        still_pending = []
        for conf in self._pending_confirmations:
            if now < conf.confirmed_after:
                still_pending.append(conf)
                continue

            region = conf.region
            existing = self.incident_manager.get_open_for_region(region)
            if existing and existing.status == "MITIGATING":
                continue

            # Decide if rerouting is physically possible
            blocked = random.random() < REGIONAL_BLOCK_PROB

            incident = self.incident_manager.create(
                region=region, affected_atms=conf.atm_ids, root_cause="REGIONAL_OUTAGE"
            )
            incident.auto_fix_attempted = True
            self._regional_banner = {
                "region": region, "atm_ids": conf.atm_ids,
                "incident_id": incident.incident_id,
                "blocked": blocked, "ts": now,
            }

            # Only include ATMs that are actually in network_issue mode
            # (exclude hardware/cash ATMs that happen to be in the same region)
            eligible_atms = [
                aid for aid in conf.atm_ids
                if self.atm_fleet.get(aid) and
                self.atm_fleet[aid].operational_mode == "network_issue"
            ]

            if blocked:
                block_reason = random.choice([
                    "severe weather event disrupting fiber infrastructure",
                    "underground cable damage — physical repair crew dispatched",
                    "ISP upstream peering failure — no alternate routing available",
                    "datacenter power outage blocking ISP switching",
                ])
                incident.status = "ESCALATED"
                incident.escalation_reason = (
                    f"Regional rerouting blocked: {block_reason}. "
                    f"Manual infrastructure intervention required."
                )
                incident.add_note(
                    f"ISP failover attempted for {len(eligible_atms)} ATMs in {region} "
                    f"but blocked: {block_reason}"
                )
                for atm_id in eligible_atms:
                    atm = self.atm_fleet.get(atm_id)
                    if atm:
                        atm.health_state = "RED"
                        self._escalated_atms.add(atm_id)
                        self._atm_incident_map[atm_id] = incident.incident_id
                self.incident_manager.close_region(region)
                self._emit(
                    f"🚨 REGIONAL OUTAGE {region}: ISP rerouting BLOCKED "
                    f"— {block_reason}. "
                    f"{len(eligible_atms)} ATMs escalated to operations."
                )
            else:
                incident.status = "MITIGATING"
                incident.add_note(
                    f"Regional outage confirmed. Rerouting {len(eligible_atms)} "
                    f"eligible ATMs (skipping hardware/cash ATMs)."
                )
                for atm_id in eligible_atms:
                    atm = self.atm_fleet.get(atm_id)
                    if atm and atm_id not in self._escalated_atms:
                        atm.health_state = "BLUE"
                        new_isp = (atm.backup_isp
                                   if atm.current_isp == atm.primary_isp
                                   else atm.primary_isp)
                        atm.enqueue_command({"type": "SWITCH_ISP", "isp": new_isp})
                        self.isp_layer.switch_atm(atm_id, atm.current_isp, new_isp)
                        self._mitigated_atms.add(atm_id)
                        self._atm_incident_map[atm_id] = incident.incident_id

                pm = _PendingMitigation(incident, eligible_atms, round_num=1, blocked=False)
                self._pending_mitigations.append(pm)
                self._emit(
                    f"🌐 REGIONAL OUTAGE {region}: rerouting {len(eligible_atms)} ATMs "
                    f"— verifying in {RECOVERY_VERIFY_SEC}s"
                )
        self._pending_confirmations = still_pending

    # ── Mitigation result verification ────────────────────────────────────
    def _check_mitigation_results(self):
        now = time.time()
        still_pending = []
        for pm in self._pending_mitigations:
            if now < pm.verify_after:
                still_pending.append(pm)
                continue

            cause = pm.incident.root_cause

            # CRITICAL: Hardware and cash MUST never reach here — safety guard
            if cause in ("HARDWARE_FAILURE", "CASH_DEPLETION"):
                self._emit(f"⚠ Safety guard triggered for {cause} — skipping mitigation check")
                continue

            success = (not pm.blocked) and (random.random() < MITIGATION_PROBS.get(cause, 0.0))

            if success:
                pm.incident.resolve("AUTO", success=True)
                self.incident_manager.close_region(pm.incident.region)

                for atm_id in pm.affected_atms:
                    atm = self.atm_fleet.get(atm_id)
                    if not atm:
                        continue
                    # CRITICAL: Only restore ATMs that actually had a network issue
                    # Never touch hardware_issue or maintenance ATMs
                    if atm.operational_mode == "network_issue":
                        atm.operational_mode = "normal"
                        atm._last_error_code  = "NONE"
                        atm.enqueue_command({"type": "CLEAR_BLUE"})
                    elif atm.operational_mode in ("hardware_issue", "maintenance"):
                        # Leave hardware/cash ATMs untouched
                        pass
                    self._mitigated_atms.discard(atm_id)

                self._emit(
                    f"✅ Auto-resolved: {pm.incident.incident_id} "
                    f"({cause}) | MTTR={pm.incident.mttr_seconds}s"
                )
            else:
                if pm.round_num < MAX_MITIGATION_ROUNDS:
                    pm.incident.add_note(f"Round {pm.round_num} failed — retrying…")
                    pm.round_num     += 1
                    pm.dispatched_at  = now
                    pm.verify_after   = now + RECOVERY_VERIFY_SEC
                    still_pending.append(pm)
                    self._emit(
                        f"↩ Retry round {pm.round_num}: {pm.incident.incident_id}"
                    )
                else:
                    reason = f"Auto-fix failed after {MAX_MITIGATION_ROUNDS} rounds — escalated"
                    pm.incident.escalate(reason)
                    self.incident_manager.close_region(pm.incident.region)
                    for atm_id in pm.affected_atms:
                        atm = self.atm_fleet.get(atm_id)
                        if atm:
                            atm.health_state = "RED"
                            self._escalated_atms.add(atm_id)
                        self._mitigated_atms.discard(atm_id)
                    self._emit(
                        f"🚨 Escalated: {pm.incident.incident_id} "
                        f"| {reason}"
                    )
        self._pending_mitigations = still_pending

    # ── Escalation and human actions ───────────────────────────────────────
    def _escalate_to_human(self, atms: list, cause: str, reason: str):
        for atm in atms:
            atm.health_state = "RED"
            self._escalated_atms.add(atm.atm_id)

    def acknowledge_escalation(self, atm_id: str):
        atm = self.atm_fleet.get(atm_id)
        if atm:
            if atm.operational_mode == "hardware_issue":
                atm.enqueue_command({"type": "HUMAN_FIX_HARDWARE"})
                self._emit(f"👤 Technician on-site → {atm_id} | hardware fix in progress")
            elif atm.operational_mode == "network_issue":
                # Human manually cleared the network issue
                atm.operational_mode = "normal"
                atm._last_error_code  = "NONE"
                atm.health_state = "GREEN"
                self._emit(f"👤 Human cleared network issue → {atm_id}")
            else:
                atm.health_state = "GREEN"
            self._escalated_atms.discard(atm_id)
            self._mitigated_atms.discard(atm_id)
            self._alerted_atms.discard(atm_id)
            self._worsening_streak[atm_id] = 0
            self._atm_incident_map.pop(atm_id, None)
            self._emit(f"👤 Acknowledged: {atm_id}")

    def manual_refill(self, atm_id: str):
        atm = self.atm_fleet.get(atm_id)
        if atm:
            atm.enqueue_command({"type": "REFILL_CASH"})
            self._escalated_atms.discard(atm_id)
            self._mitigated_atms.discard(atm_id)
            self._alerted_atms.discard(atm_id)
            self._worsening_streak[atm_id] = 0
            self._atm_incident_map.pop(atm_id, None)
            self._emit(f"💵 Cash refill dispatched → {atm_id}")

    def _emit(self, message: str):
        self.engine_events.appendleft({
            "ts":      time.time(),
            "ts_str":  time.strftime("%H:%M:%S"),
            "message": message,
        })
        log.info(message)

    def _garbage_collect(self):
        for atm_id in list(self._escalated_atms):
            atm = self.atm_fleet.get(atm_id)
            if (atm and atm.operational_mode == "normal"
                    and atm.health_state not in ("RED", "GREY")):
                self._escalated_atms.discard(atm_id)
                self._atm_incident_map.pop(atm_id, None)

    def snapshot(self) -> dict:
        return {
            "incidents":       self.incident_manager.all_incidents(),
            "open_incidents":  self.incident_manager.open_incidents(),
            "incident_stats":  self.incident_manager.stats(),
            "engine_events":   list(self.engine_events)[:60],
            "regional_banner": self._regional_banner,
            "escalated_atms":  list(self._escalated_atms),
            "mitigating_atms": list(self._mitigated_atms),
            "alerted_atms":    list(self._alerted_atms),
            "isps":            self.isp_layer.snapshot(),
        }
