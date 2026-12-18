package com.example.opsdashboard.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record DashboardResponse(
        KeyMetrics metrics,
        List<Alert> alerts,
        List<DailyTrend> dailyTrends,
        List<String> services,
        List<DataQualityWarning> dataQualityWarnings
) {
    public record KeyMetrics(long totalRequests, double overallErrorRatePercent, BigDecimal totalSpendUsd,
                             Double averageP95Ms) {}
    public record Alert(String severity, String service, LocalDate date, String title, String message,
                        long errors, Integer p95Ms) {}
    public record DailyTrend(LocalDate date, long totalRequests, long totalErrors, double errorRatePercent,
                             BigDecimal spendUsd, Double averageP95Ms) {}
}
