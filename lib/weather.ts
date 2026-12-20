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

export interface ClassifiedDay {
  date: string;
  classification: "Good" | "Poor";
  humidityPercent: number;
  sunshineDurationHours: number;
  sunshinePercentOfDaylight: number;
  maxPrecipitationProbabilityPercent: number;
}

export class WeatherForecastError extends Error {
  constructor(
    readonly statusCode: 500 | 502,
    message: string
  ) {
    super(message);
  }
}

const { classify } = require("../scripts/classify_dry_conditions.js") as {
  classify: (data: OpenMeteoResponse) => ClassifiedDay[];
};

export async function fetchClassifiedForecast(): Promise<ClassifiedDay[]> {
  const latitude = process.env.OPEN_METEO_LATITUDE;
  const longitude = process.env.OPEN_METEO_LONGITUDE;

  if (!latitude || !longitude) {
    throw new WeatherForecastError(
      500,
      "OPEN_METEO_LATITUDE and OPEN_METEO_LONGITUDE must be configured."
    );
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
      throw new WeatherForecastError(
        502,
        `Open-Meteo returned HTTP ${weatherResponse.status}.`
      );
    }

    const weather = (await weatherResponse.json()) as OpenMeteoResponse;
    return classify(weather);
  } catch (error) {
    if (error instanceof WeatherForecastError) {
      throw error;
    }

    console.error("Unable to fetch or classify Open-Meteo forecast.", error);
    throw new WeatherForecastError(
      502,
      "Unable to fetch or classify the Open-Meteo forecast."
    );
  }
}
