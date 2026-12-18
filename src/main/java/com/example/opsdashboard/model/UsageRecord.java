package com.example.opsdashboard.model;

import java.math.BigDecimal;
import java.time.LocalDate;

public record UsageRecord(
        LocalDate date,
        String service,
        String region,
        long requests,
        long errors,
        Integer p95_ms,
        BigDecimal cost_usd
) {
}
