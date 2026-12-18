package com.example.opsdashboard.model;

import java.time.LocalDate;

public record DataQualityWarning(
        String code,
        String message,
        LocalDate date,
        String service
) {
}
