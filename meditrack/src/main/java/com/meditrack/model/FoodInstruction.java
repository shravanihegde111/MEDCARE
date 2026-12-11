package com.meditrack.model;

public enum FoodInstruction {
    BEFORE_FOOD("Before food"),
    AFTER_FOOD("After food"),
    WITH_FOOD("With food"),
    EMPTY_STOMACH("Empty stomach"),
    ANY_TIME("Any time");

    private final String displayName;

    FoodInstruction(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }
}
