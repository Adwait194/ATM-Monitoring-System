"""
isp_layer.py — Dual ISP simulation with intelligent latency-based ATM routing.

New in v5:
  - ATMs periodically probe both ISPs and prefer the lower-latency one (smart routing)
  - Degraded ISP recovery is gradual (not instant)
  - Latency probing exposed so the engine can make smarter switch decisions
"""

import time
import random
from dataclasses import dataclass, field
from typing import Dict, List

ISP_A_BASE_LATENCY = 150.0
ISP_B_BASE_LATENCY = 180.0   # B is slightly higher but not dramatically so


@dataclass
class ISP:
    isp_id: str
    base_latency_ms: float
    health: str = "healthy"          # healthy | degraded | down
    connected_atm_ids: List[str] = field(default_factory=list)
    _down_until: float = 0.0
    _recovery_ticks: int = 0         # gradual recovery counter

    def get_effective_latency(self) -> float:
        if self.health == "down":
            return 9999.0
        count = len(self.connected_atm_ids)
        # Load curve: penalty kicks in above 10 ATMs
        if count <= 10:
            load_penalty = 0.0
        elif count <= 20:
            load_penalty = self.base_latency_ms * 0.3
        else:
            load_penalty = self.base_latency_ms * 0.8
        degradation = 1.0 if self.health == "healthy" else 2.2
        jitter = random.gauss(0, 6)
        return max(1.0, self.base_latency_ms * degradation + load_penalty + jitter)

    def probe_latency(self) -> float:
        """Returns point-in-time latency sample for routing decisions."""
        return self.get_effective_latency() + random.gauss(0, 10)

    def connect(self, atm_id: str):
        if atm_id not in self.connected_atm_ids:
            self.connected_atm_ids.append(atm_id)

    def disconnect(self, atm_id: str):
        if atm_id in self.connected_atm_ids:
            self.connected_atm_ids.remove(atm_id)

    def set_degraded(self):
        self.health = "degraded"
        self._recovery_ticks = 0

    def set_down(self, duration_seconds: float = 30.0):
        self.health = "down"
        self._down_until = time.time() + duration_seconds

    def recover(self):
        self.health = "healthy"
        self._recovery_ticks = 0

    def tick(self):
        if self.health == "down" and time.time() >= self._down_until > 0:
            self.health = "degraded"   # transitions to degraded, not instant healthy
            self._down_until = 0.0
            self._recovery_ticks = 0
        # Gradual recovery: degraded → healthy after ~60 ticks (~1 min)
        if self.health == "degraded":
            self._recovery_ticks += 1
            if self._recovery_ticks >= 60 and random.random() < 0.05:
                self.health = "healthy"
                self._recovery_ticks = 0

    @property
    def connected_count(self) -> int:
        return len(self.connected_atm_ids)

    def snapshot(self) -> dict:
        return {
            "isp_id": self.isp_id,
            "health": self.health,
            "connected_count": self.connected_count,
            "effective_latency_ms": round(self.get_effective_latency(), 2),
            "base_latency_ms": self.base_latency_ms,
        }


class ISPLayer:
    def __init__(self):
        self.isps: Dict[str, ISP] = {
            "ISP_A": ISP(isp_id="ISP_A", base_latency_ms=ISP_A_BASE_LATENCY),
            "ISP_B": ISP(isp_id="ISP_B", base_latency_ms=ISP_B_BASE_LATENCY),
        }

    def get(self, isp_id: str) -> ISP:
        return self.isps[isp_id]

    def best_isp_for(self, current_isp: str, backup_isp: str) -> str:
        """
        Probe both ISPs and return the better one by latency.
        Only suggests switching if the difference is meaningful (>30ms) to avoid flapping.
        """
        cur  = self.isps[current_isp]
        back = self.isps[backup_isp]
        if back.health == "down":
            return current_isp
        if cur.health in ("degraded", "down"):
            return backup_isp
        cur_lat  = cur.probe_latency()
        back_lat = back.probe_latency()
        # Switch only if backup is meaningfully better (>30ms) to avoid oscillation
        if back_lat < cur_lat - 30:
            return backup_isp
        return current_isp

    def connect_atm(self, atm_id: str, isp_id: str):
        self.isps[isp_id].connect(atm_id)

    def disconnect_atm(self, atm_id: str, isp_id: str):
        self.isps[isp_id].disconnect(atm_id)

    def switch_atm(self, atm_id: str, from_isp: str, to_isp: str):
        self.disconnect_atm(atm_id, from_isp)
        self.connect_atm(atm_id, to_isp)

    def tick(self):
        for isp in self.isps.values():
            isp.tick()

    def snapshot(self) -> dict:
        return {isp_id: isp.snapshot() for isp_id, isp in self.isps.items()}
