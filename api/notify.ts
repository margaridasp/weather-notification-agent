import type { VercelRequest, VercelResponse } from "@vercel/node";

interface OpenMeteoResponse {
  hourly: {
    time: string[];
    relative_humidity_2m: number[];
    direct_normal_irradiance: number[];
    precipitation_probability: number[];
  };
  daily: {
    time: string[];
    sunrise: string[];
    sunset: string[];
  };
}

interface ClassifiedDay {
  date: string;
  classification: "Good" | "Poor";
  humidityPercent: number;
  sunshineDurationHours: number;
  sunshinePercentOfDaylight: number;
  maxPrecipitationProbabilityPercent: number;
}

const { classify } = require("../scripts/classify_dry_conditions.js") as {
  classify: (data: OpenMeteoResponse) => ClassifiedDay[];
};

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const latitude = process.env.OPEN_METEO_LATITUDE;
  const longitude = process.env.OPEN_METEO_LONGITUDE;

  if (!latitude || !longitude) {
    return response.status(500).json({
      error: "OPEN_METEO_LATITUDE and OPEN_METEO_LONGITUDE must be configured."
    });
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude,
    longitude,
    hourly: "relative_humidity_2m,direct_normal_irradiance,precipitation_probability",
    daily: "sunrise,sunset",
    forecast_days: "16",
    timezone: "Europe/Lisbon"
  }).toString();

  try {
    const weatherResponse = await fetch(url);
    if (!weatherResponse.ok) {
      return response.status(502).json({
        error: `Open-Meteo returned HTTP ${weatherResponse.status}.`
      });
    }

    const weather = (await weatherResponse.json()) as OpenMeteoResponse;
    return response.status(200).json(classify(weather));
  } catch (error) {
    console.error("Unable to fetch or classify Open-Meteo forecast.", error);
    return response.status(502).json({
      error: "Unable to fetch or classify the Open-Meteo forecast."
    });
  }
}