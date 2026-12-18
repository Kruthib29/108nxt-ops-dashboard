package com.example.opsdashboard.service;

import com.example.opsdashboard.model.DashboardResponse;
import com.example.opsdashboard.model.UsageRecord;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UsageDataServiceTest {
    private final UsageDataService service = new UsageDataService(new ObjectMapper());

    @Test
    void removesExactDuplicatesNormalizesNamesAndSortsChronologically() {
        UsageRecord later = row("2026-10-02", "Payments-API", 20, 2, 100, "5.00");
        UsageRecord earlier = row("2026-10-01", "search", 10, 1, 200, "4.00");

        DashboardResponse result = service.buildDashboard(List.of(later, earlier, later));

        assertEquals(30, result.metrics().totalRequests());
        assertEquals(List.of("auth-api", "ledger", "media-resize", "notifications",
                "payments-api", "reports", "search", "web-gateway"), result.services());
        assertEquals(LocalDate.parse("2026-10-01"), result.dailyTrends().get(0).date());
        assertTrue(result.dataQualityWarnings().stream().anyMatch(w -> w.code().equals("EXACT_DUPLICATE_REMOVED")));
        assertTrue(result.dataQualityWarnings().stream().anyMatch(w -> w.code().equals("SERVICE_CASE_NORMALIZED")));
    }

    @Test
    void excludesNullP95FromDailyAverageInsteadOfTreatingItAsZero() {
        UsageRecord withLatency = row("2026-10-01", "search", 10, 1, 200, "4.00");
        UsageRecord withoutLatency = row("2026-10-01", "auth-api", 10, 1, null, "4.00");

        DashboardResponse result = service.buildDashboard(List.of(withLatency, withoutLatency));

        assertEquals(200.0, result.dailyTrends().get(0).averageP95Ms(), 0.001);
        assertTrue(result.dataQualityWarnings().stream().anyMatch(w -> w.code().equals("NULL_P95_EXCLUDED")));
    }

    @Test
    void flagsAndExcludesNegativeCostFromSpend() {
        UsageRecord positive = row("2026-10-01", "search", 10, 1, 200, "4.00");
        UsageRecord negative = row("2026-10-01", "auth-api", 10, 1, 100, "-130.28");

        DashboardResponse result = service.buildDashboard(List.of(positive, negative));

        assertEquals(new BigDecimal("4.00"), result.metrics().totalSpendUsd());
        assertEquals(new BigDecimal("4.00"), result.dailyTrends().get(0).spendUsd());
        assertTrue(result.dataQualityWarnings().stream().anyMatch(w -> w.code().equals("NEGATIVE_COST_EXCLUDED")));
        assertNull(result.alerts().stream().findFirst().orElse(null));
    }

    private static UsageRecord row(String date, String service, long requests, long errors,
                                   Integer p95Ms, String costUsd) {
        return new UsageRecord(LocalDate.parse(date), service, "ap-south-1", requests, errors, p95Ms,
                new BigDecimal(costUsd));
    }
}
