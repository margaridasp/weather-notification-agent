"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { classify } = require("./classify_dry_conditions.js");

function forecastFor(date, endHour, workingHumidity, workingSunnyHours) {
  const times = Array.from({ length: 24 }, (_, hour) => {
    return `${date}T${String(hour).padStart(2, "0")}:00`;
  });
  const startHour = 9;
  return {
    hourly: {
      time: times,
      relative_humidity_2m: times.map((_, hour) => {
        return hour >= startHour && hour < endHour ? workingHumidity : 90;
      }),
      direct_normal_irradiance: times.map((_, hour) => {
        return hour >= startHour && hour < startHour + workingSunnyHours
          ? 150
          : 0;
      }),
      precipitation_probability: times.map(() => 0),
    },
    daily: {
      time: [date],
      sunrise: [`${date}T06:00`],
      sunset: [`${date}T22:00`],
    },
  };
}

test("uses 09:00-17:00 in winter and ignores weather outside that window", () => {
  const [day] = classify(forecastFor("2026-01-15", 17, 30, 6));

  assert.equal(day.classification, "Good");
  assert.equal(day.humidityPercent, 30);
  assert.equal(day.sunshineDurationHours, 6);
  assert.equal(day.sunshinePercentOfDaylight, 75);
});

test("uses 09:00-20:00 from May through October and allows 70% humidity", () => {
  const [day] = classify(forecastFor("2026-05-15", 20, 70, 7));

  assert.equal(day.classification, "Good");
  assert.equal(day.humidityPercent, 70);
  assert.equal(day.sunshineDurationHours, 7);
  assert.equal(day.sunshinePercentOfDaylight, 63.6);
});

test("classifies humidity above 70% as Poor", () => {
  const [day] = classify(forecastFor("2026-06-15", 20, 70.1, 7));

  assert.equal(day.classification, "Poor");
});

test("classifies a day as Poor when rain probability reaches 80% during work hours", () => {
  const forecast = forecastFor("2026-06-15", 20, 35, 7);
  forecast.hourly.precipitation_probability[14] = 80;

  const [day] = classify(forecast);

  assert.equal(day.classification, "Poor");
  assert.equal(day.maxPrecipitationProbabilityPercent, 80);
});

test("ignores high rain probability outside work hours and below the threshold", () => {
  const forecast = forecastFor("2026-06-15", 20, 35, 7);
  forecast.hourly.precipitation_probability[8] = 100;
  forecast.hourly.precipitation_probability[14] = 79;

  const [day] = classify(forecast);

  assert.equal(day.classification, "Good");
  assert.equal(day.maxPrecipitationProbabilityPercent, 79);
});

test("uses the seasonal schedule through the April and October boundaries", () => {
  const [aprilDay] = classify(forecastFor("2026-04-30", 17, 35, 5));
  const [octoberDay] = classify(forecastFor("2026-10-31", 20, 35, 7));

  assert.equal(aprilDay.sunshineDurationHours, 5);
  assert.equal(octoberDay.sunshineDurationHours, 7);
});
