#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const HUMIDITY_LIMIT = 65;
const SUNSHINE_LIMIT_PERCENT = 60;
const RAIN_PROBABILITY_LIMIT = 80;

function workingHoursForDate(date) {
  const month = Number(date.slice(5, 7));
  // Use local Lisbon hours; the end is exclusive (09:00-17:00 is 8 hours).
  return { startHour: 9, endHour: month >= 5 && month <= 10 ? 20 : 17 };
}

function minutesSinceMidnight(timestamp) {
  const match = timestamp.match(/T(\d{2}):(\d{2})/);
  if (!match) {
    return Number.NaN;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : Number.NaN;
}

function classify(data) {
  const dates = data?.daily?.time;
  const sunrises = data?.daily?.sunrise;
  const sunsets = data?.daily?.sunset;
  const humidityTimes = data?.hourly?.time;
  const humidityValues = data?.hourly?.relative_humidity_2m;
  const directNormalIrradiance = data?.hourly?.direct_normal_irradiance;
  const precipitationProbability = data?.hourly?.precipitation_probability;

  if (
    !Array.isArray(dates) ||
    !Array.isArray(sunrises) ||
    !Array.isArray(sunsets) ||
    dates.length !== sunrises.length ||
    dates.length !== sunsets.length ||
    !Array.isArray(humidityTimes) ||
    !Array.isArray(humidityValues) ||
    !Array.isArray(directNormalIrradiance) ||
    !Array.isArray(precipitationProbability) ||
    humidityTimes.length !== humidityValues.length ||
    humidityTimes.length !== directNormalIrradiance.length ||
    humidityTimes.length !== precipitationProbability.length
  ) {
    throw new Error("Input JSON is missing aligned daily or hourly weather data.");
  }

  return dates.map((date, index) => {
    const { startHour, endHour } = workingHoursForDate(date);
    const workStartMinutes = startHour * 60;
    const workEndMinutes = endHour * 60;
    const sunriseMinutes = minutesSinceMidnight(sunrises[index]);
    const sunsetMinutes = minutesSinceMidnight(sunsets[index]);
    let likelyRainDuringWorkHours = false;
    let maxPrecipitationProbabilityPercent = 0;
    if (!Number.isFinite(sunriseMinutes) || !Number.isFinite(sunsetMinutes)) {
      throw new Error(`Missing valid sunrise or sunset for ${date}.`);
    }

    const hourlyReadings = [];
    let sunshineDurationMinutes = 0;
    for (let hourIndex = 0; hourIndex < humidityTimes.length; hourIndex += 1) {
      const timestamp = humidityTimes[hourIndex];
      if (timestamp.slice(0, 10) !== date) {
        continue;
      }

      const hourStartMinutes = minutesSinceMidnight(timestamp);
      if (
        !Number.isFinite(hourStartMinutes) ||
        hourStartMinutes < workStartMinutes ||
        hourStartMinutes >= workEndMinutes
      ) {
        continue;
      }

      hourlyReadings.push(humidityValues[hourIndex]);
      if (!Number.isFinite(precipitationProbability[hourIndex])) {
        throw new Error(`Missing valid rain probability for ${date}.`);
      }
      maxPrecipitationProbabilityPercent = Math.max(
        maxPrecipitationProbabilityPercent,
        precipitationProbability[hourIndex]
      );
      if (precipitationProbability[hourIndex] >= RAIN_PROBABILITY_LIMIT) {
        likelyRainDuringWorkHours = true;
      }

      if (!Number.isFinite(directNormalIrradiance[hourIndex])) {
        throw new Error(`Missing valid solar irradiance for ${date}.`);
      }

      // Estimate sunshine within work hours using Open-Meteo's 120 W/m² threshold.
      if (directNormalIrradiance[hourIndex] >= 120) {
        const sunnyStart = Math.max(
          hourStartMinutes,
          workStartMinutes,
          sunriseMinutes
        );
        const sunnyEnd = Math.min(
          hourStartMinutes + 60,
          workEndMinutes,
          sunsetMinutes
        );
        sunshineDurationMinutes += Math.max(0, sunnyEnd - sunnyStart);
      }
    }

    if (
      hourlyReadings.length === 0 ||
      hourlyReadings.some((value) => !Number.isFinite(value))
    ) {
      throw new Error(`Missing valid working-hours humidity readings for ${date}.`);
    }

    const humidityPercent =
      hourlyReadings.reduce((total, value) => total + value, 0) /
      hourlyReadings.length;
    const daylightMinutes = Math.max(
      0,
      Math.min(workEndMinutes, sunsetMinutes) -
        Math.max(workStartMinutes, sunriseMinutes)
    );
    const sunshinePercent =
      daylightMinutes === 0
        ? 0
        : (sunshineDurationMinutes / daylightMinutes) * 100;

    return {
      date,
      classification:
        likelyRainDuringWorkHours ||
        humidityPercent > HUMIDITY_LIMIT ||
        sunshinePercent < SUNSHINE_LIMIT_PERCENT
          ? "Poor"
          : "Good",
      humidityPercent: Number(humidityPercent.toFixed(1)),
      sunshineDurationHours: Number((sunshineDurationMinutes / 60).toFixed(2)),
      sunshinePercentOfDaylight: Number(sunshinePercent.toFixed(1)),
      maxPrecipitationProbabilityPercent,
    };
  });
}

module.exports = { classify };

if (require.main === module) {
  try {
    const inputPath = path.resolve(process.argv[2] || "output.json");
    const input = JSON.parse(fs.readFileSync(inputPath, "utf8"));
    process.stdout.write(`${JSON.stringify(classify(input), null, 2)}\n`);
  } catch (error) {
    console.error(`Unable to classify drying conditions: ${error.message}`);
    process.exitCode = 1;
  }
}
