"""Reglas de negocio del scoring, sin E/S (Flujo_Scoring).

El umbral y la banda salen de `tenant_settings`, así que el mismo score puede dar distinto `fit_tier`
en dos tenants. Por eso el análisis guarda `threshold_snapshot`.
"""
from dataclasses import dataclass

HIGH = "high"
MEDIUM = "medium"
LOW = "low"


@dataclass(frozen=True)
class ScoringRules:
    min_score_threshold: int
    medium_band_width: int
    auto_reject_enabled: bool

    def fit_tier(self, score: int) -> str:
        if score >= self.min_score_threshold:
            return HIGH
        if score >= self.min_score_threshold - self.medium_band_width:
            return MEDIUM
        return LOW

    def auto_rejected(self, fit_tier: str) -> bool:
        # El CHECK de candidate_analyses solo admite auto_rejected con fit_tier = low
        return self.auto_reject_enabled and fit_tier == LOW
