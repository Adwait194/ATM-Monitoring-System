"""
incident_manager.py — Incident lifecycle, history, and MTTR tracking.
"""

import time
import uuid
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass
class Incident:
    incident_id: str
    region: str
    affected_atms: List[str]
    root_cause: str
    start_time: float

    auto_fix_attempted: bool = False
    auto_fix_success:   bool = False
    resolution_type:    Optional[str] = None
    resolved_time:      Optional[float] = None
    mttr_seconds:       Optional[float] = None
    status:             str = "OPEN"
    escalation_reason:  Optional[str] = None
    notes:              List[str] = field(default_factory=list)

    def add_note(self, note: str):
        self.notes.append(f"[{time.strftime('%H:%M:%S')}] {note}")

    def resolve(self, resolution_type: str, success: bool):
        self.resolved_time  = time.time()
        self.mttr_seconds   = round(self.resolved_time - self.start_time, 1)
        self.resolution_type = resolution_type
        self.auto_fix_success = success
        self.status = "RESOLVED"

    def escalate(self, reason: str):
        self.status = "ESCALATED"
        self.escalation_reason = reason
        self.add_note(f"Escalated: {reason}")

    def to_dict(self) -> dict:
        return {
            "incident_id":      self.incident_id,
            "region":           self.region,
            "affected_atms":    self.affected_atms,
            "root_cause":       self.root_cause,
            "start_time":       self.start_time,
            "start_time_str":   time.strftime("%H:%M:%S", time.localtime(self.start_time)),
            "auto_fix_attempted": self.auto_fix_attempted,
            "auto_fix_success":   self.auto_fix_success,
            "resolution_type":    self.resolution_type,
            "resolved_time":      self.resolved_time,
            "mttr_seconds":       self.mttr_seconds,
            "status":             self.status,
            "escalation_reason":  self.escalation_reason,
            "notes":              self.notes,
        }


class IncidentManager:
    def __init__(self):
        self._incidents: Dict[str, Incident] = {}
        self._open_by_region: Dict[str, str] = {}

    def create(self, region: str, affected_atms: List[str], root_cause: str) -> Incident:
        inc_id = f"INC-{uuid.uuid4().hex[:6].upper()}"
        inc = Incident(
            incident_id=inc_id,
            region=region,
            affected_atms=list(affected_atms),
            root_cause=root_cause,
            start_time=time.time(),
        )
        self._incidents[inc_id] = inc
        self._open_by_region[region] = inc_id
        return inc

    def get(self, incident_id: str) -> Optional[Incident]:
        return self._incidents.get(incident_id)

    def get_open_for_region(self, region: str) -> Optional[Incident]:
        inc_id = self._open_by_region.get(region)
        if inc_id:
            inc = self._incidents[inc_id]
            if inc.status not in ("RESOLVED",):
                return inc
            del self._open_by_region[region]
        return None

    def close_region(self, region: str):
        self._open_by_region.pop(region, None)

    def all_incidents(self) -> List[dict]:
        return [i.to_dict() for i in sorted(
            self._incidents.values(), key=lambda x: x.start_time, reverse=True
        )]

    def open_incidents(self) -> List[dict]:
        return [i.to_dict() for i in self._incidents.values() if i.status != "RESOLVED"]

    def stats(self) -> dict:
        resolved = [i for i in self._incidents.values() if i.mttr_seconds is not None]
        avg_mttr = round(sum(i.mttr_seconds for i in resolved) / len(resolved), 1) if resolved else None
        auto_res = sum(1 for i in resolved if i.resolution_type == "AUTO")
        return {
            "total": len(self._incidents),
            "open": len(self.open_incidents()),
            "resolved": len(resolved),
            "auto_resolved": auto_res,
            "human_resolved": len(resolved) - auto_res,
            "avg_mttr_seconds": avg_mttr,
        }
